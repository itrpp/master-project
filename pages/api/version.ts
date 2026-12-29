import { withAuth } from "@/lib/auth/guard";
import { appBuildId, appName, appVersion } from "@/lib/version";

export default withAuth((req, res) => {
  if (req.method !== "GET") {
    res.setHeader("Allow", ["GET"]);
    return res.status(405).json({ success: false, error: "Method not allowed" });
  }

  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");

  return res.status(200).json({
    success: true,
    data: {
      version: appVersion,
      name: appName,
      buildId: appBuildId,
    },
  });
});
