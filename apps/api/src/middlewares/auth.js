// 登入檢查（沿用原本 middlewares/auth.js 的做法：看 session 裡有沒有 member / campmember）
// 另外確認登入的帳號屬於目前這個沙盒，避免拿別人的 session 操作
const { HttpError } = require("../utils/errors");

function checkLogin(req, res, next) {
  const m = req.session?.member;
  if (!m || m.sandbox !== req.sandbox?.id) throw new HttpError(401, "請先登入會員", "NOT_LOGIN");
  req.member = m;
  next();
}

function checkCampLogin(req, res, next) {
  const m = req.session?.campmember;
  if (!m || m.sandbox !== req.sandbox?.id) throw new HttpError(401, "請先登入營主帳號", "NOT_LOGIN");
  req.campmember = m;
  next();
}

module.exports = { checkLogin, checkCampLogin };

function checkAdmin(req, res, next) {
  const m = req.session?.admin;
  if (!m || m.sandbox !== req.sandbox?.id) throw new HttpError(401, "請先登入管理者帳號", "NOT_LOGIN");
  req.admin = m;
  next();
}

module.exports.checkAdmin = checkAdmin;
