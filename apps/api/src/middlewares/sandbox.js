// 依 sbx cookie 找到訪客的沙盒；沒有或過期就在 GET /api/session 建一個
const config = require("../utils/config");
const clientIp = require("../utils/ip");
const { createSandbox, findSandbox, touchSandbox } = require("../services/sandbox");

const SBX_RE = /^[A-Za-z0-9_-]{22}$/;
const cookieOpts = () => ({
  httpOnly: true,
  sameSite: "lax",
  secure: config.cookieSecure,
  maxAge: config.sandboxTtlHours * 3600e3,
  path: "/",
});

async function loadSandbox(req, res, next) {
  const id = req.cookies?.sbx;
  if (typeof id === "string" && SBX_RE.test(id)) {
    const sbx = await findSandbox(id);
    if (sbx) {
      req.sandbox = sbx;
      if (Date.now() - sbx.lastSeenAt.getTime() > 60e3) await touchSandbox(sbx.id);
    }
  }
  next();
}

async function ensureSandbox(req, res, next) {
  if (!req.sandbox) {
    req.sandbox = await createSandbox(clientIp(req));
    // 新沙盒：舊的登入狀態不能沿用
    if (req.session) { delete req.session.member; delete req.session.campmember; }
  }
  res.cookie("sbx", req.sandbox.id, cookieOpts());
  next();
}

function requireSandbox(req, res, next) {
  if (!req.sandbox) return res.status(401).json({ error: { code: "NO_SANDBOX", message: "示範環境已過期，請重新整理頁面" } });
  next();
}

module.exports = { loadSandbox, ensureSandbox, requireSandbox };
