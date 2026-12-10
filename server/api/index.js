import "dotenv/config";
import { loadEnv } from "../src/config/env.js";
import { createApp } from "../src/app.js";
import { connectToDatabase, pingDatabase } from "../src/db/client.js";
import { createAuth } from "../src/auth.js";

let cachedAppPromise = null;

async function getApp() {
  if (!cachedAppPromise) {
    cachedAppPromise = (async () => {
      const env = loadEnv();
      const { client, db } = await connectToDatabase(env.mongodbUri);
      const auth = createAuth({ db, client, env });
      return createApp({
        env,
        client,
        db,
        auth,
        dbHealthCheck: () => pingDatabase(env.mongodbUri),
      });
    })().catch((err) => {
      cachedAppPromise = null;
      throw err;
    });
  }
  return cachedAppPromise;
}

export default async function handler(req, res) {
  const app = await getApp();
  return app(req, res);
}
