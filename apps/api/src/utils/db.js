// 資料庫連線（沿用原本 utils/db.js 的用法：connection.execute(sql, [參數])）
const mysql = require("mysql2/promise");
const config = require("./config");

const url = new URL(config.databaseUrl);
const connection = mysql.createPool({
  host: url.hostname,
  port: Number(url.port || 3306),
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  database: url.pathname.replace(/^\//, ""),
  waitForConnections: true,
  connectionLimit: 10,
  charset: "utf8mb4",
  dateStrings: true, // 日期直接回傳字串，避免時區位移
  multipleStatements: false, // 不允許一次送多句 SQL，降低 SQL 注入的風險
  ssl: config.dbSsl ? { minVersion: "TLSv1.2", rejectUnauthorized: true } : undefined,
});

// 資料庫時間一律用台灣時間（NOW()、預設的建立時間都跟畫面上的日期一致）
connection.pool.on("connection", (c) => c.query("SET time_zone = '+08:00'"));

/** 交易：fn 裡用傳進來的 conn 執行，出錯自動 rollback */
async function transaction(fn) {
  const conn = await connection.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

module.exports = connection;
module.exports.transaction = transaction;
