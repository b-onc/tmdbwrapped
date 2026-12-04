import React from 'react';
import tmdbLogo from '../assets/tmdb-logo.svg';

interface TmdbAttributionProps {
  className?: string;
}

// TMDb's API terms require apps to show the TMDb logo and this notice.
const TmdbAttribution: React.FC<TmdbAttributionProps> = ({ className = '' }) => (
  <div className={`flex flex-col items-center gap-2 text-center text-zinc-500 text-[11px] ${className}`}>
    <a
      href="https://www.themoviedb.org/"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="The Movie Database (TMDb)"
    >
      <img src={tmdbLogo} alt="The Movie Database (TMDb)" className="h-3 opacity-80 hover:opacity-100 transition-opacity" />
    </a>
    <p>This product uses the TMDb API but is not endorsed or certified by TMDb.</p>
  </div>
);

export default TmdbAttribution;
