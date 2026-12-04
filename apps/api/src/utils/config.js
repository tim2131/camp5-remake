// 設定都從環境變數讀（.env 不進 Git，範例見 .env.example）
const isTest = process.env.NODE_ENV === "test";
const isProd = process.env.NODE_ENV === "production";

function required(name, fallback) {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === "") throw new Error(`缺少環境變數 ${name}`);
  return v;
}

const config = {
  isTest,
  isProd,
  port: Number(process.env.PORT || process.env.SERVER_PORT || 3002),
  // 本機預設連 XAMPP／docker 的 MySQL；正式環境用 DATABASE_URL（TiDB Cloud）
  databaseUrl: isTest
    ? process.env.TEST_DATABASE_URL || "mysql://camp5:camp5@127.0.0.1:3306/camp5_test"
    : required("DATABASE_URL", isProd ? undefined : "mysql://camp5:camp5@127.0.0.1:3306/camp5"),
  dbSsl: process.env.DB_SSL === "true",
  sessionSecret: required("SESSION_SECRET", isProd ? undefined : "dev-only-secret-change-me"),
  cookieSecure: process.env.COOKIE_SECURE === "true",
  trustProxy: Number(process.env.TRUST_PROXY || 0),
  clientIpHeader: (process.env.CLIENT_IP_HEADER || "").toLowerCase(),
  corsOrigins: (process.env.CORS_ORIGINS || "http://localhost:5173").split(",").map((s) => s.trim()).filter(Boolean),
  sandboxTtlHours: Number(process.env.SANDBOX_TTL_HOURS || 24),
  maxSandboxes: Number(process.env.MAX_SANDBOXES || 300),
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  webDist: process.env.WEB_DIST || "",
};

module.exports = config;
