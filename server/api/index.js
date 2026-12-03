import "dotenv/config";
import { loadEnv } from "../src/config/env.js";
import { createApp } from "../src/app.js";

let cachedApp = null;

function getApp() {
  if (!cachedApp) {
    const env = loadEnv();
    cachedApp = createApp({ env });
  }
  return cachedApp;
}

export default function handler(req, res) {
  const app = getApp();
  return app(req, res);
}
