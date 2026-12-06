// 綠界科技 ECPay 全方位金流（AIO）—— 只使用「測試環境」，不會真的扣款
// 規格：https://developers.ecpay.com.tw/?p=16449（建立訂單）、?p=16538（付款結果通知）、
//       ?p=16623（檢查碼）、16579（查詢訂單）
// 測試特店資料是綠界在開發者文件公開的（?p=16447），不是機密；要換成正式特店時才需要用環境變數設定
const crypto = require("crypto");
const https = require("https");

const STAGE = "https://payment-stage.ecpay.com.tw";
const cfg = {
  merchantId: process.env.ECPAY_MERCHANT_ID || "3002607",
  hashKey: process.env.ECPAY_HASH_KEY || "pwFHCqoQZGmho4w6",
  hashIV: process.env.ECPAY_HASH_IV || "EkRm7iFT261dpevs",
  base: STAGE, // 刻意固定在測試環境：這個作品集網站不收真錢
};

/** 綠界規定的網址編碼（同 .NET HttpUtility.UrlEncode）：空白→+，-_.!*() 不編碼，~ ' 要編碼 */
const enc = (s) => encodeURIComponent(s).replace(/%20/g, "+").replace(/~/g, "%7e").replace(/'/g, "%27");

/** 檢查碼 CheckMacValue（SHA256）：參數依名稱 A→Z 排序 → 前後加 HashKey／HashIV → 網址編碼 → 轉小寫 → SHA256 → 轉大寫 */
function checkMac(params) {
  const keys = Object.keys(params).filter((k) => k !== "CheckMacValue").sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  const raw = `HashKey=${cfg.hashKey}&${keys.map((k) => `${k}=${params[k]}`).join("&")}&HashIV=${cfg.hashIV}`;
  return crypto.createHash("sha256").update(enc(raw).toLowerCase()).digest("hex").toUpperCase();
}

/** 驗證綠界送來的資料（用固定時間比較，避免時間差攻擊） */
function verify(params) {
  const got = String(params.CheckMacValue || "");
  const want = checkMac(params);
  return got.length === want.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

/** 台灣時間 yyyy/MM/dd HH:mm:ss */
function twTime(d = new Date()) {
  const t = new Date(d.getTime() + 8 * 3600e3).toISOString();
  return `${t.slice(0, 4)}/${t.slice(5, 7)}/${t.slice(8, 10)} ${t.slice(11, 19)}`;
}

/** 每次付款都要新的交易編號（最多 20 碼英數字，不能重複） */
function newTradeNo(kind) {
  const ts = Date.now().toString(36).toUpperCase();
  const rnd = crypto.randomBytes(4).toString("hex").toUpperCase();
  return ("C5" + (kind === "booking" ? "B" : "P") + ts + rnd).slice(0, 20);
}

/** 綠界不接受部分特殊符號：品名、說明只留中英數字與常見標點 */
const clean = (s, max) => String(s).replace(/[^\p{L}\p{N} .,()\-x×#・、（）]/gu, "").slice(0, max);

/** 建立付款表單（瀏覽器 POST 到綠界付款頁） */
function checkoutForm({ tradeNo, amount, items, desc, returnURL, resultURL }) {
  const p = {
    MerchantID: cfg.merchantId,
    MerchantTradeNo: tradeNo,
    MerchantTradeDate: twTime(),
    PaymentType: "aio",
    TotalAmount: String(Math.round(amount)),
    TradeDesc: clean(desc, 200),
    ItemName: clean(items.join("#"), 400) || "森活營家訂單",
    ReturnURL: returnURL,
    OrderResultURL: resultURL,
    ChoosePayment: "Credit",
    EncryptType: "1",
    NeedExtraPaidInfo: "N",
  };
  p.CheckMacValue = checkMac(p);
  return { action: `${cfg.base}/Cashier/AioCheckOut/V5`, fields: p };
}

function post(url, form) {
  const body = new URLSearchParams(form).toString();
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "Content-Length": Buffer.byteLength(body) }, timeout: 10000 }, (res) => {
      let data = "";
      res.setEncoding("utf8");
      res.on("data", (c) => (data += c));
      res.on("end", () => resolve({ status: res.statusCode, data }));
    });
    req.on("timeout", () => req.destroy(new Error("ECPay 查詢逾時")));
    req.on("error", reject);
    req.end(body);
  });
}

/** 查詢訂單（付款通知沒收到時用）：回傳 { paid, tradeStatus, ... }；查不到或驗證失敗回傳 null */
async function queryTrade(tradeNo) {
  const p = { MerchantID: cfg.merchantId, MerchantTradeNo: tradeNo, TimeStamp: String(Math.floor(Date.now() / 1000)) };
  p.CheckMacValue = checkMac(p);
  const r = await post(`${cfg.base}/Cashier/QueryTradeInfo/V5`, p);
  if (r.status !== 200) return null;
  let o;
  try { o = JSON.parse(r.data); } catch { o = Object.fromEntries(new URLSearchParams(r.data)); }
  if (!o || o.MerchantTradeNo !== tradeNo) return null;
  if (o.CheckMacValue && !verify(o)) return null;
  return { paid: String(o.TradeStatus) === "1", tradeStatus: String(o.TradeStatus), tradeNo: o.TradeNo || "", payType: o.PaymentType || "", payDate: o.PaymentDate || "", amount: Number(o.TradeAmt) || 0 };
}

module.exports = { cfg, checkMac, verify, checkoutForm, queryTrade, newTradeNo, twTime, enc };
