import "dotenv/config";
import { loadEnv } from "../src/config/env.js";
import { createApp } from "../src/app.js";
import { pingDatabase } from "../src/db/client.js";

let cachedApp = null;

function getApp() {
  if (!cachedApp) {
    const env = loadEnv();
    cachedApp = createApp({
      env,
      dbHealthCheck: () => pingDatabase(env.mongodbUri),
    });
  }
  return cachedApp;
}

export default function handler(req, res) {
  const app = getApp();
  return app(req, res);
}
