import crypto from "node:crypto";
import express, { type Request, type Response, type NextFunction } from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { weeklyChallengesRouter } from "./routes/weeklyChallenges.js";
import mongoose from "mongoose"; // top of app.ts

export const app = express();

// Trust reverse proxy headers (Railway, Render, Nginx, Cloudflare)
app.set("trust proxy", 1);

// 1. Security HTTP headers
app.use(helmet());

// 2. Structured request logging + correlation ID
app.use(
  pinoHttp({
    genReqId(req, res) {
      const existing = req.headers["x-request-id"];
      const id =
        typeof existing === "string" && existing.length > 0
          ? existing
          : crypto.randomUUID();
      res.setHeader("X-Request-Id", id);
      return id;
    },
    // Avoid logging sensitive auth headers/tokens (x-api-key is the admin key for POST)
    redact: ["req.headers.authorization", "req.headers.cookie", 'req.headers["x-api-key"]'],
  }),
);

app.use(express.json());

app.get("/health", (req: Request, res: Response) => {
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? 200 : 503).json({ ok: dbUp, db: dbUp ? "up" : "down", requestId: req.id });
});

// Weekly challenge endpoints: /api/weekly-challenge and /api/weekly-challenges
app.use("/api", weeklyChallengesRouter);

app.use((req: Request, res: Response) => {
  res.status(404).json({ error: "Not found", requestId: req.id });
});

app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
  // Malformed JSON bodies and similar client mistakes are 4xx, not server errors.
  const status = (err as { status?: number }).status;
  if (typeof status === "number" && status >= 400 && status < 500) {
    res.status(status).json({ error: "Invalid request", requestId: req.id });
    return;
  }
  req.log.error({ err }, "unhandled error");
  res.status(500).json({ error: "Internal server error", requestId: req.id });
});
