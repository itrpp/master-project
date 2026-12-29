import Head from "next/head";
import { useState } from "react";
import { Button } from "@heroui/button";
import { Input } from "@heroui/input";

import { siteConfig } from "@/config/site";

/** กลับไปหน้าเดิมหลัง login เฉพาะ path ในเว็บนี้ (กัน open redirect) */
function getNextPath(): string {
  const next = new URLSearchParams(window.location.search).get("next") ?? "/";
  try {
    const url = new URL(next, window.location.origin);
    return url.origin === window.location.origin ? url.pathname : "/";
  } catch {
    return "/";
  }
}

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (res.ok) {
        window.location.assign(getNextPath());
        return;
      }
      const json = (await res.json()) as { error?: string };
      setError(json.error ?? "เข้าสู่ระบบไม่สำเร็จ");
    } catch {
      setError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่");
    }
    setPassword("");
    setLoading(false);
  };

  return (
    <>
      <Head>
        <title>{`เข้าสู่ระบบ — ${siteConfig.name}`}</title>
      </Head>

      <main className="flex min-h-screen items-center justify-center bg-[#f5f5f7] px-4 text-[#1d1d1f] antialiased">
        <form
          className="w-full max-w-sm space-y-4 rounded-2xl border border-[#d2d2d7] bg-white p-6"
          method="post"
          onSubmit={handleSubmit}
        >
          <div>
            <h1 className="text-xl font-bold tracking-tight">เข้าสู่ระบบ</h1>
            <p className="mt-1 text-sm text-[#515154]">ใช้บัญชี Active Directory ขององค์กร</p>
          </div>

          <Input
            isRequired
            autoComplete="username"
            label="ชื่อผู้ใช้"
            name="username"
            value={username}
            variant="bordered"
            onValueChange={setUsername}
          />
          <Input
            isRequired
            autoComplete="current-password"
            label="รหัสผ่าน"
            name="password"
            type="password"
            value={password}
            variant="bordered"
            onValueChange={setPassword}
          />

          {error ? (
            <p className="text-sm text-rose-700" role="alert">
              {error}
            </p>
          ) : null}

          <Button
            fullWidth
            className="rounded-full bg-[#0071e3] font-semibold text-white"
            isLoading={loading}
            type="submit"
          >
            เข้าสู่ระบบ
          </Button>
        </form>
      </main>
    </>
  );
}
