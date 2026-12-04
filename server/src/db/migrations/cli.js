import "dotenv/config";
import { loadEnv } from "../../config/env.js";
import { closeDatabase, connectToDatabase } from "../client.js";
import { runMigrations } from "./runner.js";

async function main() {
  const env = loadEnv();
  const { db } = await connectToDatabase(env.mongodbUri);
  try {
    const result = await runMigrations(db);
    console.log("[db:migrate] completed:", JSON.stringify(result));
  } finally {
    await closeDatabase();
  }
}

main().catch((err) => {
  console.error("[db:migrate] failed:", err?.message || err);
  process.exit(1);
});
