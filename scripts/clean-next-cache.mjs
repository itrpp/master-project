/**
 * ล้าง cache ของ Next.js ก่อน build/dev
 * บน Windows การ build ซ้ำแบบ standalone มักพังด้วย ENOTEMPTY ที่ .next/standalone
 */
import { existsSync, rmSync } from "node:fs";
import { resolve } from "node:path";

function removePath(rel) {
  const abs = resolve(process.cwd(), rel);

  if (!existsSync(abs)) {
    console.log(`[clean-next-cache] skip (ไม่มี): ${rel}`);

    return;
  }

  try {
    // maxRetries ช่วยบน Windows เมื่อไฟล์ถูกล็อกชั่วคราว (ENOTEMPTY / EPERM)
    rmSync(abs, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 });
    console.log(`[clean-next-cache] removed ${rel}`);
  } catch (err) {
    console.warn(
      `[clean-next-cache] ลบ ${rel} ไม่สำเร็จ:`,
      err instanceof Error ? err.message : err,
    );
    process.exitCode = 1;
  }
}

const roots = process.argv.includes("--standalone-only")
  ? [".next/standalone", ".next/cache"]
  : [".next", "node_modules/.cache"];

for (const rel of roots) {
  removePath(rel);
}
