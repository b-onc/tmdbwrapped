import { EnrichedMovieDetails, MediaType, RawRatedMovie } from "../types";

const BASE_V3_URL = "https://api.themoviedb.org/3";
const BASE_V4_URL = "https://api.themoviedb.org/4";

export const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";
const SAFE_TMDB_PATH_RE = /^\/[A-Za-z0-9_.-]+$/;
const SAFE_NUMERIC_ID_RE = /^\d+$/;

export const getCacheKey = (id: string, mediaType: MediaType = "movie"): string =>
  mediaType === "tv" ? `tv:${id}` : id;

export const getPosterUrl = (
  posterPath?: string,
  size: "w185" | "w342" | "w500" = "w342"
): string | null =>
  posterPath && SAFE_TMDB_PATH_RE.test(posterPath)
    ? `${TMDB_IMAGE_BASE}/${size}${posterPath}`
    : null;

export const getTmdbItemUrl = (
  id: string,
  mediaType: MediaType = "movie",
  fallbackTitle?: string
): string => {
  if (SAFE_NUMERIC_ID_RE.test(id)) {
    return `https://www.themoviedb.org/${mediaType === "tv" ? "tv" : "movie"}/${id}`;
  }
  return `https://www.themoviedb.org/search?query=${encodeURIComponent(fallbackTitle || "")}`;
};

export const getTmdbPersonUrl = (personId: number | undefined, name: string): string => {
  if (typeof personId === "number" && Number.isInteger(personId) && personId > 0) {
    return `https://www.themoviedb.org/person/${personId}`;
  }
  return `https://www.themoviedb.org/search/person?query=${encodeURIComponent(name)}`;
};

export const getTmdbGenreUrl = (genreId: number | undefined, name: string): string => {
  if (typeof genreId === "number" && Number.isInteger(genreId) && genreId > 0) {
    return `https://www.themoviedb.org/genre/${genreId}`;
  }
  return `https://www.themoviedb.org/search?query=${encodeURIComponent(name)}`;
};

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const NON_LATIN_REGEX = /[^\u0000-\u024F\u1E00-\u1EFF\u2000-\u206F]/;

const hasNonLatinScript = (text: string): boolean => NON_LATIN_REGEX.test(text);

const personNameCache = new Map<number, string>();

const resolveLocalizedPersonName = async (
  person: { id?: number; name?: string } | undefined,
  token: string
): Promise<{ id?: number; name: string }> => {
  const rawName = person?.name?.trim();
  const id = typeof person?.id === "number" && Number.isInteger(person.id) ? person.id : undefined;
  if (!rawName) return { id, name: "Unknown" };
  if (!hasNonLatinScript(rawName) || !id) {
    return { id, name: rawName };
  }

  const cached = personNameCache.get(id);
  if (cached) return { id, name: cached };

  try {
    const res = await fetch(`${BASE_V3_URL}/person/${id}?language=en-US`, {
      headers: {
        accept: "application/json",
        Authorization: `Bearer ${token.trim()}`,
      },
    });
    if (res.ok) {
      const data = await res.json();
      if (data.name && !hasNonLatinScript(data.name)) {
        personNameCache.set(id, data.name);
        return { id, name: data.name };
      }
      if (Array.isArray(data.also_known_as)) {
        const latinAlias = data.also_known_as.find(
          (alias: unknown): alias is string =>
            typeof alias === "string" && alias.trim().length > 0 && !hasNonLatinScript(alias)
        );
        if (latinAlias) {
          personNameCache.set(id, latinAlias.trim());
          return { id, name: latinAlias.trim() };
        }
      }
    }
  } catch {
    // Fallback to rawName
  }

  personNameCache.set(id, rawName);
  return { id, name: rawName };
};

const resolveLocalizedTitle = (data: any, mediaType: MediaType): string | undefined => {
  const rawTitle = mediaType === "tv" ? data.name : data.title;
  const rawOriginal = mediaType === "tv" ? data.original_name : data.original_title;

  const title = typeof rawTitle === "string" ? rawTitle.trim() : "";
  const originalTitle = typeof rawOriginal === "string" ? rawOriginal.trim() : "";
  const originalLang = data.original_language;

  if (
    originalLang &&
    originalLang !== "en" &&
    (!title || title === originalTitle || hasNonLatinScript(title)) &&
    Array.isArray(data.translations?.translations)
  ) {
    const enTranslations = data.translations.translations.filter(
      (t: any) => {
        const candidate = mediaType === "tv" ? t?.data?.name : t?.data?.title;
        return t?.iso_639_1 === "en" && typeof candidate === "string" && candidate.trim().length > 0;
      }
    );
    const usOrGb = enTranslations.find((t: any) => t.iso_3166_1 === "US" || t.iso_3166_1 === "GB");
    const best = usOrGb || enTranslations[0];
    if (best) {
      const candidate = mediaType === "tv" ? best.data.name : best.data.title;
      return candidate.trim();
    }
  }

  return title || originalTitle || undefined;
};

// ---------------- TMDb v4 Account Auth & Sync ----------------

export const createTmdbRequestToken = async (readAccessToken: string): Promise<string> => {
  const res = await fetch(`${BASE_V4_URL}/auth/request_token`, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      Authorization: `Bearer ${readAccessToken.trim()}`,
    },
    body: JSON.stringify({}),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.request_token) {
    throw new Error(
      data.status_message || "Could not create TMDb request token. Check your API Read Access Token."
    );
  }
  return data.request_token;
};

export const createTmdbAccessToken = async (
  readAccessToken: string,
  requestToken: string
): Promise<{ accessToken: string; accountId: string }> => {
  const res = await fetch(`${BASE_V4_URL}/auth/access_token`, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      Authorization: `Bearer ${readAccessToken.trim()}`,
    },
    body: JSON.stringify({ request_token: requestToken }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token || !data.account_id) {
    throw new Error(
      "Authorization was not completed yet. Open the TMDb approval link, click 'Allow', and try again."
    );
  }
  return {
    accessToken: data.access_token,
    accountId: data.account_id,
  };
};

const fetchRatedPagedList = async (
  userAccessToken: string,
  accountId: string,
  mediaType: MediaType,
  onPage?: (count: number) => void
): Promise<RawRatedMovie[]> => {
  const results: RawRatedMovie[] = [];
  let page = 1;
  let totalPages = 1;
  const endpointSegment = mediaType === "tv" ? "tv" : "movie";
  const safeAccountId = encodeURIComponent(accountId);

  while (page <= totalPages) {
    const url = `${BASE_V4_URL}/account/${safeAccountId}/${endpointSegment}/rated?page=${page}&language=en-US&sort_by=created_at.desc`;
    const res = await fetch(url, {
      headers: {
        accept: "application/json",
        Authorization: `Bearer ${userAccessToken}`,
      },
    });

    if (res.status === 429) {
      await sleep(1000);
      continue;
    }

    if (!res.ok) {
      if (mediaType === "tv" && res.status === 404) {
        return results;
      }
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.status_message || `Failed to fetch rated ${endpointSegment} (HTTP ${res.status}).`);
    }

    const data = await res.json();
    totalPages = data.total_pages || 1;

    if (Array.isArray(data.results)) {
      for (const item of data.results) {
        const ratingValue = item.account_rating?.value ?? item.rating;
        const createdAt = item.account_rating?.created_at;
        if (item.id && typeof ratingValue === "number" && createdAt) {
          const title = mediaType === "tv" ? item.name || item.original_name : item.title || item.original_title;
          const originalTitle = mediaType === "tv" ? item.original_name : item.original_title;
          const releaseDate = mediaType === "tv" ? item.first_air_date : item.release_date;
          results.push({
            id: String(item.id),
            mediaType,
            title: title || "Untitled",
            originalTitle,
            releaseDate: releaseDate || "",
            userRating: ratingValue,
            tmdbAverage: typeof item.vote_average === "number" ? item.vote_average : undefined,
            dateRated: createdAt,
          });
        }
      }
    }

    onPage?.(results.length);
    page++;

    if (page <= totalPages) {
      await sleep(120);
    }
  }

  return results;
};

export const fetchAllRatedMoviesFromAccount = async (
  userAccessToken: string,
  accountId: string,
  onProgress?: (fetched: number, label: string) => void
): Promise<RawRatedMovie[]> => {
  const movies = await fetchRatedPagedList(userAccessToken, accountId, "movie", (count) => {
    onProgress?.(count, `Fetched ${count} rated movies...`);
  });

  const tvShows = await fetchRatedPagedList(userAccessToken, accountId, "tv", (count) => {
    onProgress?.(movies.length + count, `Fetched ${movies.length} movies & ${count} TV shows...`);
  });

  return [...movies, ...tvShows];
};

// ---------------- Metadata Enrichment ----------------

export const fetchMediaDetails = async (
  tmdbId: string,
  token: string,
  mediaType: MediaType = "movie",
  attempt = 0
): Promise<EnrichedMovieDetails | null> => {
  if (!SAFE_NUMERIC_ID_RE.test(tmdbId)) {
    return { mediaType, runtime: 0, genres: [], genreIds: {}, director: "Unknown", directors: [], personIds: {}, actors: [] };
  }

  try {
    const endpoint = mediaType === "tv" ? "tv" : "movie";
    const url = `${BASE_V3_URL}/${endpoint}/${tmdbId}?append_to_response=credits,translations&language=en-US`;
    const res = await fetch(url, {
      headers: {
        accept: "application/json",
        Authorization: `Bearer ${token.trim()}`,
      },
    });

    if (res.status === 429 && attempt < 2) {
      await sleep(1000);
      return fetchMediaDetails(tmdbId, token, mediaType, attempt + 1);
    }

    if (!res.ok) {
      if (res.status === 404) return null;
      throw new Error(`TMDB API Error: ${res.status}`);
    }

    const data = await res.json();

    let runtime = 0;
    if (mediaType === "movie") {
      runtime = data.runtime || 0;
    } else {
      const epRuntime =
        (Array.isArray(data.episode_run_time) && data.episode_run_time[0]) ||
        data.last_episode_to_air?.runtime ||
        45;
      const episodes = data.number_of_episodes || 1;
      runtime = epRuntime * episodes;
    }

    const genres: string[] = [];
    const genreIds: Record<string, number> = {};
    if (Array.isArray(data.genres)) {
      for (const g of data.genres) {
        if (typeof g?.name === "string" && g.name.trim()) {
          genres.push(g.name);
          if (typeof g.id === "number") {
            genreIds[g.name] = g.id;
          }
        }
      }
    }

    const personIds: Record<string, number> = {};

    const crewDirectors: { id?: number; name?: string }[] = Array.isArray(data.credits?.crew)
      ? data.credits.crew.filter((p: any) => p.job === "Director" && p.name)
      : [];

    const rawDirectorNodes =
      crewDirectors.length > 0
        ? crewDirectors
        : mediaType === "tv" && Array.isArray(data.created_by)
        ? data.created_by
        : [];

    const localizedDirectors = await Promise.all(
      rawDirectorNodes.slice(0, 4).map((d: any) => resolveLocalizedPersonName(d, token))
    );
    const directors: string[] = [];
    for (const d of localizedDirectors) {
      if (d.name && d.name !== "Unknown") {
        if (!directors.includes(d.name)) directors.push(d.name);
        if (d.id) personIds[d.name] = d.id;
      }
    }
    const director = directors[0] || "Unknown";

    const castSlice = Array.isArray(data.credits?.cast) ? data.credits.cast.slice(0, 5) : [];
    const localizedActors = await Promise.all(
      castSlice.map((a: any) => resolveLocalizedPersonName(a, token))
    );
    const actors: string[] = [];
    for (const a of localizedActors) {
      if (a.name && a.name !== "Unknown") {
        if (!actors.includes(a.name)) actors.push(a.name);
        if (a.id) personIds[a.name] = a.id;
      }
    }

    const localizedTitle = resolveLocalizedTitle(data, mediaType);
    const originalTitle =
      (mediaType === "tv" ? data.original_name : data.original_title) || undefined;
    const releaseDate =
      (mediaType === "tv" ? data.first_air_date : data.release_date) || undefined;

    return {
      mediaType,
      localizedTitle,
      originalTitle,
      originalLanguage: data.original_language || undefined,
      releaseDate,
      posterPath: typeof data.poster_path === "string" && SAFE_TMDB_PATH_RE.test(data.poster_path) ? data.poster_path : undefined,
      backdropPath: typeof data.backdrop_path === "string" && SAFE_TMDB_PATH_RE.test(data.backdrop_path) ? data.backdrop_path : undefined,
      tmdbAverage: typeof data.vote_average === "number" ? data.vote_average : undefined,
      runtime,
      genres,
      genreIds,
      director,
      directors,
      personIds,
      actors,
    };
  } catch (error) {
    console.warn(`Failed to fetch details for ${mediaType} ${tmdbId}`, error);
    return {
      mediaType,
      runtime: 0,
      genres: [],
      genreIds: {},
      director: "Unknown",
      directors: [],
      personIds: {},
      actors: [],
    };
  }
};

export const enrichMoviesWithTmdb = async (
  items: { id: string; title: string; mediaType?: MediaType }[],
  token: string,
  onProgress: (progress: number) => void
): Promise<Record<string, EnrichedMovieDetails>> => {
  const enrichmentMap: Record<string, EnrichedMovieDetails> = {};
  if (items.length === 0) {
    onProgress(100);
    return enrichmentMap;
  }

  const BATCH_SIZE = 5;
  const DELAY_MS = 180;

  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const batch = items.slice(i, i + BATCH_SIZE);

    const promises = batch.map(async (item) => {
      const mediaType: MediaType = item.mediaType || "movie";
      const details = await fetchMediaDetails(item.id, token, mediaType);
      if (details) {
        enrichmentMap[getCacheKey(item.id, mediaType)] = details;
      }
    });

    await Promise.all(promises);
    onProgress(Math.min(((i + BATCH_SIZE) / items.length) * 100, 100));

    if (i + BATCH_SIZE < items.length) {
      await sleep(DELAY_MS);
    }
  }

  return enrichmentMap;
};