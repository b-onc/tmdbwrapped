export type MediaType = 'movie' | 'tv';

// Raw structure from CSV
export interface TmdbCsvRow {
  "TMDb ID": string;
  "IMDb ID": string;
  "Type": string;
  "Name": string;
  "Release Date": string; // YYYY-MM-DD
  "Rating": string; // TMDb average
  "Your Rating": string; // User rating
  "Date Rated": string; // YYYY-MM-DD...
}

// Normalized rated entry across CSV and TMDb API sources
export interface RawRatedMovie {
  id: string;
  mediaType?: MediaType;
  title: string;
  originalTitle?: string;
  releaseDate: string;
  userRating: number;
  tmdbAverage?: number;
  dateRated: string; // ISO string
}

// Enriched details cached per item
export interface EnrichedMovieDetails {
  mediaType?: MediaType;
  localizedTitle?: string;
  originalTitle?: string;
  originalLanguage?: string;
  releaseDate?: string;
  posterPath?: string;
  backdropPath?: string;
  tmdbAverage?: number;
  runtime: number; // minutes
  genres: string[];
  genreIds?: Record<string, number>;
  director: string;
  directors?: string[];
  personIds?: Record<string, number>;
  actors: string[];
}

// Enriched item used for stats calculation
export interface MovieData {
  id: string;
  mediaType: MediaType;
  title: string;
  originalTitle?: string;
  originalLanguage?: string;
  releaseDate: string;
  posterPath?: string;
  backdropPath?: string;
  userRating: number;
  tmdbAverage?: number;
  dateRated: Date;
  // Enriched fields
  runtime: number; // minutes
  genres: string[];
  director: string;
  directors: string[];
  actors: string[];
  posterPrompt?: string;
}

export interface StatItem {
  name: string;
  count: number;
  avgRating?: number;
  tmdbUrl?: string;
  movies: MovieData[];
}

export interface YearOption {
  year: number;
  count: number;
}

export interface HotTakeItem {
  movie: MovieData;
  delta: number; // userRating - tmdbAverage
}

export interface YearlyTrendItem {
  year: string;
  count: number;
  minutes: number;
  avgRating: number;
}

export interface WrappedStats {
  year: number | 'all';
  isAllTime: boolean;
  totalMovies: number;
  movieCount: number;
  tvCount: number;
  totalMinutes: number;
  moviesPerMonth: { name: string; count: number; minutes: number }[];
  ratingDistribution: { rating: number; label: string; count: number }[];
  topRated: MovieData[];
  lowestRated: MovieData[];
  hotTakes: {
    lovedMore: HotTakeItem[];
    tougherCritic: HotTakeItem[];
  };
  busiestWeek: { week: number; count: number; startDate: string };
  topGenres: StatItem[];
  topDirectors: StatItem[];
  topActors: StatItem[];
  releaseYearDistribution: { decade: string; count: number }[];
  yearlyTrend: YearlyTrendItem[];
  previousYearDeltaPct?: number | null;
  previousYearLabel?: number | null;
}

export type AuthMode = 'account' | 'csv';
export type MediaFilter = 'all' | 'movie' | 'tv';

export interface TmdbSession {
  mode: AuthMode;
  tmdbToken: string;
  userAccessToken?: string;
  accountId?: string;
}

export interface PersistedAppState {
  version: number;
  session: TmdbSession;
  rawRatings: RawRatedMovie[];
  enrichedCache: Record<string, EnrichedMovieDetails>;
  selectedYear: number | 'all';
}

export enum AppState {
  IDLE,
  PARSING,
  ENRICHING,
  READY,
  ERROR
}