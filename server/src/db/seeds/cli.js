import "dotenv/config";
import { loadEnv } from "../../config/env.js";
import { closeDatabase, connectToDatabase } from "../client.js";
import { runMigrations } from "../migrations/runner.js";
import { seedLocations } from "./seedLocations.js";
import { seedAdmin } from "./seedAdmin.js";

async function main() {
  const env = loadEnv();
  const { db } = await connectToDatabase(env.mongodbUri);
  try {
    await runMigrations(db);
    const locResult = await seedLocations(db);
    const adminResult = await seedAdmin(db, env);
    console.log("[db:seed] locations:", JSON.stringify(locResult));
    console.log("[db:seed] admin:", JSON.stringify(adminResult));
  } finally {
    await closeDatabase();
  }
}

main().catch((err) => {
  console.error("[db:seed] failed:", err?.message || err);
  process.exit(1);
});
