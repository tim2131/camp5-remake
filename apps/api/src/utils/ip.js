// 取得訪客真實 IP：Render 前面是 Cloudflare，用 cf-connecting-ip；本機用 req.ip
const config = require("./config");
module.exports = function clientIp(req) {
  if (config.clientIpHeader) {
    const v = req.get(config.clientIpHeader);
    if (v) return v.split(",")[0].trim();
  }
  return req.ip || "";
};
