/**
 * Seeds the conversation content into MongoDB without starting the API.
 *
 *   pnpm seed:chat-content              # seed if it was never seeded (the API also does this on start)
 *   pnpm seed:chat-content -- --reset   # delete the content collections and seed them again
 *
 * Only the ai_content_* collections are touched; learners' conversations and progress are kept.
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import mongoose from "mongoose";
import configuration from "../../config/configuration";
import { seedChatContent } from "./content-seed";

async function main() {
  // Same .env files as ConfigModule in app.module.ts; variables already set win.
  for (const file of [".env", "../../.env"]) if (existsSync(file)) process.loadEnvFile(file);
  const config = configuration();
  const reset = process.argv.includes("--reset");
  const connection = await mongoose.createConnection(config.mongodb.uri).asPromise();
  try {
    if (!connection.db) throw new Error("MongoDB is not connected");
    const result = await seedChatContent(connection.db, resolve(config.engine.dir), { reset, log: (line) => console.log(line) });
    console.log(result.seeded
      ? `Chat content seeded: ${JSON.stringify(result.counts)}`
      : `Chat content was already seeded (${JSON.stringify(result.counts)}). Use --reset to seed it again.`);
  } finally {
    await connection.close();
  }
}

main().catch((error: Error) => {
  console.error(`Seeding failed: ${error.message}`);
  process.exit(1);
});
