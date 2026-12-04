/**
 * Lightweight Client-Side In-Memory Stale-While-Revalidate (SWR) Cache
 * Engineered by Programmer Ovada Dharma Yudha
 *
 * Keeps master data (RT profiles, announcements/agendas, stats) in memory
 * for 30-60 seconds so navigating back and forth across routes renders instantly
 * with zero redundant roundtrips.
 */

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttlMs: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();

/**
 * Fetch or retrieve data with in-memory caching.
 * @param key Unique cache key
 * @param fetcher Async function resolving fresh data from Supabase
 * @param ttlSeconds Cache TTL in seconds (default: 45 seconds)
 */
export async function fetchWithMemoryCache<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlSeconds = 45
): Promise<T> {
  const now = Date.now();
  const cached = memoryCache.get(key) as CacheEntry<T> | undefined;

  if (cached) {
    const isStale = now - cached.timestamp > cached.ttlMs;

    if (!isStale) {
      // Data is fresh, return immediately
      return cached.data;
    }

    // Data is stale: Return stale data immediately for instant UI render,
    // and trigger background revalidation without blocking caller.
    fetcher()
      .then((fresh) => {
        if (fresh !== undefined && fresh !== null) {
          memoryCache.set(key, {
            data: fresh,
            timestamp: Date.now(),
            ttlMs: ttlSeconds * 1000,
          });
        }
      })
      .catch((err) => {
        console.warn(`[SWR Cache Revalidation Error] key: ${key}`, err);
      });

    return cached.data;
  }

  // Not in cache, must await fetcher
  const freshData = await fetcher();
  if (freshData !== undefined && freshData !== null) {
    memoryCache.set(key, {
      data: freshData,
      timestamp: Date.now(),
      ttlMs: ttlSeconds * 1000,
    });
  }

  return freshData;
}

/**
 * Invalidate a specific key or all keys matching a prefix.
 * e.g., call after user publishes a new agenda or records a transaction.
 */
export function invalidateMemoryCache(keyPrefix?: string): void {
  if (!keyPrefix) {
    memoryCache.clear();
    return;
  }

  for (const k of memoryCache.keys()) {
    if (k.startsWith(keyPrefix)) {
      memoryCache.delete(k);
    }
  }
}
