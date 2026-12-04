const config = require("./utils/config");
const { setup } = require("./db/setup");
const { createApp } = require("./app");
const { cleanupSandboxes } = require("./services/sandbox");

(async () => {
  await setup(); // 第一次啟動自動建立資料表與基本資料
  const app = createApp();
  app.listen(config.port, () => console.log(`RUN http://localhost:${config.port}`));
  // 每小時清除過期的訪客沙盒
  setInterval(() => cleanupSandboxes().catch((e) => console.error(e)), 3600e3).unref();
})().catch((e) => { console.error(e); process.exit(1); });
