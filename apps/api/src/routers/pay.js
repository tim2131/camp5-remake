// 付款：綠界科技 ECPay 測試環境（不會真的扣款）
// 流程：下單（狀態「待付款」）→ /pay/ecpay/start 取得付款表單 → 瀏覽器送到綠界付款頁 →
//       綠界伺服器通知 /pay/ecpay/notify（以這個為準）＋ 瀏覽器帶回 /pay/ecpay/result → 前台 /pay/result 顯示結果
const express = require("express");
const connection = require("../utils/db");
const { transaction } = require("../utils/db");
const { HttpError } = require("../utils/errors");
const { checkLogin } = require("../middlewares/auth");
const { logAct } = require("../services/log");
const ecpay = require("../services/ecpay");

const PAID = 6, UNPAID = 1;
const KINDS = ["booking", "order"];

/** 找訂單（限這個示範環境、這位會員） */
async function findOrder(conn, kind, no, sbx, uid) {
  if (kind === "booking") {
    const [[o]] = await conn.execute(
      `SELECT o.id, o.order_no, o.orderstatus_id, o.total, o.pay_method, o.user_id, o.sandbox_id, c.camp_name, o.orderdate_start, o.orderdate_end
       FROM camp_order o JOIN camp c ON c.Cid=o.camp_id WHERE o.order_no=? AND o.sandbox_id=?${uid ? " AND o.user_id=?" : ""}`, uid ? [no, sbx, uid] : [no, sbx]);
    return o || null;
  }
  const [[o]] = await conn.execute(
    `SELECT o.id, o.order_no, o.orderstatus_id, o.total, o.pay_method, o.user_id, u.sandbox_id FROM product_order o JOIN user u ON u.id=o.user_id
     WHERE o.order_no=? AND u.sandbox_id=?${uid ? " AND o.user_id=?" : ""}`, uid ? [no, sbx, uid] : [no, sbx]);
  return o || null;
}

/** 付款成功：交易標成已付款、訂單從「待付款」改成「已付款」（重複通知也只處理一次） */
async function markPaid(txn, info) {
  return transaction(async (conn) => {
    const [r] = await conn.execute(
      "UPDATE pay_txn SET status='paid', ecpay_trade_no=?, pay_type=?, rtn_code=1, rtn_msg=?, paid_at=? WHERE id=? AND status<>'paid'",
      [String(info.tradeNo || "").slice(0, 20), String(info.payType || "").slice(0, 30), String(info.msg || "").slice(0, 200), info.payDate ? info.payDate.replace(/\//g, "-") : null, txn.id]);
    if (!r.affectedRows) return false;
    const o = await findOrder(conn, txn.kind, txn.order_no, txn.sandbox_id);
    if (!o) return false;
    if (txn.kind === "booking") await conn.execute("UPDATE camp_order SET orderstatus_id=? WHERE id=? AND orderstatus_id=?", [PAID, o.id, UNPAID]);
    else await conn.execute("UPDATE product_order SET orderstatus_id=? WHERE id=? AND orderstatus_id=?", [PAID, o.id, UNPAID]);
    const [[u]] = await conn.execute("SELECT name FROM user WHERE id=?", [o.user_id]);
    await logAct({ sbx: txn.sandbox_id }, { role: "member", id: o.user_id, name: u?.name || "" }, txn.kind === "booking" ? "booking.pay" : "order.pay", txn.order_no,
      `信用卡（綠界測試環境）・NT$${txn.amount.toLocaleString("en-US")}・綠界交易編號 ${info.tradeNo || "—"}`, conn);
    return true;
  });
}

/** 處理綠界送來的付款結果（伺服器通知、瀏覽器帶回共用）；回傳交易紀錄或 null */
async function handleResult(b) {
  if (!ecpay.verify(b) || b.MerchantID !== ecpay.cfg.merchantId) return { ok: false, reason: "CheckMacValue error" };
  const [[txn]] = await connection.execute("SELECT * FROM pay_txn WHERE trade_no=?", [String(b.MerchantTradeNo || "").slice(0, 20)]);
  if (!txn) return { ok: false, reason: "trade not found" };
  const success = String(b.RtnCode) === "1" && Number(b.TradeAmt) === txn.amount;
  if (success && String(b.SimulatePaid) === "1") {
    // 綠界後台「模擬付款」：文件說明這不是真的付款，不能當作已付款
    await connection.execute("UPDATE pay_txn SET rtn_msg=? WHERE id=? AND status='pending'", ["模擬付款（不視為已付款）", txn.id]);
  } else if (success) {
    await markPaid(txn, { tradeNo: b.TradeNo, payType: b.PaymentType, payDate: b.PaymentDate, msg: b.RtnMsg });
  } else {
    await connection.execute("UPDATE pay_txn SET status='failed', rtn_code=?, rtn_msg=? WHERE id=? AND status='pending'",
      [Number(b.RtnCode) || 0, String(b.RtnMsg || "").slice(0, 200), txn.id]);
  }
  return { ok: true, txn };
}

// ---------------- 綠界呼叫的網址（不用登入、不用 CSRF；用檢查碼驗證）
const pub = express.Router();
pub.use(express.urlencoded({ extended: false, limit: "20kb" }));

// 付款結果通知（伺服器對伺服器）：要回 1|OK，綠界才不會重送
pub.post("/pay/ecpay/notify", async (req, res) => {
  try {
    const r = await handleResult(req.body || {});
    res.type("text/plain").send(r.ok ? "1|OK" : "0|" + r.reason);
  } catch (e) {
    console.error("ecpay notify", e.message);
    res.type("text/plain").send("0|server error");
  }
});

// 付款完成後瀏覽器帶回來：處理結果後轉到前台結果頁（303：改用 GET 開頁面）
pub.post("/pay/ecpay/result", async (req, res) => {
  let to = "/pay/result";
  try {
    const r = await handleResult(req.body || {});
    if (r.txn) to += `?kind=${r.txn.kind}&no=${encodeURIComponent(r.txn.order_no)}`;
  } catch (e) { console.error("ecpay result", e.message); }
  res.redirect(303, to);
});

// ---------------- 會員使用（需要登入）
const router = express.Router();

const origin = (req) => `${req.protocol}://${req.get("host")}`;

// 取得付款表單：每次都產生新的綠界交易編號
router.post("/pay/ecpay/start", checkLogin, async (req, res) => {
  const kind = String(req.body?.kind || ""), no = String(req.body?.no || "").slice(0, 20);
  if (!KINDS.includes(kind)) throw new HttpError(422, "付款資料不正確", "BAD_KIND");
  const o = await findOrder(connection, kind, no, req.sandbox.id, req.member.id);
  if (!o) throw new HttpError(404, "找不到這筆訂單", "NOT_FOUND");
  if (o.orderstatus_id !== UNPAID) throw new HttpError(422, "這筆訂單不需要付款", "NOT_UNPAID");
  if (o.pay_method !== "信用卡") throw new HttpError(422, "這筆訂單不是信用卡付款", "NOT_CARD");
  let items;
  if (kind === "booking") items = [`${o.camp_name} 營位 ${o.orderdate_start} 至 ${o.orderdate_end}`];
  else {
    const [rows] = await connection.execute("SELECT p.product_name AS name, d.quantity AS qty FROM product_orderdet d JOIN product p ON p.Pid=d.product_id WHERE d.product_orderid=? ORDER BY d.id", [o.id]);
    items = rows.map((r) => `${r.name} x ${r.qty}`);
  }
  const tradeNo = ecpay.newTradeNo(kind);
  await connection.execute("INSERT INTO pay_txn (sandbox_id, kind, order_no, trade_no, amount) VALUES (?, ?, ?, ?, ?)", [req.sandbox.id, kind, o.order_no, tradeNo, o.total]);
  res.json(ecpay.checkoutForm({
    tradeNo, amount: o.total, items, desc: `森活營家${kind === "booking" ? "訂位" : "商品訂單"} ${o.order_no}`,
    returnURL: `${origin(req)}/api/pay/ecpay/notify`, resultURL: `${origin(req)}/api/pay/ecpay/result`,
  }));
});

// 付款結果：還沒收到綠界通知時，主動向綠界查詢（同一筆 15 秒內最多查一次，避免被綠界擋）
const lastQuery = new Map();
router.get("/pay/status", checkLogin, async (req, res) => {
  const kind = String(req.query.kind || ""), no = String(req.query.no || "").slice(0, 20);
  if (!KINDS.includes(kind)) throw new HttpError(422, "付款資料不正確", "BAD_KIND");
  const o = await findOrder(connection, kind, no, req.sandbox.id, req.member.id);
  if (!o) throw new HttpError(404, "找不到這筆訂單", "NOT_FOUND");
  let [[txn]] = await connection.execute("SELECT * FROM pay_txn WHERE kind=? AND order_no=? AND sandbox_id=? ORDER BY (status='paid') DESC, id DESC LIMIT 1", [kind, o.order_no, req.sandbox.id]);
  if (txn && txn.status === "pending" && o.orderstatus_id === UNPAID && Date.now() - (lastQuery.get(txn.trade_no) || 0) > 15000) {
    lastQuery.set(txn.trade_no, Date.now());
    try {
      const q = await ecpay.queryTrade(txn.trade_no);
      if (q && q.paid && q.amount === txn.amount) {
        await markPaid(txn, { tradeNo: q.tradeNo, payType: q.payType, payDate: q.payDate, msg: "查詢訂單確認已付款" });
        [[txn]] = await connection.execute("SELECT * FROM pay_txn WHERE id=?", [txn.id]);
      }
    } catch (e) { console.error("ecpay query", e.message); }
  }
  const [[now]] = await connection.execute(kind === "booking" ? "SELECT orderstatus_id FROM camp_order WHERE id=?" : "SELECT orderstatus_id FROM product_order WHERE id=?", [o.id]);
  res.json({
    no: o.order_no, total: o.total, orderStatus: now.orderstatus_id, paid: now.orderstatus_id !== UNPAID && now.orderstatus_id !== 3,
    txn: txn ? { status: txn.status, ecpayTradeNo: txn.ecpay_trade_no, paidAt: txn.paid_at, msg: txn.rtn_msg, test: true } : null,
  });
});

module.exports = { pub, router, markPaid, handleResult };
