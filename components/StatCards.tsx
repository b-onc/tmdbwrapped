import React, { useState } from 'react';
import { HotTakeItem, MovieData, StatItem } from '../types';
import {
  Star,
  Video,
  Award,
  ChevronDown,
  ChevronUp,
  Film,
  Tv,
  Flame,
  ExternalLink,
} from 'lucide-react';
import { getPosterUrl, getTmdbItemUrl } from '../services/tmdbService';

const formatYear = (releaseDate?: string): string => {
  if (!releaseDate) return '—';
  const y = parseInt(releaseDate.split('-')[0], 10);
  return Number.isFinite(y) ? String(y) : '—';
};

export const PosterThumb: React.FC<{
  posterPath?: string;
  title: string;
  mediaType?: 'movie' | 'tv';
  className?: string;
}> = ({ posterPath, title, mediaType = 'movie', className = 'w-10 h-14' }) => {
  const [failed, setFailed] = useState(false);
  const src = getPosterUrl(posterPath, 'w185');

  if (!src || failed) {
    return (
      <div
        className={`${className} rounded-lg bg-gradient-to-br from-zinc-800 to-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-500 flex-shrink-0`}
        aria-hidden="true"
      >
        {mediaType === 'tv' ? <Tv size={14} /> : <Film size={14} />}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={title}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} rounded-lg object-cover bg-zinc-900 border border-zinc-800 flex-shrink-0`}
      loading="lazy"
    />
  );
};

export const StatCard: React.FC<{
  title: string;
  value: string | number;
  sub?: string;
  icon?: React.ReactNode;
  color?: string;
}> = ({ title, value, sub, icon, color = 'text-purple-400' }) => (
  <div className="bg-zinc-900/60 border border-zinc-800/90 p-6 rounded-2xl flex flex-col justify-between hover:bg-zinc-900 transition-colors">
    <div className="flex justify-between items-start mb-4">
      <span className="text-zinc-400 font-medium text-xs tracking-wide">{title}</span>
      <div className={`${color} opacity-80`}>{icon}</div>
    </div>
    <div>
      <div className="font-display text-3xl md:text-4xl font-bold text-white mb-1 tabular-nums">
        {value}
      </div>
      {sub && <div className="text-zinc-500 text-xs tabular-nums">{sub}</div>}
    </div>
  </div>
);

export const TopList: React.FC<{ title: string; items: StatItem[]; icon: React.ReactNode }> = ({
  title,
  items,
  icon,
}) => {
  const [expanded, setExpanded] = useState<string | null>(null);

  const toggle = (name: string) => {
    setExpanded((prev) => (prev === name ? null : name));
  };

  return (
    <div className="bg-zinc-900/60 border border-zinc-800/90 p-6 rounded-2xl">
      <div className="flex items-center gap-3 mb-5">
        <div className="p-2 bg-zinc-800/80 rounded-lg text-purple-400">{icon}</div>
        <h3 className="font-display text-lg font-bold text-white">{title}</h3>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-zinc-500 py-4">No entries available for this selection.</p>
      ) : (
        <div className="divide-y divide-zinc-800/60">
          {items.slice(0, 5).map((item, idx) => (
            <div key={item.name} className="py-1 first:pt-0 last:pb-0">
              <div className="w-full flex items-center justify-between py-2 px-2 rounded-lg hover:bg-zinc-800/40 transition-colors gap-2">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="text-zinc-600 font-mono tabular-nums font-bold text-sm w-4 flex-shrink-0 text-right">
                    {idx + 1}
                  </span>
                  {item.tmdbUrl ? (
                    <a
                      href={item.tmdbUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`View ${item.name} on TMDb`}
                      className="group inline-flex items-center gap-1.5 min-w-0 text-zinc-200 text-sm font-medium hover:text-purple-300 hover:underline transition-colors"
                    >
                      <span className="truncate">{item.name}</span>
                      <ExternalLink
                        size={11}
                        className="opacity-0 group-hover:opacity-80 flex-shrink-0 transition-opacity"
                      />
                    </a>
                  ) : (
                    <span className="text-zinc-200 text-sm font-medium truncate">{item.name}</span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => toggle(item.name)}
                  aria-expanded={expanded === item.name}
                  aria-label={`Toggle titles for ${item.name}`}
                  className="flex items-center gap-2.5 flex-shrink-0 text-xs font-mono tabular-nums text-zinc-400 hover:text-white py-1 px-1.5 rounded-md hover:bg-zinc-800/60 transition-colors cursor-pointer"
                >
                  {typeof item.avgRating === 'number' && (
                    <span className="inline-flex items-center gap-1 text-amber-400/90">
                      <Star size={10} fill="currentColor" />
                      {item.avgRating.toFixed(1)}
                    </span>
                  )}
                  <span aria-hidden="true" className="text-zinc-700">
                    ·
                  </span>
                  <span className="text-zinc-400">{item.count}</span>
                  {expanded === item.name ? (
                    <ChevronUp size={15} className="text-zinc-500" />
                  ) : (
                    <ChevronDown size={15} className="text-zinc-500" />
                  )}
                </button>
              </div>

              {expanded === item.name && (
                <div className="mt-1 mb-2 pl-7 pr-2 space-y-2 max-h-72 overflow-y-auto">
                  {item.movies.map((m) => (
                    <a
                      key={`${m.mediaType}-${m.id}`}
                      href={getTmdbItemUrl(m.id, m.mediaType, m.title)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex justify-between items-center text-xs py-1.5 px-1.5 rounded-lg hover:bg-zinc-800/40 gap-3 border-t border-zinc-800/40 first:border-t-0 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <PosterThumb
                          posterPath={m.posterPath}
                          title={m.title}
                          mediaType={m.mediaType}
                          className="w-7 h-10"
                        />
                        <div className="min-w-0">
                          <div
                            className="text-zinc-300 group-hover:text-purple-300 group-hover:underline truncate font-medium transition-colors"
                            title={
                              m.originalTitle && m.originalTitle !== m.title
                                ? `${m.title} (${m.originalTitle})`
                                : m.title
                            }
                          >
                            {m.title}
                          </div>
                          <div className="text-zinc-500 text-[11px] truncate">
                            {formatYear(m.releaseDate)}
                            {m.mediaType === 'tv' ? ' · Series' : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 text-amber-400/90 flex-shrink-0 font-mono tabular-nums">
                        <Star size={10} fill="currentColor" />
                        <span>{m.userRating}</span>
                      </div>
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const MovieRow: React.FC<{ title: string; movies: MovieData[]; type: 'top' | 'low' }> = ({
  title,
  movies,
  type,
}) => (
  <div className="bg-zinc-900/60 border border-zinc-800/90 p-6 rounded-2xl">
    <div className="flex items-center gap-3 mb-5">
      <div
        className={`p-2 bg-zinc-800/80 rounded-lg ${
          type === 'top' ? 'text-emerald-400' : 'text-rose-400'
        }`}
      >
        {type === 'top' ? <Award size={18} /> : <Video size={18} />}
      </div>
      <h3 className="font-display text-lg font-bold text-white">{title}</h3>
    </div>

    {movies.length === 0 ? (
      <p className="text-sm text-zinc-500 py-4">
        {type === 'low'
          ? 'Rate more titles to see a separate bottom list without overlapping your favorites.'
          : 'No rated titles yet.'}
      </p>
    ) : (
      <div className="divide-y divide-zinc-800/60">
        {movies.map((m) => (
          <a
            key={`${m.mediaType}-${m.id}`}
            href={getTmdbItemUrl(m.id, m.mediaType, m.title)}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex justify-between items-center py-3 first:pt-0 last:pb-0 gap-3"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <PosterThumb
                posterPath={m.posterPath}
                title={m.title}
                mediaType={m.mediaType}
                className="w-10 h-14"
              />
              <div className="min-w-0 flex-1">
                <div
                  className="text-white text-sm font-medium truncate group-hover:text-purple-300 group-hover:underline transition-colors"
                  title={
                    m.originalTitle && m.originalTitle !== m.title
                      ? `${m.title} (${m.originalTitle})`
                      : m.title
                  }
                >
                  {m.title}
                </div>
                <div className="text-zinc-500 text-xs truncate mt-0.5">
                  {formatYear(m.releaseDate)} · {m.genres[0] || (m.mediaType === 'tv' ? 'Series' : 'Movie')}
                  {m.originalTitle && m.originalTitle !== m.title ? ` · ${m.originalTitle}` : ''}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 text-sm font-bold font-mono tabular-nums text-zinc-100 flex-shrink-0">
              <Star
                size={12}
                className={type === 'top' ? 'text-amber-400' : 'text-zinc-500'}
                fill={type === 'top' ? 'currentColor' : 'none'}
              />
              <span>{m.userRating}</span>
            </div>
          </a>
        ))}
      </div>
    )}
  </div>
);

export const HotTakeSubCard: React.FC<{
  title: string;
  subtitle: string;
  items: HotTakeItem[];
  variant: 'loved' | 'critic';
}> = ({ title, subtitle, items, variant }) => (
  <div className="bg-zinc-900/60 border border-zinc-800/90 p-6 rounded-2xl">
    <div className="flex items-center gap-3 mb-5">
      <div
        className={`p-2 bg-zinc-800/80 rounded-lg ${
          variant === 'loved' ? 'text-emerald-400' : 'text-rose-400'
        }`}
      >
        <Flame size={18} />
      </div>
      <div>
        <h3 className="font-display text-lg font-bold text-white">{title}</h3>
        <p className="text-xs text-zinc-500">{subtitle}</p>
      </div>
    </div>

    {items.length === 0 ? (
      <p className="text-sm text-zinc-500 py-4">
        {variant === 'loved'
          ? 'No titles rated higher than the TMDb crowd yet.'
          : 'No titles rated lower than the TMDb crowd yet.'}
      </p>
    ) : (
      <div className="divide-y divide-zinc-800/60">
        {items.map(({ movie, delta }) => (
          <a
            key={`${movie.mediaType}-${movie.id}`}
            href={getTmdbItemUrl(movie.id, movie.mediaType, movie.title)}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <PosterThumb
                posterPath={movie.posterPath}
                title={movie.title}
                mediaType={movie.mediaType}
                className="w-10 h-14"
              />
              <div className="min-w-0">
                <div className="text-sm font-medium text-white truncate group-hover:text-purple-300 group-hover:underline transition-colors">
                  {movie.title}
                </div>
                <div className="text-xs text-zinc-500 font-mono tabular-nums mt-0.5">
                  You {movie.userRating.toFixed(1)} · TMDb {(movie.tmdbAverage || 0).toFixed(1)}
                </div>
              </div>
            </div>
            <div
              className={`text-sm font-mono font-bold tabular-nums flex-shrink-0 ${
                variant === 'loved' ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {delta >= 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)}
            </div>
          </a>
        ))}
      </div>
    )}
  </div>
);