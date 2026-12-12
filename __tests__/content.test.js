import NetInfo from '@react-native-community/netinfo';
import {
  loadContent,
  preFetcher,
  clearContentCache,
  getCacheThresholds,
  updateApiUrl,
} from '../src/utils/dataUtils';
import { CACHED_DATA_KEYS } from '../src/utils/constants';

const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async key => mockStore.get(key) ?? null,
  setItem: async (key, value) => mockStore.set(key, value),
  getAllKeys: async () => [...mockStore.keys()],
  removeMany: async keys => keys.forEach(key => mockStore.delete(key)),
}));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn() }));
const originalFetch = global.fetch;
const body = { content: [{ type: 'paragraph', text: ['verse'] }] };
const ok = data => ({ ok: true, json: async () => data });
const reader = (path = '/a', onCached) =>
  loadContent('same title', path, 'Reader', onCached);
beforeEach(() => {
  mockStore.clear();
  global.fetch = jest.fn().mockResolvedValue(ok(body));
  NetInfo.fetch.mockReset().mockResolvedValue({ isConnected: true });
});
afterEach(() => {
  global.fetch = originalFetch;
});

test('shares concurrent requests and isolates identically titled URLs', async () => {
  await Promise.all([reader(), reader()]);
  await reader();
  expect(fetch).toHaveBeenCalledTimes(1);
  await reader('/b');
  expect(fetch).toHaveBeenCalledTimes(2);
});
test('preserves offline legacy titles and settings duration', async () => {
  mockStore.set('same title', JSON.stringify(body));
  mockStore.set(
    CACHED_DATA_KEYS.CACHE_THRESHOLDS,
    JSON.stringify({ SETTING: 0 }),
  );
  expect((await getCacheThresholds()).SETTINGS).toBe(0);
  NetInfo.fetch.mockResolvedValue({ isConnected: false });
  expect(await reader()).toMatchObject({ data: body, offline: true });
  expect(fetch).not.toHaveBeenCalled();
});
test('uses custom API and environment for home and settings', async () => {
  await updateApiUrl('https://example.org/api/');
  mockStore.set('ENV', 'dev');
  fetch
    .mockResolvedValueOnce(ok({ data: [] }))
    .mockResolvedValueOnce(ok({ contributions: [] }));
  await loadContent('home', 'home-screen-data', 'Home');
  await loadContent('settings', 'setting-screen-data', 'Settings');
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    'https://example.org/api/home-screen-data?env=dev',
    'https://example.org/api/setting-screen-data?env=dev',
  ]);
});
test('clearing downloads preserves preferences, unrelated data and optional settings', async () => {
  await reader();
  mockStore.set('Old', '{}');
  mockStore.set('Old_lastFetchTime', '123');
  const keep = [
    'themeMode',
    'viewType',
    'fontSize',
    'showDarkSwitch',
    'showSlider',
    'unrelated',
    CACHED_DATA_KEYS.MEANING_LANGUAGE,
    CACHED_DATA_KEYS.SETTINGS,
    CACHED_DATA_KEYS.SETTINGS + '_lastFetchTime',
  ];
  keep.forEach(k => mockStore.set(k, 'x'));
  await clearContentCache(false);
  expect([...mockStore.keys()]).toEqual(keep);
  await clearContentCache(true);
  expect([...mockStore.keys()]).toEqual(keep.slice(0, -2));
});
test.each([
  { ok: false, status: 404 },
  ok({ error: 'missing' }),
  ok({ content: [{ text: 'invalid' }] }),
])(
  'failed refresh cannot replace working cached content %#',
  async response => {
    await reader();
    const before = [...mockStore.entries()];
    mockStore.set('CACHE_THRESHOLDS', '{"READER":0}');
    fetch.mockResolvedValue(response);
    expect(await reader()).toMatchObject({ data: body, stale: true });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect([...mockStore.entries()][0]).toEqual(before[0]);
  },
);
test('returns cached content during refresh and delivers fresh result', async () => {
  mockStore.set('same title', JSON.stringify({ content: [] }));
  const show = jest.fn();
  expect((await reader('/a', show)).data).toEqual(body);
  expect(show).toHaveBeenCalledWith({ content: [] });
});
test('retries a temporary server error once', async () => {
  fetch.mockResolvedValueOnce({ ok: false, status: 503 });
  expect((await reader()).data).toEqual(body);
  expect(fetch).toHaveBeenCalledTimes(2);
});
test('background work shares configuration and never exceeds four requests', async () => {
  let active = 0,
    peak = 0;
  fetch.mockImplementation(async () => {
    peak = Math.max(++active, peak);
    await new Promise(resolve => setTimeout(resolve, 10));
    active--;
    return ok(body);
  });
  await preFetcher(
    Array.from({ length: 10 }, (_, i) => ({
      title: String(i),
      dataUrl: '/item/' + i,
    })),
    'Reader',
  );
  expect(mockStore.size).toBe(10);
  expect(peak).toBe(4);
  expect(NetInfo.fetch).toHaveBeenCalledTimes(1);
});

test('settings refresh when their saved TTL expires', async () => {
  mockStore.set('CACHE_THRESHOLDS', JSON.stringify({ SETTING: 1000 }));
  const load = () => loadContent('settings', 'setting-screen-data', 'Settings');
  fetch.mockResolvedValue(ok({ contributions: [] }));
  const now = jest.spyOn(Date, 'now').mockReturnValue(10000);
  try {
    await load();
    now.mockReturnValue(10999);
    await load();
    expect(fetch).toHaveBeenCalledTimes(1);
    now.mockReturnValue(11000);
    await load();
    expect(fetch).toHaveBeenCalledTimes(2);
  } finally {
    now.mockRestore();
  }
});

test('an in-flight request cannot repopulate a cleared cache', async () => {
  let finish;
  const started = new Promise(resolve => {
    fetch.mockImplementationOnce(
      () =>
        new Promise(done => {
          finish = done;
          resolve();
        }),
    );
  });
  const pending = reader();
  await started;
  await clearContentCache(true);
  finish(ok(body));
  expect((await pending).data).toBeNull();
  expect(mockStore.size).toBe(0);
});

test('a disabled cache does not cause speculative downloads', async () => {
  mockStore.set('CACHE_THRESHOLDS', JSON.stringify({ READER: 0 }));
  await preFetcher([{ title: 'A', dataUrl: '/a' }], 'Reader');
  expect(fetch).not.toHaveBeenCalled();
});

test('a hung request times out, retries once, then returns saved content', async () => {
  jest.useFakeTimers();
  try {
    mockStore.set('same title', JSON.stringify(body));
    fetch.mockImplementation(
      (url, { signal }) =>
        new Promise((resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('timeout')));
        }),
    );
    const result = reader();
    await jest.advanceTimersByTimeAsync(21000);
    expect(await result).toMatchObject({ data: body, stale: true });
    expect(fetch).toHaveBeenCalledTimes(2);
  } finally {
    jest.useRealTimers();
  }
});
