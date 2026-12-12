import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { API_URL, CACHED_DATA_KEYS } from './constants';
// Default constants for data thresholds
export const DEFAULT_DATA_THRESHOLDS = {
  HOME: 1 * 60 * 60 * 1000, // 1 hour in milliseconds
  LIST: 2 * 60 * 60 * 1000, // 2 hours in milliseconds
  READER: 1 * 60 * 60 * 1000, // 1 hour in milliseconds
  SETTINGS: 15 * 24 * 60 * 60 * 1000, // 15 days in milliseconds
};

/**
 * Initialize cache thresholds in AsyncStorage if not present
 */
export const initCacheThresholds = async () => {
  try {
    const existing = await getJSON(CACHED_DATA_KEYS.CACHE_THRESHOLDS);
    if (!existing) {
      await storeJSON(
        CACHED_DATA_KEYS.CACHE_THRESHOLDS,
        DEFAULT_DATA_THRESHOLDS,
      );
    }
  } catch (error) {
    console.error('Error initializing cache thresholds:', error);
  }
};

/**
 * Get dynamic cache thresholds from AsyncStorage
 */
export const getCacheThresholds = async () => {
  try {
    const custom = await getJSON(CACHED_DATA_KEYS.CACHE_THRESHOLDS);
    const { SETTING, ...saved } = custom || {};
    return {
      ...DEFAULT_DATA_THRESHOLDS,
      ...(SETTING != null && { SETTINGS: SETTING }),
      ...saved,
    };
  } catch (error) {
    console.error('Error fetching cache thresholds:', error);
    return DEFAULT_DATA_THRESHOLDS;
  }
};

/**
 * Save custom cache thresholds to AsyncStorage
 */
export const saveCacheThresholds = async thresholds => {
  try {
    await storeJSON(CACHED_DATA_KEYS.CACHE_THRESHOLDS, thresholds);
  } catch (error) {
    console.error('Error saving cache thresholds:', error);
  }
};

/**
 * Store a key-value pair in AsyncStorage.
 * @param {string} key - The key to store.
 * @param {string} value - The value to store.
 */
export const storeItem = async (key, value) => {
  try {
    await AsyncStorage.setItem(key, value);
  } catch (error) {
    console.log(error);
  }
};

/**
 * Retrieve the value associated with the given key from AsyncStorage.
 * @param {string} key - The key to retrieve.
 * @returns {string|null} - The retrieved value or null on error.
 */
export const getItem = async key => {
  try {
    const value = await AsyncStorage.getItem(key);
    return value;
  } catch (error) {
    console.log(error);
    return null;
  }
};

/**
 * Store a key-value pair as JSON in AsyncStorage.
 * @param {string} key - The key to store.
 * @param {object} value - The value to store as JSON.
 */
export const storeJSON = async (key, value) => {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.log(error);
  }
};

/**
 * Retrieve the JSON value associated with the given key from AsyncStorage.
 * @param {string} key - The key to retrieve.
 * @returns {object|null} - The retrieved JSON value or null on error.
 */
export const getJSON = async key => {
  try {
    const value = await AsyncStorage.getItem(key);
    return JSON.parse(value);
  } catch (error) {
    console.log(error);
    return null;
  }
};

export const getApiUrl = async () =>
  (await getItem(CACHED_DATA_KEYS.API_URL)) || API_URL;

export const updateApiUrl = url =>
  AsyncStorage.setItem(
    CACHED_DATA_KEYS.API_URL,
    url.trim().replace(/\/+$/, ''),
  );

const prefix = 'content:v2:';
const pending = new Map();
let generation = 0;

async function configuration() {
  const version = generation;
  const [thresholds, base, env, network] = await Promise.all([
    getCacheThresholds(),
    getApiUrl(),
    getItem(CACHED_DATA_KEYS.ENV),
    NetInfo.fetch().catch(() => null),
  ]);
  return {
    version,
    thresholds,
    base,
    env: env || 'prod',
    offline:
      network?.isConnected === false || network?.isInternetReachable === false,
  };
}

function endpoint(path, { base, env }) {
  // Older category responses can contain absolute URLs for the default API.
  if (path.startsWith(API_URL + '/')) path = path.slice(API_URL.length);
  const url = /^https?:\/\//i.test(path)
    ? path
    : base + '/' + path.replace(/^\/+/, '');
  return (
    url + (url.includes('?') ? '&' : '?') + 'env=' + encodeURIComponent(env)
  );
}

const validLines = lines =>
  Array.isArray(lines) &&
  lines.every(line => line == null || typeof line === 'string');
const validTranslations = translations =>
  Object.values(translations || {}).every(
    value => value?.text == null || validLines(value.text),
  );

function valid(data, type) {
  if (!data || data.error || data.success === false) return false;
  if (type === 'SETTINGS')
    return (
      Array.isArray(data.contributions) &&
      data.contributions.every(
        person =>
          typeof person?.name === 'string' && typeof person.role === 'string',
      )
    );
  if (type === 'READER') {
    const languages = data.supportedLanguages;
    return (
      Array.isArray(data.content) &&
      [languages?.text, languages?.transliterations].every(
        v =>
          v == null ||
          (Array.isArray(v) && v.every(lang => typeof lang === 'string')),
      ) &&
      data.content.every(block => {
        if (!block || typeof block !== 'object') return false;
        if (block.type === 'subheading') return typeof block.title === 'string';
        const lines = block.text ?? block.lines;
        return (
          validLines(lines) &&
          validTranslations(block.meanings) &&
          validTranslations(block.transliterations) &&
          (block.audio?.url == null || typeof block.audio.url === 'string')
        );
      })
    );
  }
  return (
    Array.isArray(data.data) &&
    data.data.every(
      entry =>
        typeof entry?.title === 'string' &&
        typeof entry.dataUrl === 'string' &&
        entry.dataUrl.length > 0 &&
        (entry.displayTitle == null || typeof entry.displayTitle === 'string'),
    )
  );
}

async function download(url, type, version) {
  for (let attempt = 0; attempt < 2 && version === generation; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (response.ok) {
        const data = await response.json();
        return valid(data, type) ? data : null;
      }
      if (response.status < 500 && response.status !== 408) return null;
    } catch (error) {
      if (error instanceof SyntaxError) return null;
    } finally {
      clearTimeout(timer);
    }
    if (!attempt) await new Promise(resolve => setTimeout(resolve, 350));
  }
  return null;
}

function refresh(key, url, type, version) {
  if (pending.has(key)) return pending.get(key);
  const request = download(url, type, version)
    .then(async data => {
      if (!data || version !== generation) return null;
      // Commit the body and its freshness timestamp together.
      await storeJSON(key, { data, time: Date.now() });
      return data;
    })
    .finally(() => {
      if (pending.get(key) === request) pending.delete(key);
    });
  pending.set(key, request);
  return request;
}

// The callback displays stale content immediately while refresh is in progress.
export async function loadContent(title, path, screen, onCached, config) {
  const settings = config || (await configuration());
  if (settings.version !== generation || !path) return { data: null };
  const type = screen.toUpperCase();
  const url = endpoint(path, settings);
  const key = prefix + type + ':' + url;
  const ttl = settings.thresholds[type];
  let entry = await getJSON(key);
  if (!entry && title && settings.base === API_URL && settings.env === 'prod') {
    // Legacy title keys lack a URL. Keep them available until a URL-keyed
    // response succeeds, but always revalidate them when online.
    const legacy = await getJSON(title);
    if (valid(legacy, type)) entry = { data: legacy, time: 0 };
  }
  const cached = valid(entry?.data, type) ? entry.data : null;
  if (settings.version !== generation) return { data: null };
  if (
    settings.offline ||
    (cached && ttl > 0 && Date.now() - entry.time < ttl)
  ) {
    return { data: cached, offline: settings.offline };
  }
  if (cached && ttl !== 0) onCached?.(cached);
  const fresh = await refresh(key, url, type, settings.version);
  if (settings.version !== generation) return { data: null };
  return { data: fresh || cached, stale: !fresh };
}

// A shared pool bounds background work across screens. User-initiated loads
// bypass the queue and join any download already in progress.
// Each worker chains batches so overlapping screen loads share the same limit.
const workers = Array.from({ length: 4 }, () => Promise.resolve());

export async function preFetcher(items, screen) {
  if (!items?.length) return;
  const settings = await configuration();
  if (
    settings.offline ||
    settings.version !== generation ||
    !settings.thresholds[screen.toUpperCase()]
  )
    return;

  const remaining = items.values();
  async function run() {
    for (const item of remaining) {
      if (settings.version !== generation) return;
      if (!item.dataUrl) continue;
      try {
        await loadContent(item.title, item.dataUrl, screen, null, settings);
      } catch (error) {
        console.warn('Prefetch failed', error);
      }
    }
  }
  for (let i = 0; i < workers.length; i++)
    workers[i] = workers[i].then(run, run);
  await Promise.all(workers);
}

export async function clearContentCache(includeSettings) {
  generation++;

  pending.clear();
  const keys = await AsyncStorage.getAllKeys();
  const remove = new Set();
  const suffix = '_lastFetchTime';
  for (const key of keys) {
    if (key.startsWith(prefix)) {
      if (includeSettings || !key.startsWith(prefix + 'SETTINGS:'))
        remove.add(key);
    } else if (key.endsWith(suffix)) {
      const title = key.slice(0, -suffix.length);
      if (!includeSettings && title === CACHED_DATA_KEYS.SETTINGS) continue;
      remove.add(key);
      remove.add(title);
    }
  }
  if (remove.size) await AsyncStorage.removeMany([...remove]);
  return remove.size;
}
