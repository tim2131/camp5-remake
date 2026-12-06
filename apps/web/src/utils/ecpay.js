// 綠界科技 ECPay 測試環境付款：向後端取得付款表單後，由瀏覽器送到綠界付款頁（卡號只在綠界頁面輸入，不經過本站）
import api from "./api";

/** 綠界測試環境公告的測試卡（https://developers.ecpay.com.tw/?p=16447）：不是真的信用卡，不會扣款 */
export const TEST_CARD = { no: "4311 9522 2222 2222", cvc: "222", exp: "12 / 30", expNote: "未來任一月份都可以", other: "持卡人姓名填英文，例如 LIN XIAO YE；手機填任一 09 開頭號碼" };

const KEY = "camp5-pay";
/** 前往付款前先記住要顯示的完成頁資料（付款完回到本站時用） */
export const savePending = (v) => { try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch { /* 無痕模式等情況存不了也沒關係 */ } };
export const readPending = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch { return null; } };
export const clearPending = () => { try { sessionStorage.removeItem(KEY); } catch { /* ignore */ } };

/** 取得付款表單並送出（頁面會跳到綠界付款頁） */
export async function startEcpay(kind, no) {
  const { data } = await api.post("/pay/ecpay/start", { kind, no });
  const f = document.createElement("form");
  f.method = "POST";
  f.action = data.action;
  f.style.display = "none";
  for (const [k, v] of Object.entries(data.fields)) {
    const i = document.createElement("input");
    i.type = "hidden"; i.name = k; i.value = v;
    f.appendChild(i);
  }
  document.body.appendChild(f);
  f.submit();
}
