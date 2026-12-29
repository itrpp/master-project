import type { NextApiRequest, NextApiResponse } from "next";
import { isSameOrigin } from "@/lib/auth/guard";
import { normalizeUsername, verifyAdPassword } from "@/lib/auth/ldap-login";
import { clearRateLimit, hitRateLimit } from "@/lib/auth/rate-limit";
import {
  createSessionToken,
  isAllowedUser,
  isAuthConfigured,
  sessionCookie,
} from "@/lib/auth/session";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_USER = 5;
const MAX_PER_IP = 20;
// ข้อความเดียวทุกกรณี เพื่อไม่บอกใบ้ว่าชื่อผู้ใช้ใดมีสิทธิ์
const LOGIN_FAILED = "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง หรือไม่มีสิทธิ์เข้าใช้งาน";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ success: false, error: "Method not allowed" });
  }
  if (!isSameOrigin(req)) {
    return res.status(403).json({ success: false, error: "Cross-origin request ถูกปฏิเสธ" });
  }
  if (!isAuthConfigured()) {
    console.error("[auth] ต้องตั้ง SESSION_SECRET (32 ตัวอักษรขึ้นไป) และ AUTH_ALLOWED_USERS");
    return res.status(503).json({ success: false, error: "ระบบยังไม่ได้ตั้งค่าการเข้าสู่ระบบ" });
  }

  const body = (req.body ?? {}) as { username?: unknown; password?: unknown };
  const username = typeof body.username === "string" ? normalizeUsername(body.username) : null;
  const password = typeof body.password === "string" ? body.password : "";

  // ใช้ IP จาก socket เท่านั้น เพราะ X-Forwarded-For ปลอมได้
  const ip = req.socket.remoteAddress ?? "unknown";
  const userKey = `login:${ip}:${username ?? "-"}`;
  const retryAfter = Math.max(
    hitRateLimit(`login:${ip}`, MAX_PER_IP, WINDOW_MS),
    hitRateLimit(userKey, MAX_PER_USER, WINDOW_MS),
  );
  if (retryAfter > 0) {
    res.setHeader("Retry-After", String(retryAfter));
    return res.status(429).json({
      success: false,
      error: `ลองเข้าสู่ระบบบ่อยเกินไป กรุณารอ ${Math.ceil(retryAfter / 60)} นาที`,
    });
  }

  try {
    const ok =
      username !== null && isAllowedUser(username) && (await verifyAdPassword(username, password));
    if (!username || !ok) {
      console.warn(`[auth] login failed user=${username ?? "(invalid)"} ip=${ip}`);
      return res.status(401).json({ success: false, error: LOGIN_FAILED });
    }

    clearRateLimit(userKey);
    res.setHeader("Set-Cookie", sessionCookie(await createSessionToken(username)));
    console.info(`[auth] login ok user=${username} ip=${ip}`);
    return res.status(200).json({ success: true });
  } catch (err) {
    console.error("[auth] LDAP error:", err instanceof Error ? err.message : err);
    return res.status(503).json({ success: false, error: "ติดต่อ Active Directory ไม่ได้ กรุณาลองใหม่" });
  }
}
