/**
 * Session แบบ signed cookie (HMAC-SHA256) — ใช้ Web Crypto เพื่อให้รันได้ทั้งใน middleware และ API route
 * ถ้าตั้งค่าไม่ครบ (SESSION_SECRET / AUTH_ALLOWED_USERS) จะปฏิเสธทุกคน ไม่เปิดให้ผ่าน
 */
export const SESSION_COOKIE = "mp_session";
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

export interface Session {
  username: string;
  expiresAt: number;
}

const encoder = new TextEncoder();

function getSecret(): string | null {
  const secret = (process.env.SESSION_SECRET || "").trim();
  if (secret.length < 32 || secret.startsWith("replace-with")) return null;
  return secret;
}

function getAllowedUsers(): string[] {
  return (process.env.AUTH_ALLOWED_USERS || "")
    .split(",")
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);
}

export function isAuthConfigured(): boolean {
  return getSecret() !== null && getAllowedUsers().length > 0;
}

export function isAllowedUser(username: string): boolean {
  return getAllowedUsers().includes(username.toLowerCase());
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string) {
  const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function importKey(secret: string) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function createSessionToken(username: string): Promise<string> {
  const secret = getSecret();
  if (!secret) throw new Error("SESSION_SECRET ไม่ถูกต้อง (ต้องยาวอย่างน้อย 32 ตัวอักษร)");

  const session: Session = {
    username,
    expiresAt: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const payload = toBase64Url(encoder.encode(JSON.stringify(session)));
  const signature = await crypto.subtle.sign("HMAC", await importKey(secret), encoder.encode(payload));
  return `${payload}.${toBase64Url(new Uint8Array(signature))}`;
}

export async function verifySessionToken(token: string | undefined): Promise<Session | null> {
  const secret = getSecret();
  if (!secret || !token) return null;

  const [payload, signature, ...rest] = token.split(".");
  if (!payload || !signature || rest.length > 0) return null;

  try {
    const valid = await crypto.subtle.verify(
      "HMAC",
      await importKey(secret),
      fromBase64Url(signature),
      encoder.encode(payload),
    );
    if (!valid) return null;

    const session = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as Session;
    if (typeof session.username !== "string" || typeof session.expiresAt !== "number") return null;
    if (session.expiresAt <= Date.now() / 1000) return null;
    // ตรวจรายชื่อทุก request — ถอดชื่อออกแล้ว session เดิมใช้ต่อไม่ได้
    return isAllowedUser(session.username) ? session : null;
  } catch {
    return null;
  }
}

function serializeCookie(value: string, maxAge: number): string {
  const secure = (process.env.USE_HTTPS || "").trim().toLowerCase() === "true" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

export const sessionCookie = (token: string) => serializeCookie(token, SESSION_TTL_SECONDS);
export const clearedSessionCookie = () => serializeCookie("", 0);
