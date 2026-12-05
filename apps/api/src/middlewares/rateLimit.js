// 依 IP 限流
const { rateLimit, ipKeyGenerator } = require("express-rate-limit");
const config = require("../utils/config");
const clientIp = require("../utils/ip");

const msg = (m) => ({ error: { code: "RATE_LIMIT", message: m } });
const keyGenerator = (req) => ipKeyGenerator(clientIp(req));
const base = { standardHeaders: "draft-8", legacyHeaders: false, keyGenerator, skip: () => config.isTest };

module.exports = {
  // 本機壓力測試可設 NO_RATE_LIMIT=1（正式環境不要設）
  apiLimiter: rateLimit({ ...base, windowMs: 60e3, limit: 300, message: msg("請求太頻繁，請稍後再試"), skip: () => process.env.NO_RATE_LIMIT === "1" }),
  loginLimiter: rateLimit({ ...base, windowMs: 15 * 60e3, limit: 20, message: msg("登入嘗試次數過多，請 15 分鐘後再試"), skip: () => process.env.NO_RATE_LIMIT === "1" }),
  sandboxLimiter: rateLimit({ ...base, windowMs: 60 * 60e3, limit: 30, message: msg("建立示範環境太頻繁，請稍後再試"), skip: (req) => config.isTest || !!req.sandbox || process.env.NO_RATE_LIMIT === "1" }),
  uploadLimiter: rateLimit({ ...base, windowMs: 60 * 60e3, limit: 40, message: msg("上傳太頻繁，請稍後再試") }),
};
