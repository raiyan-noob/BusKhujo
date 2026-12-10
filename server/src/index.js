import "dotenv/config";
import { loadEnv } from "./config/env.js";
import { createApp } from "./app.js";
import { connectToDatabase, pingDatabase } from "./db/client.js";
import { createAuth } from "./auth.js";

async function startServer() {
  const env = loadEnv();
  const { client, db } = await connectToDatabase(env.mongodbUri);
  const auth = createAuth({ db, client, env });

  const app = createApp({
    env,
    client,
    db,
    auth,
    dbHealthCheck: () => pingDatabase(env.mongodbUri),
  });

  app.listen(env.port, () => {
    console.log(
      `[buskhujo-server] listening on http://localhost:${env.port} (env=${env.appEnv}, tz=Asia/Dhaka)`
    );
  });
}

startServer().catch((err) => {
  console.error("[buskhujo-server] failed to start:", err?.message || err);
  process.exit(1);
});
