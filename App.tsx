import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import {
  Upload,
  Film,
  Loader2,
  PlayCircle,
  Calendar,
  Clock,
  BarChart3,
  Users,
  Clapperboard,
  Video,
  Key,
  LogOut,
  ChevronDown,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  UserCheck,
  FileSpreadsheet,
  TrendingUp,
} from 'lucide-react';
import { parseCsv } from './services/csvParser';
import {
  createTmdbRequestToken,
  createTmdbAccessToken,
  fetchAllRatedMoviesFromAccount,
  enrichMoviesWithTmdb,
  getCacheKey,
  getTmdbPersonUrl,
  getTmdbGenreUrl,
} from './services/tmdbService';
import {
  loadPersistedState,
  savePersistedState,
  clearPersistedState,
} from './services/storageService';
import TmdbAttribution from './components/TmdbAttribution';
import {
  MovieData,
  AppState,
  WrappedStats,
  RawRatedMovie,
  EnrichedMovieDetails,
  TmdbSession,
  AuthMode,
  YearOption,
  MediaFilter,
  MediaType,
  YearlyTrendItem,
} from './types';
import {
  RatingHistogram,
  MonthlyActivityChart,
  DecadeDistributionChart,
  YearlyTrendChart,
} from './components/Charts';
import { StatCard, TopList, MovieRow, HotTakeSubCard } from './components/StatCards';
import { WrappedStoryModal } from './components/WrappedStoryModal';

const MIN_MOVIES_FOR_YEAR_SWITCH = 5;

const computeAvailableYears = (ratings: RawRatedMovie[]): YearOption[] => {
  const counts: Record<number, number> = {};
  for (const r of ratings) {
    const d = new Date(r.dateRated);
    if (!isNaN(d.getTime())) {
      const y = d.getFullYear();
      counts[y] = (counts[y] || 0) + 1;
    }
  }

  const allYears: YearOption[] = Object.entries(counts)
    .map(([year, count]) => ({ year: Number(year), count }))
    .sort((a, b) => b.year - a.year);

  const qualifying = allYears.filter((y) => y.count >= MIN_MOVIES_FOR_YEAR_SWITCH);
  return qualifying.length > 0 ? qualifying : allYears;
};

const pickDefaultYear = (years: YearOption[]): number => {
  if (years.length === 0) return new Date().getFullYear();
  const currentYear = new Date().getFullYear();
  const currentMatch = years.find(
    (y) => y.year === currentYear && y.count >= MIN_MOVIES_FOR_YEAR_SWITCH
  );
  if (currentMatch) return currentMatch.year;
  return years[0].year;
};

const computeStats = (
  ratings: RawRatedMovie[],
  cache: Record<string, EnrichedMovieDetails>,
  year: number | 'all',
  mediaFilter: MediaFilter = 'all'
): WrappedStats => {
  const isAllTime = year === 'all';

  const normalizeItems = (list: RawRatedMovie[]): MovieData[] =>
    list
      .filter((r) => {
        const d = new Date(r.dateRated);
        if (isNaN(d.getTime())) return false;
        const mType: MediaType = r.mediaType || 'movie';
        if (mediaFilter !== 'all' && mType !== mediaFilter) return false;
        return true;
      })
      .map((m) => {
        const mediaType: MediaType = m.mediaType || 'movie';
        const enriched = cache[getCacheKey(m.id, mediaType)] || {
          runtime: 0,
          genres: ['Unknown'],
          director: 'Unknown',
          directors: [],
          actors: [],
        };
        const directors =
          enriched.directors && enriched.directors.length > 0
            ? enriched.directors
            : enriched.director && enriched.director !== 'Unknown'
            ? [enriched.director]
            : ['Unknown'];

        return {
          id: m.id,
          mediaType,
          title: enriched.localizedTitle || m.title,
          originalTitle: enriched.originalTitle || m.originalTitle,
          originalLanguage: enriched.originalLanguage,
          releaseDate: enriched.releaseDate || m.releaseDate || '',
          posterPath: enriched.posterPath,
          backdropPath: enriched.backdropPath,
          userRating: m.userRating,
          tmdbAverage: enriched.tmdbAverage ?? m.tmdbAverage,
          dateRated: new Date(m.dateRated),
          runtime: enriched.runtime || 0,
          genres: enriched.genres && enriched.genres.length > 0 ? enriched.genres : ['Unknown'],
          director: directors[0] || 'Unknown',
          directors,
          actors: enriched.actors || [],
        };
      });

  const allNormalized = normalizeItems(ratings);

  // Yearly trend across all years (respecting mediaFilter)
  const yearBuckets: Record<number, { count: number; minutes: number; ratingSum: number }> = {};
  for (const item of allNormalized) {
    const y = item.dateRated.getFullYear();
    if (!yearBuckets[y]) {
      yearBuckets[y] = { count: 0, minutes: 0, ratingSum: 0 };
    }
    yearBuckets[y].count++;
    yearBuckets[y].minutes += item.runtime || 0;
    yearBuckets[y].ratingSum += item.userRating;
  }

  const yearlyTrend: YearlyTrendItem[] = Object.entries(yearBuckets)
    .map(([yStr, data]) => ({
      year: yStr,
      count: data.count,
      minutes: data.minutes,
      avgRating: data.count > 0 ? Number((data.ratingSum / data.count).toFixed(2)) : 0,
    }))
    .sort((a, b) => Number(a.year) - Number(b.year));

  const yearMovies = isAllTime
    ? allNormalized
    : allNormalized.filter((m) => m.dateRated.getFullYear() === year);

  const sortedMovies = [...yearMovies].sort(
    (a, b) => a.dateRated.getTime() - b.dateRated.getTime()
  );

  const totalMovies = sortedMovies.length;
  const movieCount = sortedMovies.filter((m) => m.mediaType === 'movie').length;
  const tvCount = sortedMovies.filter((m) => m.mediaType === 'tv').length;
  const totalMinutes = sortedMovies.reduce((acc, m) => acc + (m.runtime || 0), 0);

  let previousYearDeltaPct: number | null = null;
  let previousYearLabel: number | null = null;
  if (!isAllTime) {
    const prevBucket = yearBuckets[year - 1];
    if (prevBucket && prevBucket.count > 0) {
      previousYearLabel = year - 1;
      previousYearDeltaPct = Math.round(((totalMovies - prevBucket.count) / prevBucket.count) * 100);
    }
  }

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const moviesPerMonth = months.map((name, idx) => {
    const filtered = sortedMovies.filter((m) => m.dateRated.getMonth() === idx);
    return {
      name,
      count: filtered.length,
      minutes: filtered.reduce((acc, m) => acc + (m.runtime || 0), 0),
    };
  });

  // Preserve half-star ratings if any exist
  const hasHalfStars = sortedMovies.some((m) => !Number.isInteger(m.userRating));
  const hasPointFive = sortedMovies.some((m) => Math.round(m.userRating * 2) / 2 === 0.5);
  const ratingBuckets = hasHalfStars
    ? Array.from(
        { length: hasPointFive ? 20 : 19 },
        (_, i) => (hasPointFive ? 0.5 : 1) + i * 0.5
      )
    : Array.from({ length: 10 }, (_, i) => i + 1);

  const ratingDistribution = ratingBuckets.map((r) => ({
    rating: r,
    label: Number.isInteger(r) ? String(r) : r.toFixed(1),
    count: sortedMovies.filter((m) =>
      hasHalfStars ? Math.round(m.userRating * 2) / 2 === r : Math.round(m.userRating) === r
    ).length,
  }));

  // Non-overlapping Top 5 / Bottom 5
  const sortedByRating = [...sortedMovies].sort((a, b) => b.userRating - a.userRating);
  const topRated = sortedByRating.slice(0, 5);
  const topKeys = new Set(topRated.map((m) => `${m.mediaType}-${m.id}`));
  const remainingForLow = sortedByRating.filter((m) => !topKeys.has(`${m.mediaType}-${m.id}`));
  const lowestRated = remainingForLow.slice(-5).reverse();

  // Hot Takes (User vs TMDb Community Average)
  const withCommunity = sortedMovies
    .filter((m) => typeof m.tmdbAverage === 'number' && m.tmdbAverage > 0)
    .map((m) => ({
      movie: m,
      delta: Number((m.userRating - (m.tmdbAverage || 0)).toFixed(2)),
    }));

  const lovedMore = withCommunity
    .filter((h) => h.delta > 0)
    .sort((a, b) => b.delta - a.delta)
    .slice(0, 4);

  const tougherCritic = withCommunity
    .filter((h) => h.delta < 0)
    .sort((a, b) => a.delta - b.delta)
    .slice(0, 4);

  const weekReferenceYear = isAllTime
    ? sortedMovies[sortedMovies.length - 1]?.dateRated.getFullYear() || new Date().getFullYear()
    : year;

  const weekCounts: Record<number, number> = {};
  sortedMovies.forEach((m) => {
    const y = m.dateRated.getFullYear();
    const oneJan = new Date(y, 0, 1);
    const numberOfDays = Math.floor(
      (m.dateRated.getTime() - oneJan.getTime()) / (24 * 60 * 60 * 1000)
    );
    const week = Math.max(1, Math.ceil((m.dateRated.getDay() + 1 + numberOfDays) / 7));
    weekCounts[week] = (weekCounts[week] || 0) + 1;
  });
  const busiestWeekNum = Object.entries(weekCounts).sort((a, b) => b[1] - a[1])[0];
  const simpleDate = new Date(
    weekReferenceYear,
    0,
    1 + (parseInt(busiestWeekNum?.[0] || '1', 10) - 1) * 7
  );

  const personIdLookup: Record<string, number> = {};
  const genreIdLookup: Record<string, number> = {};
  for (const entry of Object.values(cache)) {
    if (entry?.personIds) {
      for (const [name, id] of Object.entries(entry.personIds)) {
        if (typeof id === 'number' && id > 0) personIdLookup[name] = id;
      }
    }
    if (entry?.genreIds) {
      for (const [name, id] of Object.entries(entry.genreIds)) {
        if (typeof id === 'number' && id > 0) genreIdLookup[name] = id;
      }
    }
  }

  const aggregateStats = (
    extractor: (m: MovieData) => string[],
    urlBuilder: (name: string) => string
  ): { name: string; count: number; avgRating: number; tmdbUrl: string; movies: MovieData[] }[] => {
    const map: Record<string, { count: number; movies: MovieData[] }> = {};

    sortedMovies.forEach((m) => {
      const keys = Array.from(new Set(extractor(m)));
      keys.forEach((k) => {
        if (!k || k === 'Unknown') return;
        if (!map[k]) {
          map[k] = { count: 0, movies: [] };
        }
        map[k].count++;
        map[k].movies.push(m);
      });
    });

    return Object.entries(map)
      .map(([name, data]) => {
        const avgRating =
          data.movies.reduce((sum, m) => sum + m.userRating, 0) / data.count;
        return {
          name,
          count: data.count,
          avgRating,
          tmdbUrl: urlBuilder(name),
          movies: data.movies,
        };
      })
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        if (b.avgRating !== a.avgRating) return b.avgRating - a.avgRating;
        return a.name.localeCompare(b.name);
      });
  };

  const topGenres = aggregateStats(
    (m) => m.genres,
    (name) => getTmdbGenreUrl(genreIdLookup[name], name)
  );
  const topDirectors = aggregateStats(
    (m) => (m.directors && m.directors.length > 0 ? m.directors : [m.director]),
    (name) => getTmdbPersonUrl(personIdLookup[name], name)
  );
  const topActors = aggregateStats(
    (m) => m.actors,
    (name) => getTmdbPersonUrl(personIdLookup[name], name)
  );

  const decadeCounts: Record<string, number> = {};
  sortedMovies.forEach((m) => {
    const y = parseInt((m.releaseDate || '').split('-')[0], 10);
    if (!isNaN(y)) {
      const decade = `${Math.floor(y / 10) * 10}s`;
      decadeCounts[decade] = (decadeCounts[decade] || 0) + 1;
    }
  });
  const releaseYearDistribution = Object.entries(decadeCounts).map(([decade, count]) => ({
    decade,
    count,
  }));

  return {
    year,
    isAllTime,
    totalMovies,
    movieCount,
    tvCount,
    totalMinutes,
    moviesPerMonth,
    ratingDistribution,
    topRated,
    lowestRated,
    hotTakes: { lovedMore, tougherCritic },
    busiestWeek: {
      week: parseInt(busiestWeekNum?.[0] || '1', 10),
      count: busiestWeekNum?.[1] || 0,
      startDate: simpleDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    },
    topGenres,
    topDirectors,
    topActors,
    releaseYearDistribution,
    yearlyTrend,
    previousYearDeltaPct,
    previousYearLabel,
  };
};

const App: React.FC = () => {
  const initialPersisted = useMemo(() => loadPersistedState(), []);

  const [appState, setAppState] = useState<AppState>(() =>
    initialPersisted ? AppState.READY : AppState.IDLE
  );
  const [authMode, setAuthMode] = useState<AuthMode>(
    () => initialPersisted?.session.mode || 'account'
  );
  const [tmdbToken, setTmdbToken] = useState<string>(
    () => initialPersisted?.session.tmdbToken || ''
  );
  const [session, setSession] = useState<TmdbSession | null>(
    () => initialPersisted?.session || null
  );
  const [rawRatings, setRawRatings] = useState<RawRatedMovie[]>(
    () => initialPersisted?.rawRatings || []
  );
  const [enrichedCache, setEnrichedCache] = useState<Record<string, EnrichedMovieDetails>>(
    () => initialPersisted?.enrichedCache || {}
  );
  const [selectedYear, setSelectedYear] = useState<number | 'all'>(
    () => initialPersisted?.selectedYear ?? new Date().getFullYear()
  );
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('all');

  const [progress, setProgress] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  // TMDb v4 OAuth step state
  const [requestToken, setRequestToken] = useState<string>('');
  const [isAuthorizing, setIsAuthorizing] = useState<boolean>(false);

  // Year switcher dropdown & Story Mode
  const [yearMenuOpen, setYearMenuOpen] = useState<boolean>(false);
  const [storyOpen, setStoryOpen] = useState<boolean>(false);
  const yearMenuRef = useRef<HTMLDivElement | null>(null);
  const backfillStartedRef = useRef<boolean>(false);

  const availableYears = useMemo(() => computeAvailableYears(rawRatings), [rawRatings]);
  const hasTvEntries = useMemo(
    () => rawRatings.some((r) => r.mediaType === 'tv'),
    [rawRatings]
  );

  const stats = useMemo(() => {
    if (appState !== AppState.READY || rawRatings.length === 0) return null;
    return computeStats(rawRatings, enrichedCache, selectedYear, mediaFilter);
  }, [appState, rawRatings, enrichedCache, selectedYear, mediaFilter]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (yearMenuRef.current && !yearMenuRef.current.contains(event.target as Node)) {
        setYearMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Quietly backfill posters, co-directors, and community scores for cached items from older sessions
  useEffect(() => {
    if (backfillStartedRef.current) return;
    if (appState !== AppState.READY || !session || rawRatings.length === 0) return;

    const targetList =
      selectedYear === 'all'
        ? rawRatings
        : rawRatings.filter((r) => {
            const d = new Date(r.dateRated);
            return !isNaN(d.getTime()) && d.getFullYear() === selectedYear;
          });

    const staleItems = targetList.filter((m) => {
      const key = getCacheKey(m.id, m.mediaType || 'movie');
      const cached = enrichedCache[key];
      return !cached || cached.directors === undefined || cached.personIds === undefined || cached.genreIds === undefined;
    });

    if (staleItems.length === 0) return;
    backfillStartedRef.current = true;

    enrichMoviesWithTmdb(
      staleItems.map((m) => ({
        id: m.id,
        title: m.title,
        mediaType: m.mediaType || 'movie',
      })),
      session.tmdbToken,
      () => {}
    ).then((updated) => {
      setEnrichedCache((prev) => {
        const merged = { ...prev, ...updated };
        savePersistedState({
          session,
          rawRatings,
          enrichedCache: merged,
          selectedYear,
        });
        return merged;
      });
    });
  }, [appState, session, rawRatings, enrichedCache, selectedYear]);

  const activateYear = useCallback(
    async (
      yearToLoad: number | 'all',
      allRatings: RawRatedMovie[],
      currentCache: Record<string, EnrichedMovieDetails>,
      activeSession: TmdbSession
    ) => {
      const scopedRatings =
        yearToLoad === 'all'
          ? allRatings
          : allRatings.filter((r) => {
              const d = new Date(r.dateRated);
              return !isNaN(d.getTime()) && d.getFullYear() === yearToLoad;
            });

      if (scopedRatings.length === 0) {
        throw new Error(
          yearToLoad === 'all'
            ? 'No rated titles found.'
            : `No ratings found for ${yearToLoad}.`
        );
      }

      const missingItems = scopedRatings.filter((m) => {
        const cached = currentCache[getCacheKey(m.id, m.mediaType || 'movie')];
        return !cached || cached.directors === undefined || cached.personIds === undefined || cached.genreIds === undefined;
      });

      let nextCache = currentCache;

      if (missingItems.length > 0) {
        setAppState(AppState.ENRICHING);
        setProgress(0);
        setStatusMessage(
          yearToLoad === 'all'
            ? 'Fetching posters & details across all years...'
            : `Fetching posters & localized details for ${yearToLoad}...`
        );
        await new Promise((resolve) => setTimeout(resolve, 40));

        const newlyEnriched = await enrichMoviesWithTmdb(
          missingItems.map((m) => ({
            id: m.id,
            title: m.title,
            mediaType: m.mediaType || 'movie',
          })),
          activeSession.tmdbToken,
          (prog) => setProgress(prog)
        );
        nextCache = { ...currentCache, ...newlyEnriched };
        setEnrichedCache(nextCache);
      }

      setSelectedYear(yearToLoad);
      setAppState(AppState.READY);

      savePersistedState({
        session: activeSession,
        rawRatings: allRatings,
        enrichedCache: nextCache,
        selectedYear: yearToLoad,
      });
    },
    []
  );

  // ---------------- CSV Import Flow ----------------
  const processFile = useCallback(
    async (file: File) => {
      try {
        if (!tmdbToken.trim()) {
          throw new Error('Please enter a valid TMDb API Read Access Token.');
        }

        setErrorMsg('');
        setAppState(AppState.PARSING);
        setStatusMessage('Reading your TMDb export...');
        await new Promise((resolve) => setTimeout(resolve, 40));

        const rawData = await parseCsv(file);

        const parsedRatings: RawRatedMovie[] = rawData
          .filter(
            (r) =>
              (r.Type === 'movie' || r.Type === 'tv') &&
              r['Date Rated'] &&
              r['Your Rating'] &&
              r['TMDb ID']
          )
          .map((r): RawRatedMovie | null => {
            const cleanId = String(r['TMDb ID']).trim();
            if (!/^\d+$/.test(cleanId)) return null;
            const dateRated = new Date(r['Date Rated']);
            const ratingVal = parseFloat(r['Your Rating']);
            const tmdbAvg = parseFloat(r['Rating']);
            if (isNaN(dateRated.getTime()) || isNaN(ratingVal)) return null;
            return {
              id: cleanId,
              mediaType: r.Type === 'tv' ? 'tv' : 'movie',
              title: r.Name,
              releaseDate: r['Release Date'] || '',
              userRating: ratingVal,
              tmdbAverage: !isNaN(tmdbAvg) ? tmdbAvg : undefined,
              dateRated: dateRated.toISOString(),
            };
          })
          .filter((item): item is RawRatedMovie => item !== null);

        if (parsedRatings.length === 0) {
          throw new Error(
            "No rated movies or TV shows found in the CSV. Make sure you exported 'Type', 'TMDb ID', 'Your Rating', and 'Date Rated' columns."
          );
        }

        const years = computeAvailableYears(parsedRatings);
        const targetYear = pickDefaultYear(years);
        const nextSession: TmdbSession = {
          mode: 'csv',
          tmdbToken: tmdbToken.trim(),
        };

        setSession(nextSession);
        setRawRatings(parsedRatings);
        setMediaFilter('all');

        await activateYear(targetYear, parsedRatings, enrichedCache, nextSession);
      } catch (err: any) {
        console.error(err);
        setErrorMsg(err.message || 'An unexpected error occurred.');
        setAppState(AppState.ERROR);
      }
    },
    [tmdbToken, enrichedCache, activateYear]
  );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  // ---------------- TMDb Account Direct Sync Flow ----------------
  const handleStartTmdbAuth = async () => {
    try {
      if (!tmdbToken.trim()) {
        setErrorMsg('Please enter your TMDb API Read Access Token first.');
        return;
      }
      setErrorMsg('');
      setIsAuthorizing(true);
      const token = await createTmdbRequestToken(tmdbToken.trim());
      setRequestToken(token);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to start TMDb authorization.');
    } finally {
      setIsAuthorizing(false);
    }
  };

  const syncAccountRatings = useCallback(
    async (activeSession: TmdbSession, preferredYear?: number | 'all') => {
      if (!activeSession.userAccessToken || !activeSession.accountId) {
        throw new Error('Missing TMDb account credentials.');
      }

      setAppState(AppState.PARSING);
      setProgress(0);
      setStatusMessage('Fetching your rated movies & TV shows from TMDb...');
      await new Promise((resolve) => setTimeout(resolve, 40));

      const fetchedRatings = await fetchAllRatedMoviesFromAccount(
        activeSession.userAccessToken,
        activeSession.accountId,
        (_fetched, label) => {
          setStatusMessage(label);
        }
      );

      if (fetchedRatings.length === 0) {
        throw new Error('No rated movies or TV shows found on your TMDb account.');
      }

      const years = computeAvailableYears(fetchedRatings);
      const yearToLoad: number | 'all' =
        preferredYear === 'all'
          ? 'all'
          : preferredYear && years.some((y) => y.year === preferredYear)
          ? preferredYear
          : pickDefaultYear(years);

      setSession(activeSession);
      setRawRatings(fetchedRatings);
      setMediaFilter('all');

      await activateYear(yearToLoad, fetchedRatings, enrichedCache, activeSession);
    },
    [enrichedCache, activateYear]
  );

  const handleFinishTmdbAuth = async () => {
    try {
      if (!requestToken || !tmdbToken.trim()) return;
      setErrorMsg('');
      setIsAuthorizing(true);
      const { accessToken, accountId } = await createTmdbAccessToken(
        tmdbToken.trim(),
        requestToken
      );
      const nextSession: TmdbSession = {
        mode: 'account',
        tmdbToken: tmdbToken.trim(),
        userAccessToken: accessToken,
        accountId,
      };
      setRequestToken('');
      await syncAccountRatings(nextSession);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Could not complete TMDb authorization.');
      if (appState !== AppState.IDLE) {
        setAppState(AppState.ERROR);
      }
    } finally {
      setIsAuthorizing(false);
    }
  };

  const handleRefreshSync = async () => {
    if (!session || session.mode !== 'account') return;
    try {
      setErrorMsg('');
      await syncAccountRatings(session, selectedYear);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Failed to refresh your TMDb ratings.');
      setAppState(AppState.READY);
    }
  };

  const handleSelectYear = async (year: number | 'all') => {
    setYearMenuOpen(false);
    if (year === selectedYear || !session) return;
    try {
      setErrorMsg('');
      await activateYear(year, rawRatings, enrichedCache, session);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || `Failed to load ${year}.`);
      setAppState(AppState.READY);
    }
  };

  const handleLogout = () => {
    clearPersistedState();
    setSession(null);
    setRawRatings([]);
    setEnrichedCache({});
    setTmdbToken('');
    setRequestToken('');
    setErrorMsg('');
    setProgress(0);
    setMediaFilter('all');
    setYearMenuOpen(false);
    setStoryOpen(false);
    backfillStartedRef.current = false;
    setAppState(AppState.IDLE);
  };

  const getBusiestMonth = () => {
    if (!stats?.moviesPerMonth) return null;
    return [...stats.moviesPerMonth].sort((a, b) => b.count - a.count)[0];
  };

  // ---------------- Render ----------------

  if (appState === AppState.IDLE || (appState === AppState.ERROR && !stats)) {
    const approvalUrl = requestToken
      ? `https://www.themoviedb.org/auth/access?request_token=${encodeURIComponent(requestToken)}`
      : '';

    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-wrapped-dark text-white relative overflow-hidden">
        {/* Background Gradients */}
        <div className="absolute top-0 left-0 w-full h-full opacity-20 pointer-events-none">
          <div className="absolute top-10 left-10 w-96 h-96 bg-purple-600 rounded-full blur-[120px]"></div>
          <div className="absolute bottom-10 right-10 w-96 h-96 bg-blue-600 rounded-full blur-[120px]"></div>
        </div>

        <div className="max-w-md w-full relative z-10 bg-zinc-900/80 backdrop-blur-xl p-8 rounded-3xl border border-zinc-800 shadow-2xl">
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-500 to-pink-500 mb-4 shadow-lg shadow-purple-500/20">
              <PlayCircle size={32} className="text-white" />
            </div>
            <h1 className="font-display text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-zinc-400">
              CineWrapped
            </h1>
            <p className="text-zinc-400 mt-2 text-sm">Visualize your TMDb movies &amp; series.</p>
          </div>

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800 mb-6">
            <button
              type="button"
              onClick={() => {
                setAuthMode('account');
                setErrorMsg('');
              }}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                authMode === 'account'
                  ? 'bg-zinc-800 text-white shadow'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <UserCheck size={14} />
              TMDb Account
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('csv');
                setErrorMsg('');
              }}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                authMode === 'csv'
                  ? 'bg-zinc-800 text-white shadow'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <FileSpreadsheet size={14} />
              CSV Export
            </button>
          </div>

          <div className="space-y-5">
            {/* API Token Input */}
            <div>
              <label className="block text-xs font-semibold tracking-wide text-zinc-400 mb-2">
                TMDb API Read Access Token
              </label>
              <div className="relative group">
                <Key
                  className="absolute left-3 top-3 text-zinc-500 group-focus-within:text-purple-400 transition-colors"
                  size={16}
                />
                <input
                  type="password"
                  value={tmdbToken}
                  onChange={(e) => {
                    setTmdbToken(e.target.value);
                    if (requestToken) setRequestToken('');
                  }}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl py-2.5 pl-10 pr-4 text-sm text-white focus:ring-2 focus:ring-purple-500 focus:border-transparent outline-none transition-all placeholder-zinc-600"
                  placeholder="eyJhbGciOiJIUzI1NiIsIn..."
                />
              </div>
              <p className="text-[11px] text-zinc-500 mt-2 flex justify-between">
                <span>Found in API Settings (v4 Auth).</span>
                <a
                  href="https://www.themoviedb.org/settings/api"
                  target="_blank"
                  rel="noreferrer"
                  className="text-purple-400 hover:underline"
                >
                  Get Token &rarr;
                </a>
              </p>
            </div>

            {authMode === 'account' ? (
              <div className="space-y-4">
                <p className="text-xs text-zinc-400 leading-relaxed bg-zinc-950/70 border border-zinc-800/80 rounded-xl p-3">
                  Your Read Access Token only reads public metadata. Authorize once with TMDb to
                  import your rated movies, TV shows, and rating dates directly—no CSV needed.
                </p>

                {!requestToken ? (
                  <button
                    type="button"
                    onClick={handleStartTmdbAuth}
                    disabled={!tmdbToken.trim() || isAuthorizing}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 disabled:opacity-40 disabled:cursor-not-allowed font-semibold text-sm text-white flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    {isAuthorizing ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Connecting to TMDb...
                      </>
                    ) : (
                      <>
                        <UserCheck size={16} />
                        Connect TMDb Account
                      </>
                    )}
                  </button>
                ) : (
                  <div className="space-y-3 bg-zinc-950/90 border border-purple-500/30 rounded-2xl p-4">
                    <div className="text-xs font-semibold text-purple-300 flex items-center gap-2">
                      <CheckCircle2 size={14} />
                      Approve access in your TMDb tab
                    </div>
                    <a
                      href={approvalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                    >
                      1. Open TMDb &amp; Click Allow
                      <ExternalLink size={14} />
                    </a>
                    <button
                      type="button"
                      onClick={handleFinishTmdbAuth}
                      disabled={isAuthorizing}
                      className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 disabled:opacity-50 font-semibold text-xs text-white flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                      {isAuthorizing ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          Verifying...
                        </>
                      ) : (
                        '2. Finish & Fetch My Ratings'
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRequestToken('');
                        setErrorMsg('');
                      }}
                      className="w-full text-[11px] text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
                    >
                      Cancel &amp; start over
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div
                className={`transition-all duration-300 ${
                  tmdbToken.trim() ? 'opacity-100' : 'opacity-50 grayscale pointer-events-none'
                }`}
              >
                <label className="block text-xs font-semibold tracking-wide text-zinc-400 mb-2">
                  Upload TMDb Export (CSV)
                </label>
                <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-zinc-700 rounded-xl cursor-pointer hover:border-purple-500 hover:bg-zinc-800/50 transition-all group">
                  <div className="flex flex-col items-center justify-center pt-5 pb-6">
                    <Upload className="w-8 h-8 mb-3 text-zinc-500 group-hover:text-purple-400 transition-colors" />
                    <p className="mb-1 text-sm text-zinc-400">Click to upload CSV</p>
                  </div>
                  <input
                    type="file"
                    accept=".csv"
                    className="hidden"
                    onChange={handleFileUpload}
                    disabled={!tmdbToken.trim()}
                  />
                </label>
              </div>
            )}

            {errorMsg && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-red-400 text-xs">
                {errorMsg}
              </div>
            )}
          </div>

          <TmdbAttribution className="mt-8 pt-6 border-t border-zinc-800" />
        </div>
      </div>
    );
  }

  if (appState === AppState.PARSING || appState === AppState.ENRICHING || !stats) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-wrapped-dark text-white relative">
        <Loader2 className="w-12 h-12 text-purple-500 animate-spin mb-4" />
        <h2 className="font-display text-xl font-bold">
          {statusMessage ||
            (appState === AppState.PARSING
              ? 'Reading your diary...'
              : 'Fetching details...')}
        </h2>
        {appState === AppState.ENRICHING && (
          <div className="w-64 h-1 bg-zinc-800 rounded-full mt-6 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
        <p className="text-zinc-500 text-sm mt-4 animate-pulse">
          Querying The Movie Database (TMDb)
        </p>
      </div>
    );
  }

  const busiestMonth = getBusiestMonth();
  const canSwitchYears = availableYears.length > 1;
  const yearDisplay = stats.isAllTime ? 'All-Time' : String(stats.year);
  const avgRatingDisplay = (
    stats.ratingDistribution.reduce((acc, curr) => acc + curr.rating * curr.count, 0) /
    (stats.totalMovies || 1)
  ).toFixed(1);

  const watchedSubtext = stats.isAllTime
    ? stats.tvCount > 0
      ? `${stats.movieCount} movies · ${stats.tvCount} series`
      : `Across ${stats.yearlyTrend.length} years`
    : stats.previousYearDeltaPct !== null && stats.previousYearLabel
    ? `${stats.previousYearDeltaPct >= 0 ? '+' : ''}${stats.previousYearDeltaPct}% vs ${stats.previousYearLabel}`
    : stats.tvCount > 0
    ? `${stats.movieCount} movies · ${stats.tvCount} series`
    : undefined;

  return (
    <div className="min-h-screen bg-[#050507] text-white p-4 md:p-8 font-sans selection:bg-purple-500/30">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-4 border-b border-zinc-900">
          <div className="relative" ref={yearMenuRef}>
            {canSwitchYears ? (
              <button
                type="button"
                onClick={() => setYearMenuOpen((prev) => !prev)}
                aria-expanded={yearMenuOpen}
                aria-haspopup="listbox"
                title="Switch year or All-Time"
                className="group inline-flex items-center gap-3 text-left cursor-pointer focus:outline-none"
              >
                <span className="font-display text-5xl md:text-7xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-purple-400 via-pink-500 to-cyan-400">
                  {yearDisplay}
                </span>
                <span className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 group-hover:text-white group-hover:border-zinc-700 transition-colors">
                  <ChevronDown
                    size={22}
                    className={`transition-transform duration-200 ${yearMenuOpen ? 'rotate-180' : ''}`}
                  />
                </span>
              </button>
            ) : (
              <h1 className="font-display text-5xl md:text-7xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-purple-400 via-pink-500 to-cyan-400">
                {yearDisplay}
              </h1>
            )}

            {canSwitchYears && yearMenuOpen && (
              <div
                role="listbox"
                aria-label="Select year"
                className="absolute left-0 top-full mt-2 w-64 bg-zinc-900/95 backdrop-blur-xl border border-zinc-800 rounded-2xl shadow-2xl p-2 z-50"
              >
                <div className="px-3 py-1.5 text-[11px] font-semibold text-zinc-500">
                  Switch Timeframe
                </div>
                <div className="max-h-72 overflow-y-auto space-y-1">
                  <button
                    type="button"
                    role="option"
                    aria-selected={stats.isAllTime}
                    onClick={() => handleSelectYear('all')}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm transition-colors cursor-pointer ${
                      stats.isAllTime
                        ? 'bg-purple-500/20 text-purple-300 font-semibold'
                        : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
                    }`}
                  >
                    <span className="font-display font-bold">All-Time</span>
                    <span className="text-xs text-zinc-500 tabular-nums">
                      {rawRatings.length} titles
                    </span>
                  </button>
                  <div className="h-px bg-zinc-800 my-1" />
                  {availableYears.map((opt) => {
                    const isActive = !stats.isAllTime && opt.year === stats.year;
                    return (
                      <button
                        key={opt.year}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onClick={() => handleSelectYear(opt.year)}
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-purple-500/20 text-purple-300 font-semibold'
                            : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
                        }`}
                      >
                        <span className="font-mono font-bold tabular-nums">{opt.year}</span>
                        <span className="text-xs text-zinc-500 tabular-nums">
                          {opt.count} titles
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <p className="text-lg text-zinc-400 font-medium tracking-tight mt-1">
              {stats.isAllTime ? 'Your Complete Screen History' : 'Your Year in Film & Series'}
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-5 md:justify-end">
            <div className="md:text-right">
              <div className="text-xs text-zinc-500 font-medium mb-1">Total Watch Time</div>
              <div className="font-display text-3xl font-bold text-white tabular-nums">
                {Math.floor((stats.totalMinutes || 0) / 60)}
                <span className="text-zinc-600 text-lg">h</span> {(stats.totalMinutes || 0) % 60}
                <span className="text-zinc-600 text-lg">m</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setStoryOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-xs font-semibold text-white transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-lg shadow-purple-500/20"
              >
                <PlayCircle size={15} />
                Play Story
              </button>

              {session?.mode === 'account' && (
                <button
                  type="button"
                  onClick={handleRefreshSync}
                  title="Sync latest ratings from TMDb"
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw size={14} />
                  Sync
                </button>
              )}

              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-rose-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut size={14} />
                Log out
              </button>
            </div>
          </div>
        </header>

        {/* Media Filter Bar when TV series are present */}
        {hasTvEntries && (
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-xl">
              {(['all', 'movie', 'tv'] as MediaFilter[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setMediaFilter(mode)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mediaFilter === mode
                      ? 'bg-zinc-800 text-white shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {mode === 'all' ? 'All Titles' : mode === 'movie' ? 'Movies' : 'TV Series'}
                </button>
              ))}
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-4 text-red-400 text-sm">
            {errorMsg}
          </div>
        )}

        {/* Hero Stats */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Titles Watched"
            value={stats.totalMovies || 0}
            sub={watchedSubtext}
            icon={<Film size={18} />}
            color="text-pink-500"
          />
          <StatCard
            title="Busiest Month"
            value={busiestMonth?.name || '-'}
            sub={`${busiestMonth?.count || 0} titles`}
            icon={<Calendar size={18} />}
            color="text-blue-400"
          />
          <StatCard
            title="Active Week"
            value={`Week ${stats.busiestWeek.week}`}
            sub={`Started ${stats.busiestWeek.startDate}`}
            icon={<Clock size={18} />}
            color="text-purple-400"
          />
          <StatCard
            title="Avg Rating"
            value={avgRatingDisplay}
            sub="Out of 10"
            icon={<BarChart3 size={18} />}
            color="text-emerald-400"
          />
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Charts & Highlights */}
          <div className="lg:col-span-2 space-y-6">
            {stats.isAllTime && stats.yearlyTrend.length > 1 && (
              <div className="bg-zinc-900/60 border border-zinc-800/90 p-6 rounded-2xl">
                <h3 className="font-display text-lg font-bold mb-5 flex items-center gap-2.5">
                  <TrendingUp className="text-purple-400" size={18} />
                  Year-over-Year Activity &amp; Avg Rating
                </h3>
                <YearlyTrendChart data={stats.yearlyTrend} />
              </div>
            )}

            <div className="bg-zinc-900/60 border border-zinc-800/90 p-6 rounded-2xl">
              <h3 className="font-display text-lg font-bold mb-5 flex items-center gap-2.5">
                <Calendar className="text-pink-500" size={18} />
                Monthly Breakdown
              </h3>
              <MonthlyActivityChart data={stats.moviesPerMonth || []} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-zinc-900/60 border border-zinc-800/90 p-6 rounded-2xl">
                <h3 className="font-display text-lg font-bold mb-5 flex items-center gap-2.5">
                  <BarChart3 className="text-purple-500" size={18} />
                  Rating Distribution
                </h3>
                <RatingHistogram data={stats.ratingDistribution || []} />
              </div>
              <div className="bg-zinc-900/60 border border-zinc-800/90 p-6 rounded-2xl">
                <h3 className="font-display text-lg font-bold mb-5 flex items-center gap-2.5">
                  <Clock className="text-cyan-500" size={18} />
                  Eras Watched
                </h3>
                <DecadeDistributionChart data={stats.releaseYearDistribution || []} />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <MovieRow title="Top 5 Favorites" movies={stats.topRated || []} type="top" />
              <MovieRow title="Bottom 5" movies={stats.lowestRated || []} type="low" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <HotTakeSubCard
                title="Loved More Than Crowd"
                subtitle="Rated higher than TMDb average"
                items={stats.hotTakes.lovedMore}
                variant="loved"
              />
              <HotTakeSubCard
                title="Tougher Critic"
                subtitle="Rated lower than TMDb average"
                items={stats.hotTakes.tougherCritic}
                variant="critic"
              />
            </div>
          </div>

          {/* Right Column: Top Lists */}
          <div className="space-y-6">
            <TopList
              title="Top Genres"
              items={stats.topGenres || []}
              icon={<Clapperboard size={18} />}
            />
            <TopList
              title="Top Directors"
              items={stats.topDirectors || []}
              icon={<Video size={18} />}
            />
            <TopList
              title="Most Watched Actors"
              items={stats.topActors || []}
              icon={<Users size={18} />}
            />
          </div>
        </div>

        <footer className="text-center text-zinc-600 text-xs py-10 border-t border-zinc-900">
          <p className="mb-4">Generated with CineWrapped</p>
          <TmdbAttribution />
        </footer>
      </div>

      {storyOpen && <WrappedStoryModal stats={stats} onClose={() => setStoryOpen(false)} />}
    </div>
  );
};

export default App;