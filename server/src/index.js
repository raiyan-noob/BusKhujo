import "dotenv/config";
import { loadEnv } from "./config/env.js";
import { createApp } from "./app.js";
import { pingDatabase } from "./db/client.js";

const env = loadEnv();
const app = createApp({
  env,
  dbHealthCheck: () => pingDatabase(env.mongodbUri),
});

app.listen(env.port, () => {
  console.log(
    `[buskhujo-server] listening on http://localhost:${env.port} (env=${env.appEnv}, tz=Asia/Dhaka)`
  );
});
