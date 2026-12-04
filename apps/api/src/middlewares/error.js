const config = require("../utils/config");
function notFound(req, res) {
  res.status(404).json({ error: { code: "NOT_FOUND", message: "找不到這個 API" } });
}
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err.type === "entity.too.large") return res.status(413).json({ error: { code: "TOO_LARGE", message: "資料太大" } });
  if (err.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: { code: "TOO_LARGE", message: "圖片請小於 2MB" } });
  const status = err.status || 500;
  if (status >= 500 && !config.isTest) console.error(err);
  res.status(status).json({ error: { code: err.code && status < 500 ? err.code : "SERVER_ERROR", message: status < 500 ? err.message : "伺服器發生錯誤，請稍後再試" } });
}
module.exports = { notFound, errorHandler };
