// 呼叫後端 API：cookie 由瀏覽器自動帶（httpOnly session），寫入請求加上 CSRF token
import axios from "axios";

let csrf = "";
export const setCsrf = (t) => { csrf = t || ""; };

const api = axios.create({ baseURL: "/api", withCredentials: true, timeout: 20000 });
api.interceptors.request.use((cfg) => {
  if (cfg.method && cfg.method !== "get") cfg.headers["x-csrf-token"] = csrf;
  return cfg;
});

/** 後端錯誤統一轉成一句中文 */
export function errMsg(e, fallback = "發生錯誤，請稍後再試") {
  const d = e?.response?.data;
  if (d?.error?.message) return d.error.message;
  if (d?.errors?.length) return d.errors[0].msg;
  if (e?.code === "ECONNABORTED") return "伺服器正在喚醒中，請再試一次";
  return fallback;
}
export const errCode = (e) => e?.response?.data?.error?.code || "";

// 讀取資料失敗（伺服器錯誤或連不上）時通知畫面上的「載入中」，讓它改顯示「載入失敗、重新整理」，不會一直轉圈
api.interceptors.response.use((r) => r, (e) => {
  const st = e?.response?.status;
  if ((e?.config?.method || "get") === "get" && !axios.isCancel(e) && (!st || st >= 500)) window.dispatchEvent(new CustomEvent("api-fail"));
  return Promise.reject(e);
});

export default api;
