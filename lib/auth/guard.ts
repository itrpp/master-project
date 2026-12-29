import type { NextApiRequest, NextApiResponse } from "next";
import { SESSION_COOKIE, verifySessionToken, type Session } from "./session";

type AuthedHandler = (
  req: NextApiRequest,
  res: NextApiResponse,
  session: Session,
) => unknown | Promise<unknown>;

/** กัน CSRF: request ที่เปลี่ยนข้อมูลต้องมาจากหน้าเว็บของเราเอง */
export function isSameOrigin(req: NextApiRequest): boolean {
  const { origin, host } = req.headers;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    return originHost === host || originHost === req.headers["x-forwarded-host"];
  } catch {
    return false;
  }
}

/**
 * ครอบ API route ที่ต้อง login — ตรวจซ้ำจาก middleware อีกชั้น
 * เพื่อไม่ให้ API เปิดโล่งหาก middleware ถูกข้ามหรือแก้ matcher ผิด
 */
export function withAuth(handler: AuthedHandler) {
  return async (req: NextApiRequest, res: NextApiResponse) => {
    res.setHeader("Cache-Control", "no-store");

    const session = await verifySessionToken(req.cookies[SESSION_COOKIE]);
    if (!session) {
      return res.status(401).json({ success: false, error: "กรุณาเข้าสู่ระบบ" });
    }
    if (req.method !== "GET" && !isSameOrigin(req)) {
      return res.status(403).json({ success: false, error: "Cross-origin request ถูกปฏิเสธ" });
    }
    return handler(req, res, session);
  };
}
