import "dotenv/config";
import { loadEnv } from "./config/env.js";
import { createApp } from "./app.js";

const env = loadEnv();
const app = createApp({ env });

app.listen(env.port, () => {
  console.log(
    `[buskhujo-server] listening on http://localhost:${env.port} (env=${env.appEnv}, tz=Asia/Dhaka)`
  );
});
