import { PersistedAppState } from '../types';

const STORAGE_KEY = 'cinewrapped_persisted_v1';
const CURRENT_VERSION = 1;

export const loadPersistedState = (): PersistedAppState | null => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedAppState;
    if (
      !parsed ||
      parsed.version !== CURRENT_VERSION ||
      !Array.isArray(parsed.rawRatings) ||
      parsed.rawRatings.length === 0 ||
      !parsed.session?.tmdbToken
    ) {
      return null;
    }
    return parsed;
  } catch (err) {
    console.warn('Failed to load persisted CineWrapped state:', err);
    return null;
  }
};

export const savePersistedState = (state: Omit<PersistedAppState, 'version'>): void => {
  try {
    const payload: PersistedAppState = {
      version: CURRENT_VERSION,
      ...state,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch (err) {
    console.warn('Failed to persist CineWrapped state:', err);
  }
};

export const clearPersistedState = (): void => {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch (err) {
    console.warn('Failed to clear persisted CineWrapped state:', err);
  }
};
