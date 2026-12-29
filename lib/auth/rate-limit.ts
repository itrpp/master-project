/**
 * จำกัดจำนวนครั้งแบบเก็บใน memory — พอสำหรับ PM2 instance เดียว (ค่าใน ecosystem.config.cjs)
 * ถ้าเพิ่มเป็นหลาย instance ให้ย้ายไปเก็บใน Redis
 */
interface Bucket {
  count: number;
  resetAt: number;
}

const g = globalThis as typeof globalThis & { __masterRateLimit?: Map<string, Bucket> };
const buckets = (g.__masterRateLimit ??= new Map<string, Bucket>());

/** นับ 1 ครั้ง คืน 0 ถ้ายังไม่เกิน หรือจำนวนวินาทีที่ต้องรอถ้าเกินแล้ว */
export function hitRateLimit(key: string, limit: number, windowMs: number): number {
  const now = Date.now();
  buckets.forEach((bucket, bucketKey) => {
    if (bucket.resetAt <= now) buckets.delete(bucketKey);
  });

  const bucket = buckets.get(key) ?? { count: 0, resetAt: now + windowMs };
  bucket.count += 1;
  buckets.set(key, bucket);
  return bucket.count > limit ? Math.ceil((bucket.resetAt - now) / 1000) : 0;
}

export function clearRateLimit(key: string): void {
  buckets.delete(key);
}
