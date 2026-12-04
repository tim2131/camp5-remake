// 共用的格式化工具
export const fmt = (n) => "NT$" + Number(n || 0).toLocaleString("en-US");
/** 圖片：示範資料存檔名（camp12），營主上傳的存 /api/uploads/123 */
export const pic = (n) => (!n ? "/img/camp4.jpg" : String(n).startsWith("/api/") ? n : `/img/${n}.jpg`);
export const IMG = "/img/";

/** 台灣時間的今天 YYYY-MM-DD */
export function today() {
  return new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
}
export function addDays(d, n) {
  const t = new Date(d + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
export const slash = (d) => String(d || "").replace(/-/g, "/");
export const nightsBetween = (a, b) => Math.round((new Date(b + "T00:00:00Z") - new Date(a + "T00:00:00Z")) / 864e5);
/** 星期五、六晚上算假日價（跟後端 utils/format.js 一樣） */
export const isHoliday = (d) => [5, 6].includes(new Date(d + "T00:00:00Z").getUTCDay());
