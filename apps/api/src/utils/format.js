// 日期、編號等小工具
const crypto = require("crypto");

/** 今天（台灣時間）加減 n 天，回傳 YYYY-MM-DD */
function dateAdd(n = 0, from = new Date()) {
  const t = new Date(from.getTime() + 8 * 3600e3 + n * 86400e3); // 換成 UTC+8
  return t.toISOString().slice(0, 10);
}
const today = () => dateAdd(0);

/** 訂單編號：CB／PO + 年月日 + 4 碼亂數，例如 CB261218A3K8 */
function orderNo(prefix) {
  const d = dateAdd(0).replace(/-/g, "").slice(2);
  const r = crypto.randomBytes(3).toString("base64url").toUpperCase().replace(/[^A-Z0-9]/g, "7").slice(0, 4);
  return prefix + d + r;
}

/** 林小葉 → 林** */
const maskName = (n) => (n ? n.slice(0, 1) + "**" : "旅客");
/** 0912-345-678 → 0912-***-678 */
const maskPhone = (p) => (p ? p.replace(/^(\d{4})-?\d{3}-?(\d{3})$/, "$1-***-$2") : "");

/** 入住到退房之間，每一晚是平日還是假日（週五、週六晚上算假日） */
function nights(start, end) {
  const out = [];
  for (let t = new Date(start + "T00:00:00Z"); t < new Date(end + "T00:00:00Z"); t = new Date(t.getTime() + 86400e3)) {
    const w = t.getUTCDay();
    out.push({ date: t.toISOString().slice(0, 10), holiday: w === 5 || w === 6 });
  }
  return out;
}

module.exports = { dateAdd, today, orderNo, maskName, maskPhone, nights };
