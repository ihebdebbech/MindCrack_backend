import { app } from "./app.js";
import { connectDB, disconnectDB } from "./lib/db.js";
import { WeeklyChallenge } from "./models/WeeklyChallenge.js";

async function main() {
  await connectDB();
  await WeeklyChallenge.init(); // make sure the unique weekId index exists before serving (409 logic relies on it)

  const port = Number(process.env.PORT ?? 4000);
  const server = app.listen(port, () => {
    console.log(`API listening on http://localhost:${port}`);
  });

  // Railway/Render send SIGTERM on every deploy: finish in-flight requests, then close Mongo.
  const shutdown = (signal: string) => {
    console.log(`${signal} received, shutting down`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((err) => {
  console.error("Failed to start", err);
  process.exit(1);
});
