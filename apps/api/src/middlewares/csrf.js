// CSRF 防護：雙重提交（cookie 與 x-csrf-token 標頭要一樣）＋檢查來源網域
const crypto = require("crypto");
const config = require("../utils/config");
const { HttpError } = require("../utils/errors");

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

function issueCsrf(req, res) {
  let token = req.cookies?.csrf;
  if (typeof token !== "string" || token.length !== 43) {
    token = crypto.randomBytes(32).toString("base64url");
    // 前端要讀得到才能放進標頭，所以不是 httpOnly
    res.cookie("csrf", token, { sameSite: "lax", secure: config.cookieSecure, maxAge: config.sandboxTtlHours * 3600e3, path: "/" });
  }
  return token;
}

function csrfProtection(req, res, next) {
  if (SAFE.has(req.method)) return next();
  const origin = req.get("origin");
  if (origin && !config.corsOrigins.includes(origin) && origin !== `${req.protocol}://${req.get("host")}`) {
    throw new HttpError(403, "不允許的來源", "BAD_ORIGIN");
  }
  const cookie = req.cookies?.csrf;
  const header = req.get("x-csrf-token");
  if (typeof cookie !== "string" || typeof header !== "string" || cookie.length !== header.length ||
      !crypto.timingSafeEqual(Buffer.from(cookie), Buffer.from(header))) {
    throw new HttpError(403, "安全驗證失敗，請重新整理頁面", "CSRF");
  }
  next();
}

module.exports = { issueCsrf, csrfProtection };
