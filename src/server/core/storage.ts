export type RedisSetOptions = {
  nx?: boolean;
  xx?: boolean;
  expiration?: Date;
};

export type RedisZMember = {
  member: string;
  score: number;
};

export type RedisZRangeOptions = {
  reverse?: boolean;
  by: 'score' | 'lex' | 'rank';
  limit?: {
    offset: number;
    count: number;
  };
};

/**
 * Minimal subset of Devvit's Redis client used by PARALLAX server services.
 * Enables deterministic testing with an in-memory implementation.
 */
export type RedisStore = {
  get(key: string): Promise<string | undefined>;
  set(
    key: string,
    value: string,
    options?: RedisSetOptions
  ): Promise<string | undefined>;
  incrBy(key: string, value: number): Promise<number>;
  hGet(key: string, field: string): Promise<string | undefined>;
  hSet(key: string, fieldValues: Record<string, string>): Promise<number>;
  hSetNX(key: string, field: string, value: string): Promise<number>;
  hGetAll(key: string): Promise<Record<string, string>>;
  zAdd(key: string, ...members: RedisZMember[]): Promise<number>;
  zRange(
    key: string,
    start: number | string,
    stop: number | string,
    options?: RedisZRangeOptions
  ): Promise<{ member: string; score: number }[]>;
  zCard(key: string): Promise<number>;
  zRank(key: string, member: string): Promise<number | undefined>;
};

/**
 * In-memory RedisStore implementation matching Devvit Redis semantics for tests.
 */
export const createMemoryRedisStore = (): RedisStore => {
  const strings = new Map<string, string>();
  const hashes = new Map<string, Map<string, string>>();
  const zsets = new Map<string, Map<string, number>>();

  const getOrCreateHash = (key: string): Map<string, string> => {
    let map = hashes.get(key);
    if (!map) {
      map = new Map<string, string>();
      hashes.set(key, map);
    }
    return map;
  };

  const getOrCreateZSet = (key: string): Map<string, number> => {
    let map = zsets.get(key);
    if (!map) {
      map = new Map<string, number>();
      zsets.set(key, map);
    }
    return map;
  };

  const sortedEntries = (key: string): { member: string; score: number }[] => {
    const map = zsets.get(key);
    if (!map) {
      return [];
    }
    return Array.from(map.entries())
      .map(([member, score]) => ({ member, score }))
      .sort((a, b) =>
        a.score !== b.score ? a.score - b.score : a.member.localeCompare(b.member)
      );
  };

  return {
    async get(key) {
      return strings.get(key);
    },
    async set(key, value, options) {
      const exists = strings.has(key);
      if (options?.nx && exists) {
        return undefined;
      }
      if (options?.xx && !exists) {
        return undefined;
      }
      strings.set(key, value);
      return 'OK';
    },
    async incrBy(key, value) {
      const current = Number(strings.get(key) ?? '0');
      const next = (Number.isFinite(current) ? current : 0) + value;
      strings.set(key, String(next));
      return next;
    },
    async hGet(key, field) {
      return hashes.get(key)?.get(field);
    },
    async hSet(key, fieldValues) {
      const map = getOrCreateHash(key);
      let added = 0;
      for (const [field, val] of Object.entries(fieldValues)) {
        if (!map.has(field)) {
          added += 1;
        }
        map.set(field, val);
      }
      return added;
    },
    async hSetNX(key, field, value) {
      const map = getOrCreateHash(key);
      if (map.has(field)) {
        return 0;
      }
      map.set(field, value);
      return 1;
    },
    async hGetAll(key) {
      const map = hashes.get(key);
      if (!map) {
        return {};
      }
      return Object.fromEntries(map.entries());
    },
    async zAdd(key, ...members) {
      const map = getOrCreateZSet(key);
      let added = 0;
      for (const m of members) {
        if (!map.has(m.member)) {
          added += 1;
        }
        map.set(m.member, m.score);
      }
      return added;
    },
    async zRange(key, start, stop, options) {
      const sorted = sortedEntries(key);
      const ordered = options?.reverse ? [...sorted].reverse() : sorted;
      const startIdx = typeof start === 'number' ? start : 0;
      const rawStop = typeof stop === 'number' ? stop : ordered.length - 1;
      const stopIdx = rawStop < 0 ? ordered.length + rawStop : rawStop;
      return ordered.slice(Math.max(0, startIdx), stopIdx + 1);
    },
    async zCard(key) {
      return zsets.get(key)?.size ?? 0;
    },
    async zRank(key, member) {
      const sorted = sortedEntries(key);
      const idx = sorted.findIndex((entry) => entry.member === member);
      return idx === -1 ? undefined : idx;
    },
  };
};
