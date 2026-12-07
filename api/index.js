// Vercel 入口：前端由 Vercel CDN 直接提供（不會休眠），/api/* 交給這個函式（Express）
// 冷啟動約 1 秒，不會出現 Render 免費方案的黑色喚醒畫面
const crypto = require("crypto");

// Vercel 上的預設值：只需要在 Vercel 設定 DATABASE_URL（可選 GOOGLE_CLIENT_ID）
const def = (k, v) => { if (!process.env[k]) process.env[k] = v; };
def("NODE_ENV", "production");
def("DB_SSL", "true");
def("COOKIE_SECURE", "true");
def("TRUST_PROXY", "1");
def("CLIENT_IP_HEADER", "x-real-ip"); // Vercel 會覆寫這個標頭，訪客無法偽造
def("MAX_SANDBOXES", "300");
// 沒另外設定 SESSION_SECRET 時，由資料庫連線字串（本身就是機密）衍生一組固定密鑰
if (!process.env.SESSION_SECRET && process.env.DATABASE_URL) {
  process.env.SESSION_SECRET = crypto.createHash("sha256").update("camp5-session:" + process.env.DATABASE_URL).digest("base64url");
}

const { setup } = require("../apps/api/src/db/setup");
const { createApp } = require("../apps/api/src/app");
const { cleanupSandboxes } = require("../apps/api/src/services/sandbox");

let app = null;
let ready = null;
let lastCleanup = 0;

module.exports = async (req, res) => {
  // 第一次啟動：建立／更新資料表（已建立就只檢查，不會重寫）
  if (!ready) ready = setup().catch((e) => { ready = null; throw e; });
  try {
    await ready;
  } catch (e) {
    console.error(e);
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ message: "伺服器暫時無法連線資料庫，請稍後再試" }));
  }
  if (!app) app = createApp();
  // 每小時清一次過期的訪客沙盒（原本是 setInterval）
  if (Date.now() - lastCleanup > 3600e3) {
    lastCleanup = Date.now();
    cleanupSandboxes().catch((e) => console.error(e));
  }
  return app(req, res);
};
