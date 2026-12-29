import { withAuth } from "@/lib/auth/guard";
import { hitRateLimit } from "@/lib/auth/rate-limit";
import { sendTestEmail } from "@/lib/connectors/smtp-connector";

const MAX_PER_HOUR = 10;

export default withAuth(async (req, res, session) => {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ success: false, error: "Method not allowed" });
  }

  const retryAfter = hitRateLimit(`email:${session.username}`, MAX_PER_HOUR, 60 * 60 * 1000);
  if (retryAfter > 0) {
    res.setHeader("Retry-After", String(retryAfter));
    return res.status(429).json({
      success: false,
      error: `ส่งอีเมลทดสอบได้ไม่เกิน ${MAX_PER_HOUR} ฉบับต่อชั่วโมง`,
    });
  }

  try {
    const { to, subject, message } = (req.body ?? {}) as {
      to?: unknown;
      subject?: unknown;
      message?: unknown;
    };

    const result = await sendTestEmail({
      to: String(to ?? ""),
      subject: typeof subject === "string" ? subject : undefined,
      message: typeof message === "string" ? message : undefined,
    });

    return res.status(result.ok ? 200 : 400).json({
      success: result.ok,
      data: result,
      error: result.error,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return res.status(500).json({
      success: false,
      error: message,
    });
  }
});
