// Express app（原本 3 個後端：Camp-be、Camp-be-center、member-center-be 合併成一個）
const express = require("express");
const path = require("path");
const fs = require("fs");
const helmet = require("helmet");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const session = require("express-session");
const MySQLStore = require("express-mysql-session")(session);
const { body } = require("express-validator");
const config = require("./utils/config");
const connection = require("./utils/db");
const validate = require("./middlewares/validate");
const { loadSandbox, ensureSandbox, requireSandbox } = require("./middlewares/sandbox");
const { issueCsrf, csrfProtection } = require("./middlewares/csrf");
const { apiLimiter, sandboxLimiter } = require("./middlewares/rateLimit");
const { notFound, errorHandler } = require("./middlewares/error");
const { HttpError, asInt } = require("./utils/errors");
const { DEMO_PASSWORD } = require("./services/sandbox");

function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "https://accounts.google.com"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://accounts.google.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "blob:"],
        mediaSrc: ["'self'"],
        connectSrc: ["'self'", "https://accounts.google.com"],
        frameSrc: ["https://accounts.google.com"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'", "https://payment-stage.ecpay.com.tw", "https://*.ecpay.com.tw"], // 付款表單送到綠界（測試環境）
        upgradeInsecureRequests: config.cookieSecure ? [] : null,
      },
    },
    strictTransportSecurity: config.cookieSecure ? { maxAge: 31536000, includeSubDomains: true } : false,
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" }, // Google 登入彈窗需要
  }));
  if (config.cookieSecure) {
    app.use((req, res, next) => (req.secure || req.path === "/api/health" ? next() : res.redirect(308, "https://" + req.get("host") + req.originalUrl)));
  }

  //解決跨域問題、是否拿cookie（前後端同網域時不需要；本機開發 Vite 在 5173）
  app.use(cors({ origin: config.corsOrigins, credentials: true }));
  //  要讓 express 認得 json
  app.use(express.json({ limit: "200kb" }));
  app.use(cookieParser());

  app.get("/api/health", async (req, res) => {
    await connection.query("SELECT 1");
    res.json({ ok: true });
  });

  //session：存在 MySQL（免費主機重開也不會掉登入；原本存在檔案）
  const store = new MySQLStore({ createDatabaseTable: true, clearExpired: !config.isTest, checkExpirationInterval: 15 * 60e3, expiration: 7 * 86400e3 }, connection);
  app.use("/api", session({
    name: "sid",
    store,
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    // 原本 httpOnly: false，JS 讀得到 session cookie，改成 httpOnly
    cookie: { httpOnly: true, sameSite: "lax", secure: config.cookieSecure, maxAge: 7 * 86400e3 },
  }));

  const api = express.Router();
  api.use(apiLimiter);
  api.use(loadSandbox);

  // 進站：建立（或沿用）訪客沙盒，回傳登入狀態與 CSRF token
  api.get("/session", sandboxLimiter, ensureSandbox, (req, res) => {
    const sbx = req.sandbox.id;
    res.json({
      member: req.session?.member?.sandbox === sbx ? req.session.member : null,
      campmember: req.session?.campmember?.sandbox === sbx ? req.session.campmember : null,
      admin: req.session?.admin?.sandbox === sbx ? req.session.admin : null,
      csrf: issueCsrf(req, res),
      demo: { member: "member@example.com", owner: "owner@example.com", admin: "admin@example.com", password: DEMO_PASSWORD },
      google: config.googleClientId || null,
      expiresInHours: config.sandboxTtlHours,
    });
  });

  api.use(requireSandbox);
  api.use(csrfProtection);

  api.use(require("./routers/login"));
  api.use(require("./routers/camplist"));
  api.use(require("./routers/campDetail"));
  api.use(require("./routers/product"));
  api.use("/member", require("./routers/member"));
  api.use("/campboss", require("./routers/campboss"));
  api.use("/admin", require("./routers/admin"));
  api.use(require("./routers/pay").router);
  api.use(require("./routers/assistant"));

  // 營主上傳的照片（只有同一個沙盒看得到）
  api.get("/uploads/:id", async (req, res) => {
    const [rows] = await connection.execute("SELECT mime, data FROM upload WHERE id=? AND sandbox_id=?", [asInt(req.params.id) || 0, req.sandbox.id]);
    if (!rows.length) throw new HttpError(404, "找不到圖片", "NOT_FOUND");
    res.set({ "Content-Type": rows[0].mime, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" });
    res.send(rows[0].data);
  });

  // 聯絡我們／廣告洽談
  api.post("/contact",
    body("type").isIn(["訂位問題", "商品問題", "廣告洽談", "營地合作", "其他"]).withMessage("請選擇問題類型"),
    body("name").trim().isLength({ min: 1, max: 30 }).withMessage("請輸入姓名"),
    body("email").isEmail().withMessage("Email 格式不正確"),
    body("message").trim().isLength({ min: 5, max: 1000 }).withMessage("請輸入 5～1000 字的內容"),
    validate,
    async (req, res) => {
      const [[n]] = await connection.execute("SELECT COUNT(*) AS n FROM contact_message WHERE sandbox_id=?", [req.sandbox.id]);
      if (n.n >= 20) throw new HttpError(429, "送出太多次了，請稍後再試", "TOO_MANY");
      await connection.execute("INSERT INTO contact_message (sandbox_id, type, name, email, message) VALUES (?, ?, ?, ?, ?)",
        [req.sandbox.id, req.body.type, req.body.name, req.body.email, req.body.message]);
      res.json({ ok: true, message: "已收到您的訊息，我們會在 2 個工作天內回覆" });
    });

  // 綠界付款通知與付款後導回：綠界的伺服器／瀏覽器直接呼叫，不帶本站登入與 CSRF，改用檢查碼驗證
  app.use("/api", require("./routers/pay").pub);
  app.use("/api", api);
  app.use("/api", notFound);

  // 正式環境：同一個服務提供 React 建置好的前端（SPA，找不到的路徑都回 index.html）
  const dist = config.webDist || path.join(__dirname, "../../web/dist");
  if (fs.existsSync(path.join(dist, "index.html"))) {
    app.use(express.static(dist, { index: false, maxAge: "7d", setHeaders: (res, p) => { if (p.endsWith(".html")) res.setHeader("Cache-Control", "no-cache"); } }));
    app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(dist, "index.html"), { headers: { "Cache-Control": "no-cache" } }));
  }

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
