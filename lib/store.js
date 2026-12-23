import { Redis } from '@upstash/redis';

const ROOM_TTL_SECONDS = 60 * 60 * 3; // 3 hours

let redisClient = null;
const memoryStore = new Map();

function getRedis() {
  if (redisClient) return redisClient;
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (url && token) {
    redisClient = new Redis({ url, token });
    return redisClient;
  }
  return null;
}

export function getStoreMode() {
  return getRedis() ? 'redis' : 'memory';
}

export async function getRoomData(code) {
  const key = `filmmatch:room:${code.toUpperCase()}`;
  const redis = getRedis();
  if (redis) {
    return (await redis.get(key)) || null;
  }
  const entry = memoryStore.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryStore.delete(key);
    return null;
  }
  return entry.value;
}

export async function setRoomData(code, room) {
  const key = `filmmatch:room:${code.toUpperCase()}`;
  const redis = getRedis();
  if (redis) {
    await redis.set(key, room, { ex: ROOM_TTL_SECONDS });
    return;
  }
  memoryStore.set(key, {
    value: room,
    expiresAt: Date.now() + ROOM_TTL_SECONDS * 1000,
  });
}
