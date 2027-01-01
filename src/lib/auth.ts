import crypto from "node:crypto";
import type { RequestHandler } from "express";

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest();

/** Protects the "add challenge" endpoint. The key lives only in your host's env vars, never in the app. */
export const requireAdmin: RequestHandler = (req, res, next) => {
  const expected = process.env.ADMIN_API_KEY;
  console.log("ADMIN_API_KEY:", expected );
  if (!expected) {
    req.log.error("ADMIN_API_KEY is not configured");
    res.status(500).json({ error: "Server misconfigured", requestId: req.id });
    return;
  }

  const provided = req.get("x-api-key") ?? "";
    console.log("api ADMIN_API_KEY:", provided );

  // Hash both sides so the comparison is constant-time even when the lengths differ.
  if (!crypto.timingSafeEqual(sha256(provided), sha256(expected))) {
    res.status(401).json({ error: "Unauthorized", requestId: req.id });
    return;
  }
  next();
};
