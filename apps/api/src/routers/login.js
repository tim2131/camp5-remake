// 登入、註冊、登出、忘記密碼（沿用原本 Camp-be/routers/login.js 的流程與錯誤代碼）
const { body } = require("express-validator");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const express = require("express");
const connection = require("../utils/db");
const { transaction } = require("../utils/db");
const config = require("../utils/config");
const validate = require("../middlewares/validate");
const { loginLimiter } = require("../middlewares/rateLimit");
const { HttpError } = require("../utils/errors");
const { dateAdd } = require("../utils/format");
const { getDemoHash } = require("../services/sandbox");
const { logAct } = require("../services/log");
const router = express.Router();

const LOCK_AFTER = 5; // 連續錯 5 次
const LOCK_MINUTES = 15; // 鎖 15 分鐘

/** 登入成功：換一個新的 session id（避免 session fixation），再寫入會員資料 */
function startSession(req, key, data, remember) {
  return new Promise((resolve, reject) => {
    const keep = { member: req.session.member, campmember: req.session.campmember, admin: req.session.admin };
    req.session.regenerate((err) => {
      if (err) return reject(err);
      // 會員與營主可以同時登入（同一個瀏覽器分別測兩種身分）
      if (keep.member && key !== "member") req.session.member = keep.member;
      if (keep.campmember && key !== "campmember") req.session.campmember = keep.campmember;
      if (keep.admin && key !== "admin") req.session.admin = keep.admin;
      req.session[key] = data;
      if (remember) req.session.cookie.maxAge = 30 * 86400e3;
      req.session.save((e) => (e ? reject(e) : resolve()));
    });
  });
}

/** 共用的帳密檢查：帳號不存在也做一次比對，避免從回應時間猜出帳號；連續錯誤鎖定 */
async function checkPassword(table, emailCol, email, password, sandbox) {
  const [rows] = await connection.execute(`SELECT *, (locked_until IS NOT NULL AND locked_until > NOW()) AS is_locked FROM ${table} WHERE ${emailCol}=? AND sandbox_id=? AND valid=1`, [email, sandbox]);
  const row = rows[0];
  if (row?.is_locked) {
    throw new HttpError(423, `密碼錯誤次數過多，請 ${LOCK_MINUTES} 分鐘後再試`, "LOCKED");
  }
  const ok = await bcrypt.compare(String(password || ""), row ? row.password : await getDemoHash());
  if (!row || !ok) {
    if (row) {
      const fails = row.failed_login + 1;
      await connection.execute(
        `UPDATE ${table} SET failed_login=?, locked_until=${fails >= LOCK_AFTER ? `NOW() + INTERVAL ${LOCK_MINUTES} MINUTE` : "NULL"} WHERE id=?`,
        [fails >= LOCK_AFTER ? 0 : fails, row.id],
      );
    }
    // 原本的錯誤代碼：33003 查無帳號、33004 密碼錯誤；對外統一顯示同一句，不透露帳號是否存在
    throw new HttpError(400, "帳號或密碼錯誤", row ? "33004" : "33003");
  }
  if (row.failed_login) await connection.execute(`UPDATE ${table} SET failed_login=0, locked_until=NULL WHERE id=?`, [row.id]);
  return row;
}

const memberData = (m, sandbox) => ({ id: m.id, user_name: m.user_name, name: m.name, sandbox });
const campmemberData = (m, sandbox) => ({ id: m.id, base_id: m.base_id, email: m.email, company_name: m.company_name, name: m.name, sandbox });

// 一般會員登入
router.post("/login", loginLimiter,
  body("user_name").isEmail().withMessage("請輸入正確的 Email").normalizeEmail({ gmail_remove_dots: false }),
  body("password").isString().isLength({ min: 1, max: 100 }).withMessage("請輸入密碼"),
  validate,
  async (req, res) => {
    const member = await checkPassword("user", "user_name", req.body.user_name, req.body.password, req.sandbox.id);
    const returnMember = memberData(member, req.sandbox.id);
    await startSession(req, "member", returnMember, req.body.remember);
    await logAct(req, { role: "member", id: member.id, name: member.name }, "member.login", member.user_name);
    res.json({ code: "0", data: returnMember });
  });

// 營主登入
router.post("/camplogin", loginLimiter,
  body("email").isEmail().withMessage("請輸入正確的 Email").normalizeEmail({ gmail_remove_dots: false }),
  body("password").isString().isLength({ min: 1, max: 100 }).withMessage("請輸入密碼"),
  validate,
  async (req, res) => {
    const campmember = await checkPassword("camp_owner", "email", req.body.email, req.body.password, req.sandbox.id);
    const returnMember = campmemberData(campmember, req.sandbox.id);
    await startSession(req, "campmember", returnMember, req.body.remember);
    await logAct(req, { role: "owner", id: campmember.id, name: campmember.name }, "owner.login", campmember.email);
    res.json({ code: "0", data: returnMember });
  });

// 平台管理者登入
router.post("/adminlogin", loginLimiter,
  body("email").isEmail().withMessage("請輸入正確的 Email").normalizeEmail({ gmail_remove_dots: false }),
  body("password").isString().isLength({ min: 1, max: 100 }).withMessage("請輸入密碼"),
  validate,
  async (req, res) => {
    const admin = await checkPassword("admin", "email", req.body.email, req.body.password, req.sandbox.id);
    const data = { id: admin.id, email: admin.email, name: admin.name, sandbox: req.sandbox.id };
    await startSession(req, "admin", data, req.body.remember);
    await logAct(req, { role: "admin", id: admin.id, name: admin.name }, "admin.login", admin.email);
    res.json({ code: "0", data });
  });

const passwordRules = [
  body("password").isLength({ min: 8, max: 64 }).withMessage("密碼至少 8 個字元")
    .matches(/[A-Za-z]/).withMessage("密碼需包含英文字母").matches(/\d/).withMessage("密碼需包含數字"),
  body("repassword").custom((value, { req }) => {
    if (value !== req.body.password) throw new Error("兩次輸入的密碼不相同"); // 兩次輸入的密碼不相同
    return true;
  }),
];

// 一般會員註冊：送 15 點註冊禮＋新會員優惠券
router.post("/signup",
  body("name").trim().isLength({ min: 1, max: 30 }).withMessage("請輸入姓名"),
  body("user_name").isEmail().withMessage("請輸入正確的 Email").normalizeEmail({ gmail_remove_dots: false }),
  body("phone").optional({ values: "falsy" }).matches(/^09\d{2}-?\d{3}-?\d{3}$/).withMessage("手機格式不正確"),
  body("bday").optional({ values: "falsy" }).isISO8601().withMessage("生日格式不正確"),
  ...passwordRules,
  validate,
  async (req, res) => {
    // 檢查 email 是不是已經註冊
    const [members] = await connection.execute("SELECT id FROM user WHERE user_name=? AND sandbox_id=?", [req.body.user_name, req.sandbox.id]);
    if (members.length > 0) throw new HttpError(400, "此信箱已註冊", "EMAIL_USED");
    const hashPassword = await bcrypt.hash(req.body.password, 10);
    const uid = await transaction(async (conn) => {
      const [r] = await conn.execute(
        "INSERT INTO user (sandbox_id, name, user_name, phone, bday, password, point) VALUES (?, ?, ?, ?, ?, ?, 15)",
        [req.sandbox.id, req.body.name, req.body.user_name, req.body.phone || "", req.body.bday || null, hashPassword],
      );
      await conn.execute("INSERT INTO point_log (user_id, points, note) VALUES (?, 15, '新會員註冊禮')", [r.insertId]);
      await conn.execute("INSERT INTO coupon (user_id, name, discount, min_spend, scope, promo_code, pastdue_date) VALUES (?, '新會員見面禮', 100, 1000, '商城', 'WELCOME100', ?)",
        [r.insertId, dateAdd(90)]);
      return r.insertId;
    });
    await logAct(req, { role: "member", id: uid, name: req.body.name }, "member.signup", req.body.user_name, "註冊禮 15 點＋WELCOME100");
    res.json({ message: "ok" });
  });

// 營主註冊
router.post("/signupcamp",
  body("company_name").trim().isLength({ min: 1, max: 60 }).withMessage("請輸入營地或公司名稱"),
  body("name").trim().isLength({ min: 1, max: 30 }).withMessage("請輸入聯絡人"),
  body("email").isEmail().withMessage("請輸入正確的 Email").normalizeEmail({ gmail_remove_dots: false }),
  body("phone").optional({ values: "falsy" }).matches(/^0\d{1,3}-?\d{3,4}-?\d{3,4}$/).withMessage("電話格式不正確"),
  ...passwordRules,
  validate,
  async (req, res) => {
    const [owners] = await connection.execute("SELECT id FROM camp_owner WHERE email=? AND sandbox_id=?", [req.body.email, req.sandbox.id]);
    if (owners.length > 0) throw new HttpError(400, "此信箱已註冊", "EMAIL_USED");
    const hashPassword = await bcrypt.hash(req.body.password, 10);
    const [r] = await connection.execute("INSERT INTO camp_owner (sandbox_id, company_name, name, email, phone, password) VALUES (?, ?, ?, ?, ?, ?)",
      [req.sandbox.id, req.body.company_name, req.body.name, req.body.email, req.body.phone || "", hashPassword]);
    await logAct(req, { role: "owner", id: r.insertId, name: req.body.name }, "owner.signup", req.body.email, req.body.company_name);
    res.json({ message: "ok" });
  });

// 登出（role: member / campmember / admin，不帶就全部登出）
router.post("/logout", (req, res) => {
  const role = req.body?.role;
  if (["member", "campmember", "admin"].includes(role)) delete req.session[role];
  else { delete req.session.member; delete req.session.campmember; delete req.session.admin; }
  res.json({ message: "登出成功" });
});

// ---------------- 忘記密碼
// 原本是用 nodemailer 寄重設碼；示範網站不寄信，直接回傳重設連結（正式環境接上寄信服務即可）
router.post("/forgotPassword", loginLimiter,
  body("email").isEmail().withMessage("請輸入正確的 Email").normalizeEmail({ gmail_remove_dots: false }),
  body("role").optional().isIn(["member", "campmember"]),
  validate,
  async (req, res) => {
    const table = req.body.role === "campmember" ? "camp_owner" : "user";
    const col = table === "user" ? "user_name" : "email";
    const [rows] = await connection.execute(`SELECT id FROM ${table} WHERE ${col}=? AND sandbox_id=?`, [req.body.email, req.sandbox.id]);
    // 不管帳號存不存在都回一樣的訊息
    let resetToken = null;
    if (rows.length && table === "user") {
      resetToken = crypto.randomBytes(24).toString("base64url"); // 產生亂碼
      const hashed = crypto.createHash("sha256").update(resetToken).digest("hex");
      await connection.execute("UPDATE user SET code=?, code_expires=NOW() + INTERVAL 30 MINUTE WHERE id=?", [hashed, rows[0].id]);
    }
    res.json({ message: "若此信箱已註冊，我們已寄出重設密碼的連結", demoResetToken: resetToken });
  });

router.post("/resetPassword",
  body("token").isString().isLength({ min: 20, max: 64 }).withMessage("連結無效"),
  ...passwordRules,
  validate,
  async (req, res) => {
    const hashed = crypto.createHash("sha256").update(req.body.token).digest("hex");
    const [rows] = await connection.execute("SELECT id FROM user WHERE code=? AND code_expires > NOW() AND sandbox_id=?", [hashed, req.sandbox.id]);
    if (!rows.length) throw new HttpError(400, "重設連結已失效，請重新申請", "TOKEN_INVALID");
    const hashPassword = await bcrypt.hash(req.body.password, 10);
    await connection.execute("UPDATE user SET password=?, code=NULL, code_expires=NULL, failed_login=0, locked_until=NULL WHERE id=?", [hashPassword, rows[0].id]);
    res.json({ message: "密碼已更新，請重新登入" });
  });

// ---------------- 第三方登入
// 有設定 GOOGLE_CLIENT_ID：用 Google 的 ID token 驗證後登入（沒有帳號就自動建立）
router.post("/oauth/google", body("credential").isString().isLength({ min: 20, max: 4096 }), validate, async (req, res) => {
  if (!config.googleClientId) throw new HttpError(400, "尚未設定 Google 登入", "NOT_CONFIGURED");
  const r = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(req.body.credential));
  const info = await r.json();
  if (!r.ok || info.aud !== config.googleClientId || info.email_verified !== "true") throw new HttpError(401, "Google 登入驗證失敗", "OAUTH_FAILED");
  const email = String(info.email).toLowerCase();
  let [rows] = await connection.execute("SELECT * FROM user WHERE user_name=? AND sandbox_id=?", [email, req.sandbox.id]);
  if (!rows.length) {
    const hashPassword = await bcrypt.hash(crypto.randomBytes(24).toString("hex"), 10);
    const [ins] = await connection.execute("INSERT INTO user (sandbox_id, user_name, name, password, provider, point) VALUES (?, ?, ?, ?, 'google', 15)",
      [req.sandbox.id, email, String(info.name || email.split("@")[0]).slice(0, 30), hashPassword]);
    await connection.execute("INSERT INTO point_log (user_id, points, note) VALUES (?, 15, '新會員註冊禮')", [ins.insertId]);
    [rows] = await connection.execute("SELECT * FROM user WHERE id=?", [ins.insertId]);
  }
  const returnMember = memberData(rows[0], req.sandbox.id);
  await startSession(req, "member", returnMember);
  res.json({ code: "0", data: returnMember });
});

// 沒有設定第三方金鑰時的示範流程：選擇帳戶後以示範會員登入
router.post("/oauth/demo", body("provider").isIn(["google", "facebook"]), validate, async (req, res) => {
  const [rows] = await connection.execute("SELECT * FROM user WHERE user_name='member@example.com' AND sandbox_id=?", [req.sandbox.id]);
  if (!rows.length) throw new HttpError(404, "示範帳號不存在，請重新整理頁面", "NO_DEMO");
  const returnMember = memberData(rows[0], req.sandbox.id);
  await startSession(req, "member", returnMember);
  res.json({ code: "0", data: returnMember });
});

module.exports = router;
