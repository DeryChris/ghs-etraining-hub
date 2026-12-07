/**
 * Load `.env.local` and `.env` for the ops scripts, the way Next.js does.
 *
 * `dotenv/config` alone reads `.env`, which is not where the values are: the app
 * reads `.env.local`, so every script reported "DIRECT_URL is not set" on a
 * machine that had it set. `.env.local` wins over `.env`, and a variable exported
 * in the shell wins over both — dotenv never overwrites `process.env`, which
 * keeps `DIRECT_URL=… npm run db:apply` working.
 */
import { existsSync } from "node:fs";
import { config } from "dotenv";

for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) config({ path: file });
}
