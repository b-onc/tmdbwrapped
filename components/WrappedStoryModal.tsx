import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Video,
  Download,
  Loader2,
  Star,
  Film,
  Clock,
  Award,
  Users,
  Flame,
} from 'lucide-react';
import { WrappedStats } from '../types';
import { PosterThumb } from './StatCards';
import { exportWrappedVideo, exportSummaryCardPng } from '../services/videoExporter';
import { getTmdbItemUrl } from '../services/tmdbService';

interface WrappedStoryModalProps {
  stats: WrappedStats;
  onClose: () => void;
}

const SLIDE_COUNT = 7;
const AUTO_ADVANCE_MS = 5000;

export const WrappedStoryModal: React.FC<WrappedStoryModalProps> = ({ stats, onClose }) => {
  const [slide, setSlide] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportError, setExportError] = useState('');
  const [isExportingPng, setIsExportingPng] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  const yearLabel = stats.isAllTime ? 'All-Time' : String(stats.year);
  const totalHours = Math.floor((stats.totalMinutes || 0) / 60);
  const remMinutes = (stats.totalMinutes || 0) % 60;
  const totalDays = ((stats.totalMinutes || 0) / 1440).toFixed(1);
  const avgRating = (
    stats.ratingDistribution.reduce((acc, c) => acc + c.rating * c.count, 0) /
    (stats.totalMovies || 1)
  ).toFixed(1);
  const busiestMonth = [...stats.moviesPerMonth].sort((a, b) => b.count - a.count)[0];
  const topGenre = stats.topGenres[0];
  const topDirector = stats.topDirectors[0];
  const topActor = stats.topActors[0];
  const topMovie = stats.topRated[0];
  const topDecade = [...stats.releaseYearDistribution].sort((a, b) => b.count - a.count)[0];
  const topHotTake = stats.hotTakes.lovedMore[0];

  const goNext = useCallback(() => {
    setSlide((prev) => (prev < SLIDE_COUNT - 1 ? prev + 1 : 0));
  }, []);

  const goPrev = useCallback(() => {
    setSlide((prev) => (prev > 0 ? prev - 1 : 0));
  }, []);

  useEffect(() => {
    if (!isPlaying || isExportingVideo) return;
    if (slide === SLIDE_COUNT - 1) return;
    const timer = window.setTimeout(goNext, AUTO_ADVANCE_MS);
    return () => window.clearTimeout(timer);
  }, [slide, isPlaying, isExportingVideo, goNext]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        abortRef.current?.abort();
        onClose();
      } else if (e.key === 'ArrowRight') {
        goNext();
      } else if (e.key === 'ArrowLeft') {
        goPrev();
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, goNext, goPrev]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportVideo = async () => {
    if (isExportingVideo) {
      abortRef.current?.abort();
      setIsExportingVideo(false);
      return;
    }

    try {
      setExportError('');
      setIsExportingVideo(true);
      setIsPlaying(false);
      setExportProgress(0);

      const controller = new AbortController();
      abortRef.current = controller;

      const result = await exportWrappedVideo(
        stats,
        (pct) => setExportProgress(pct),
        controller.signal
      );

      const safeYear = stats.isAllTime ? 'all-time' : String(stats.year);
      triggerDownload(result.blob, `cinewrapped-${safeYear}.${result.extension}`);
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setExportError(err?.message || 'Failed to export video.');
      }
    } finally {
      setIsExportingVideo(false);
      abortRef.current = null;
    }
  };

  const handleExportPng = async () => {
    try {
      setExportError('');
      setIsExportingPng(true);
      const blob = await exportSummaryCardPng(stats);
      const safeYear = stats.isAllTime ? 'all-time' : String(stats.year);
      triggerDownload(blob, `cinewrapped-${safeYear}-card.png`);
    } catch (err: any) {
      setExportError(err?.message || 'Failed to export PNG image.');
    } finally {
      setIsExportingPng(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-xl flex flex-col items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="CineWrapped Story Mode"
    >
      {/* Top Action Bar */}
      <div className="w-full max-w-md flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportVideo}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isExportingVideo ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Cancel ({exportProgress}%)</span>
              </>
            ) : (
              <>
                <Video size={14} />
                <span>Export Video</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleExportPng}
            disabled={isExportingPng || isExportingVideo}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-xs font-medium transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isExportingPng ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
            <span>Save Card</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            aria-label={isPlaying ? 'Pause story' : 'Play story'}
            className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            {isPlaying ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
              onClose();
            }}
            aria-label="Close story mode"
            className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {exportError && (
        <div className="w-full max-w-md mb-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
          {exportError}
        </div>
      )}

      {/* 9:16 Story Frame */}
      <div className="relative w-full max-w-md aspect-[9/16] max-h-[82vh] bg-zinc-950 border border-zinc-800 rounded-3xl overflow-hidden shadow-2xl flex flex-col justify-between p-6 select-none">
        {/* Ambient background glow */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-16 -left-16 w-72 h-72 rounded-full bg-purple-600/25 blur-[90px]" />
          <div className="absolute -bottom-16 -right-16 w-72 h-72 rounded-full bg-pink-600/20 blur-[90px]" />
        </div>

        {/* Top Progress Bars */}
        <div className="relative z-20 flex items-center gap-1.5">
          {Array.from({ length: SLIDE_COUNT }).map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setSlide(i)}
              aria-label={`Go to slide ${i + 1}`}
              className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden cursor-pointer"
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  i <= slide ? 'bg-white w-full' : 'w-0'
                }`}
              />
            </button>
          ))}
        </div>

        {/* Tap Zones */}
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous slide"
          className="absolute inset-y-16 left-0 w-1/3 z-10 cursor-pointer focus:outline-none"
        />
        <button
          type="button"
          onClick={goNext}
          aria-label="Next slide"
          className="absolute inset-y-16 right-0 w-1/3 z-10 cursor-pointer focus:outline-none"
        />

        {/* Slide Body */}
        <div className="relative z-10 flex-1 flex flex-col justify-center items-center text-center px-2 py-4">
          <div className="text-[11px] font-semibold tracking-widest uppercase text-zinc-400 mb-4">
            CineWrapped · {yearLabel}
          </div>

          {slide === 0 && (
            <div className="space-y-6 w-full">
              <div>
                <div className="font-display text-6xl sm:text-7xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-purple-400 via-pink-400 to-cyan-400">
                  {yearLabel}
                </div>
                <div className="font-display text-2xl font-bold text-white mt-2">
                  Your Screen Story
                </div>
                <p className="text-sm text-zinc-400 mt-1 tabular-nums">
                  {stats.tvCount > 0
                    ? `${stats.movieCount} movies · ${stats.tvCount} series`
                    : `${stats.totalMovies} movies rated`}
                </p>
              </div>
              <div className="relative z-20 flex items-center justify-center gap-3 pt-2">
                {stats.topRated.slice(0, 3).map((m) => (
                  <a
                    key={`${m.mediaType}-${m.id}`}
                    href={getTmdbItemUrl(m.id, m.mediaType, m.title)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    title={m.title}
                    className="hover:scale-105 transition-transform"
                  >
                    <PosterThumb
                      posterPath={m.posterPath}
                      title={m.title}
                      mediaType={m.mediaType}
                      className="w-20 h-28 shadow-lg"
                    />
                  </a>
                ))}
              </div>
            </div>
          )}

          {slide === 1 && (
            <div className="space-y-6 w-full">
              <div>
                <div className="inline-flex items-center gap-1.5 text-cyan-400 text-xs font-semibold mb-2">
                  <Clock size={14} />
                  <span>Total Watch Time</span>
                </div>
                <div className="font-display text-5xl font-black text-white tabular-nums">
                  {totalHours}h {remMinutes}m
                </div>
                <p className="text-sm text-cyan-300/90 mt-1 tabular-nums">
                  {totalDays} full days spent watching
                </p>
              </div>

              <div className="space-y-3 text-left bg-zinc-900/80 border border-zinc-800 rounded-2xl p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-zinc-400">Busiest Month</span>
                  <span className="font-semibold text-white tabular-nums">
                    {busiestMonth?.name || '—'} · {busiestMonth?.count || 0}
                  </span>
                </div>
                <div className="h-px bg-zinc-800" />
                <div className="flex items-center justify-between text-sm">
                  <span className="text-zinc-400">Peak Week</span>
                  <span className="font-semibold text-white tabular-nums">
                    Week {stats.busiestWeek.week} · {stats.busiestWeek.count} watched
                  </span>
                </div>
              </div>
            </div>
          )}

          {slide === 2 && (
            <div className="space-y-6 w-full">
              <div>
                <div className="text-xs font-semibold text-pink-400 mb-1">Top Genre</div>
                {topGenre?.tmdbUrl ? (
                  <a
                    href={topGenre.tmdbUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="relative z-20 font-display text-4xl sm:text-5xl font-black text-white hover:text-pink-300 hover:underline transition-colors inline-block"
                  >
                    {topGenre.name}
                  </a>
                ) : (
                  <div className="font-display text-4xl sm:text-5xl font-black text-white">
                    {topGenre?.name || '—'}
                  </div>
                )}
                <p className="text-sm text-zinc-400 mt-1 font-mono tabular-nums">
                  {topGenre?.count || 0} titles · ★ {(topGenre?.avgRating || 0).toFixed(1)} avg
                </p>
              </div>

              <div className="relative z-20 w-full space-y-3 text-left">
                {stats.topGenres.slice(0, 3).map((g, idx) => {
                  const pct = Math.max(12, Math.round((g.count / (topGenre?.count || 1)) * 100));
                  return (
                    <div key={g.name} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        {g.tmdbUrl ? (
                          <a
                            href={g.tmdbUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="text-zinc-200 font-medium hover:text-purple-300 hover:underline"
                          >
                            {idx + 1}. {g.name}
                          </a>
                        ) : (
                          <span className="text-zinc-200 font-medium">
                            {idx + 1}. {g.name}
                          </span>
                        )}
                        <span className="text-zinc-400 font-mono tabular-nums">{g.count}</span>
                      </div>
                      <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            idx === 0 ? 'bg-pink-500' : idx === 1 ? 'bg-purple-500' : 'bg-cyan-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {topDecade && (
                <p className="text-xs text-zinc-400">
                  Favorite Release Era:{' '}
                  <span className="text-white font-semibold">{topDecade.decade}</span> (
                  {topDecade.count} titles)
                </p>
              )}
            </div>
          )}

          {slide === 3 && (
            <div className="space-y-5 w-full">
              <div>
                <div className="inline-flex items-center gap-1.5 text-purple-400 text-xs font-semibold mb-1">
                  <Film size={14} />
                  <span>Most Watched Director</span>
                </div>
                {topDirector?.tmdbUrl ? (
                  <a
                    href={topDirector.tmdbUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="relative z-20 block font-display text-3xl sm:text-4xl font-black text-white text-balance hover:text-purple-300 hover:underline transition-colors"
                  >
                    {topDirector.name}
                  </a>
                ) : (
                  <div className="font-display text-3xl sm:text-4xl font-black text-white text-balance">
                    {topDirector?.name || 'Unknown'}
                  </div>
                )}
                <p className="text-sm text-purple-300 mt-1 font-mono tabular-nums">
                  {topDirector?.count || 0} films · ★ {(topDirector?.avgRating || 0).toFixed(1)} avg
                </p>
              </div>

              <div className="relative z-20 flex items-center justify-center gap-3">
                {(topDirector?.movies || []).slice(0, 3).map((m) => (
                  <a
                    key={`${m.mediaType}-${m.id}`}
                    href={getTmdbItemUrl(m.id, m.mediaType, m.title)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    title={m.title}
                    className="hover:scale-105 transition-transform"
                  >
                    <PosterThumb
                      posterPath={m.posterPath}
                      title={m.title}
                      mediaType={m.mediaType}
                      className="w-20 h-28"
                    />
                  </a>
                ))}
              </div>
            </div>
          )}

          {slide === 4 && (
            <div className="space-y-5 w-full">
              <div>
                <div className="inline-flex items-center gap-1.5 text-cyan-400 text-xs font-semibold mb-1">
                  <Users size={14} />
                  <span>Star of Your Screen</span>
                </div>
                {topActor?.tmdbUrl ? (
                  <a
                    href={topActor.tmdbUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="relative z-20 block font-display text-3xl sm:text-4xl font-black text-white text-balance hover:text-cyan-300 hover:underline transition-colors"
                  >
                    {topActor.name}
                  </a>
                ) : (
                  <div className="font-display text-3xl sm:text-4xl font-black text-white text-balance">
                    {topActor?.name || 'Unknown'}
                  </div>
                )}
                <p className="text-sm text-cyan-300 mt-1 font-mono tabular-nums">
                  {topActor?.count || 0} appearances · ★ {(topActor?.avgRating || 0).toFixed(1)} avg
                </p>
              </div>

              <div className="relative z-20 flex items-center justify-center gap-3">
                {(topActor?.movies || []).slice(0, 2).map((m) => (
                  <a
                    key={`${m.mediaType}-${m.id}`}
                    href={getTmdbItemUrl(m.id, m.mediaType, m.title)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    title={m.title}
                    className="hover:scale-105 transition-transform"
                  >
                    <PosterThumb
                      posterPath={m.posterPath}
                      title={m.title}
                      mediaType={m.mediaType}
                      className="w-24 h-36"
                    />
                  </a>
                ))}
              </div>
            </div>
          )}

          {slide === 5 && (
            <div className="space-y-5 w-full">
              <div className="inline-flex items-center gap-1.5 text-amber-400 text-xs font-semibold">
                <Award size={14} />
                <span>Your #1 Rated Pick</span>
              </div>

              {topMovie && (
                <a
                  href={getTmdbItemUrl(topMovie.id, topMovie.mediaType, topMovie.title)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="relative z-20 flex flex-col items-center gap-3 group"
                >
                  <PosterThumb
                    posterPath={topMovie.posterPath}
                    title={topMovie.title}
                    mediaType={topMovie.mediaType}
                    className="w-28 h-40 shadow-xl group-hover:scale-105 transition-transform"
                  />
                  <div>
                    <div className="font-display text-xl font-bold text-white text-balance group-hover:text-purple-300 group-hover:underline">
                      {topMovie.title}
                    </div>
                    <div className="inline-flex items-center gap-1 text-amber-400 font-mono text-sm font-bold mt-1">
                      <Star size={14} fill="currentColor" />
                      <span>{topMovie.userRating.toFixed(1)} / 10</span>
                    </div>
                  </div>
                </a>
              )}

              {topHotTake && (
                <a
                  href={getTmdbItemUrl(
                    topHotTake.movie.id,
                    topHotTake.movie.mediaType,
                    topHotTake.movie.title
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="relative z-20 block bg-zinc-900/80 border border-zinc-800 hover:border-zinc-700 rounded-2xl p-3.5 text-center transition-colors group"
                >
                  <div className="inline-flex items-center gap-1 text-emerald-400 text-[11px] font-semibold uppercase tracking-wider">
                    <Flame size={12} />
                    <span>Biggest Hot Take</span>
                  </div>
                  <div className="text-sm font-semibold text-white group-hover:text-purple-300 group-hover:underline mt-1 truncate">
                    {topHotTake.movie.title}
                  </div>
                  <div className="text-xs text-zinc-400 font-mono tabular-nums mt-0.5">
                    You {topHotTake.movie.userRating.toFixed(1)} · TMDb{' '}
                    {(topHotTake.movie.tmdbAverage || 0).toFixed(1)} (+{topHotTake.delta.toFixed(1)})
                  </div>
                </a>
              )}
            </div>
          )}

          {slide === 6 && (
            <div className="space-y-4 w-full">
              <div className="font-display text-2xl font-black text-white">
                {yearLabel} Summary
              </div>

              {topMovie && (
                <div className="relative z-20 flex justify-center">
                  <a
                    href={getTmdbItemUrl(topMovie.id, topMovie.mediaType, topMovie.title)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    title={topMovie.title}
                  >
                    <PosterThumb
                      posterPath={topMovie.posterPath}
                      title={topMovie.title}
                      mediaType={topMovie.mediaType}
                      className="w-20 h-28 hover:scale-105 transition-transform"
                    />
                  </a>
                </div>
              )}

              <div className="relative z-20 bg-zinc-900/85 border border-zinc-800 rounded-2xl p-4 divide-y divide-zinc-800/70 text-left">
                <div className="flex items-center justify-between py-2 first:pt-0 gap-3 text-xs">
                  <span className="text-zinc-400">Titles Watched</span>
                  <span className="font-semibold text-white tabular-nums">{stats.totalMovies}</span>
                </div>
                <div className="flex items-center justify-between py-2 gap-3 text-xs">
                  <span className="text-zinc-400">Watch Time</span>
                  <span className="font-semibold text-white tabular-nums">
                    {totalHours}h {remMinutes}m
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 gap-3 text-xs">
                  <span className="text-zinc-400">Avg Rating</span>
                  <span className="font-semibold text-white tabular-nums">{avgRating} / 10</span>
                </div>
                {[
                  { label: 'Top Genre', item: topGenre },
                  { label: 'Top Director', item: topDirector },
                  { label: 'Top Actor', item: topActor },
                ].map(({ label, item }) => (
                  <div
                    key={label}
                    className="flex items-center justify-between py-2 last:pb-0 gap-3 text-xs"
                  >
                    <span className="text-zinc-400">{label}</span>
                    {item?.tmdbUrl ? (
                      <a
                        href={item.tmdbUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="font-semibold text-white hover:text-purple-300 hover:underline truncate max-w-[180px]"
                      >
                        {item.name}
                      </a>
                    ) : (
                      <span className="font-semibold text-white truncate max-w-[180px]">
                        {item?.name || '—'}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Navigation Controls */}
        <div className="relative z-20 flex items-center justify-between text-xs text-zinc-400 pt-2">
          <button
            type="button"
            onClick={goPrev}
            disabled={slide === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-zinc-900 disabled:opacity-30 transition-colors cursor-pointer"
          >
            <ChevronLeft size={16} />
            <span>Back</span>
          </button>

          <span className="font-mono tabular-nums text-[11px] text-zinc-500">
            {slide + 1} / {SLIDE_COUNT}
          </span>

          <button
            type="button"
            onClick={goNext}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-zinc-900 text-zinc-200 transition-colors cursor-pointer"
          >
            <span>{slide === SLIDE_COUNT - 1 ? 'Replay' : 'Next'}</span>
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {isExportingVideo && (
        <div className="w-full max-w-md mt-3 space-y-1.5">
          <div className="flex justify-between text-xs text-zinc-400 font-mono tabular-nums">
            <span>Rendering 720×1280 story video…</span>
            <span>{exportProgress}%</span>
          </div>
          <div className="h-1.5 w-full bg-zinc-900 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all duration-150"
              style={{ width: `${exportProgress}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
