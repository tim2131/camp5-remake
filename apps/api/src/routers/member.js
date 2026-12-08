// 會員中心（原本 member-center-be：dashboard、campAllPO、campPODetail、cancelPO、ratePO、seeRate、fav、member_update…）
const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const connection = require("../utils/db");
const { transaction } = require("../utils/db");
const { body } = require("express-validator");
const validate = require("../middlewares/validate");
const { checkLogin } = require("../middlewares/auth");
const { HttpError } = require("../utils/errors");
const { today, dateAdd } = require("../utils/format");
const { logAct, asMember } = require("../services/log");
const { VISIBLE, CAMP_FIELDS, CAMP_JOINS, fieldParams, shapeCamp } = require("../services/camps");
const { PRODUCT_FIELDS, productParams, shapeProduct, PVIS } = require("../services/products");

router.use(checkLogin);

const LEVELS = [[0, "新森友"], [5000, "森友"], [30000, "森林守護者"]];
const levelOf = (total) => LEVELS.filter(([n]) => total >= n).pop()[1];

/** 訂位的顯示狀態：待入住／入住中／已完成／已取消 */
function bookingState(o) {
  if (o.orderstatus_id === 1) return "待付款";
  if (o.orderstatus_id === 3) return "已取消";
  if (o.orderstatus_id === 8) return "已完成";
  if (o.orderstatus_id === 7) return "入住中";
  if (o.orderdate_end < today()) return "已完成";
  return "已付款";
}
function recycleText(o) {
  if (o.recycle_status === "approved") return `已核發 ${o.recycle_points} 點`;
  if (o.recycle_status === "pending") return "待審核";
  if (o.recycle_status === "rejected") return "已退回";
  return o.orderstatus_id === 3 || o.orderstatus_id === 1 ? "—" : "待入住";
}

const BOOKING_SQL = `
  SELECT o.*, c.camp_name, c.Cid, COALESCE(c.base_cid, c.Cid) AS link_id, p.img1,
    (SELECT GROUP_CONCAT(CONCAT(t.name, ' × ', d.tent_qty) SEPARATOR '、') FROM camp_orderdet d JOIN tent t ON t.id=d.tent_id WHERE d.camporder_id=o.id) AS tents,
    (SELECT t.img FROM camp_orderdet d JOIN tent t ON t.id=d.tent_id WHERE d.camporder_id=o.id LIMIT 1) AS tent_img,
    (SELECT COUNT(*) FROM camp_rate r WHERE r.order_id=o.id AND r.user_id=o.user_id) AS reviewed
  FROM camp_order o JOIN camp c ON c.Cid=o.camp_id LEFT JOIN camp_pic p ON p.camp_id=c.Cid`;

function shapeBooking(o) {
  return {
    no: o.order_no, campId: o.Cid, campName: o.camp_name, img: o.img1, tentImg: o.tent_img, tents: o.tents || "",
    inD: o.orderdate_start, outD: o.orderdate_end, people: o.number_people, total: o.total, discount: o.discount, coupon: o.coupon,
    pay: o.pay_method, created: o.created_time, st: bookingState(o), recycle: recycleText(o), recycleItems: o.recycle_items,
    canCancel: o.orderstatus_id === 1 || (o.orderstatus_id === 6 && o.orderdate_start > dateAdd(2)), canPay: o.orderstatus_id === 1 && o.pay_method === "信用卡", canReview: bookingState(o) === "已完成" && !Number(o.reviewed),
    contact: { name: o.contact_name, phone: o.contact_phone, email: o.contact_email }, note: o.note,
  };
}

// 目前登入的會員（原本 /member）
router.get("/", async (req, res) => {
  const [[m]] = await connection.execute("SELECT id, user_name, name, gender, bday, phone, address, point, acc_total, level, provider, created_time FROM user WHERE id=?", [req.member.id]);
  if (!m) throw new HttpError(401, "請重新登入", "NOT_LOGIN");
  res.json({ ...m, level: levelOf(m.acc_total) });
});

router.get("/dashboard", async (req, res) => {
  const uid = req.member.id;
  const [[m]] = await connection.execute("SELECT name, point, acc_total, created_time FROM user WHERE id=?", [uid]);
  const [bookings] = await connection.execute(BOOKING_SQL + " WHERE o.user_id=? ORDER BY o.orderdate_start DESC", [uid]);
  const [[orders]] = await connection.execute("SELECT COUNT(*) AS n FROM product_order WHERE user_id=?", [uid]);
  const [[cps]] = await connection.execute("SELECT COUNT(*) AS n FROM coupon WHERE user_id=? AND status=1 AND pastdue_date>=?", [uid, today()]);
  const [[favs]] = await connection.execute("SELECT (SELECT COUNT(*) FROM camp_fav WHERE user_id=?) + (SELECT COUNT(*) FROM product_fav WHERE user_id=?) AS n", [uid, uid]);
  const [points] = await connection.execute("SELECT points AS v, note AS t, DATE_FORMAT(created_time, '%Y/%m/%d') AS d FROM point_log WHERE user_id=? ORDER BY created_time DESC, id DESC LIMIT 4", [uid]);
  const shaped = bookings.map(shapeBooking);
  const upcoming = shaped.filter((b) => b.st === "已付款" || b.st === "入住中").sort((a, b) => (a.inD < b.inD ? -1 : 1))[0] || null;
  const recycled = bookings.filter((b) => b.recycle_status === "approved").length;
  res.json({
    name: m.name, points: m.point, level: levelOf(m.acc_total), since: m.created_time.slice(0, 10),
    kpi: { bookings: bookings.filter((b) => b.orderstatus_id !== 3).length, stays: shaped.filter((b) => b.st === "已完成").length, orders: orders.n, coupons: cps.n, favs: favs.n, recycled },
    upcoming, points_log: points,
    nextLevel: LEVELS.find(([n]) => n > m.acc_total) ? { name: LEVELS.find(([n]) => n > m.acc_total)[1], need: LEVELS.find(([n]) => n > m.acc_total)[0] - m.acc_total } : null,
  });
});

// ---------------- 訂位
/** 期間篩選：近 3／6 個月、今年、去年（訂位看入住日，商品訂單看訂購日） */
function rangeOf(r) {
  const t = today(), y = Number(t.slice(0, 4));
  if (r === "3m") return [dateAdd(-91), null];
  if (r === "6m") return [dateAdd(-183), null];
  if (r === "year") return [`${y}-01-01`, `${y}-12-31`];
  if (r === "lastyear") return [`${y - 1}-01-01`, `${y - 1}-12-31`];
  return [null, null];
}
const PER = 10;
const pageOf = (q) => Math.max(1, Math.min(999, Number(q.page) || 1));
/** 訂位狀態（跟 bookingState 一樣，用 SQL 算才能分頁）；分頁：0 即將入住、1 已完成、2 已取消 */
const BOOK_TAB = `CASE WHEN o.orderstatus_id=3 THEN 2 WHEN o.orderstatus_id=8 THEN 1 WHEN o.orderstatus_id IN (1,7) THEN 0 WHEN o.orderdate_end < ? THEN 1 ELSE 0 END`;

/** 會員的訂位：搜尋（訂單編號、營地名稱）＋狀態＋期間＋分頁；小蛙也用這個查 */
async function findBookings(uid, q = {}) {
  const where = ["o.user_id=?"], params = [uid];
  const kw = String(q.q || "").trim().slice(0, 30);
  if (kw) { where.push("(o.order_no LIKE ? OR c.camp_name LIKE ?)"); params.push(`%${kw}%`, `%${kw}%`); }
  const [from, to] = rangeOf(q.range);
  if (from) { where.push("o.orderdate_start >= ?"); params.push(from); }
  if (to) { where.push("o.orderdate_start <= ?"); params.push(to); }
  const w = where.join(" AND ");
  const [cnt] = await connection.query(`SELECT ${BOOK_TAB} AS tab, COUNT(*) AS n FROM camp_order o JOIN camp c ON c.Cid=o.camp_id WHERE ${w} GROUP BY tab`, [today(), ...params]);
  const counts = [0, 1, 2].map((k) => Number((cnt.find((r) => Number(r.tab) === k) || {}).n || 0));
  const tab = [0, 1, 2].includes(Number(q.tab)) ? Number(q.tab) : null;
  const total = tab === null ? counts.reduce((a, b) => a + b, 0) : counts[tab];
  const pages = Math.max(1, Math.ceil(total / PER)), page = Math.min(pageOf(q), pages);
  // 即將入住依入住日由近到遠，其他依入住日由新到舊
  const order = tab === 0 ? "o.orderdate_start ASC" : "o.orderdate_start DESC";
  const [rows] = await connection.query(`${BOOKING_SQL} WHERE ${w}${tab === null ? "" : ` AND ${BOOK_TAB}=?`} ORDER BY ${order}, o.id DESC LIMIT ? OFFSET ?`,
    [...params, ...(tab === null ? [] : [today(), tab]), PER, (page - 1) * PER]);
  return { total, page, pages, counts, data: rows.map(shapeBooking) };
}

router.get("/bookings", async (req, res) => {
  if (req.query.paged) return res.json(await findBookings(req.member.id, req.query));
  const [rows] = await connection.execute(BOOKING_SQL + " WHERE o.user_id=? ORDER BY o.orderdate_start DESC", [req.member.id]);
  res.json(rows.map(shapeBooking));
});

async function myBooking(req, conn = connection) {
  const [rows] = await conn.execute(BOOKING_SQL + " WHERE o.user_id=? AND o.order_no=?", [req.member.id, String(req.params.no || "").slice(0, 20)]);
  if (!rows.length) throw new HttpError(404, "找不到這筆訂位", "NOT_FOUND");
  return rows[0];
}

router.get("/bookings/:no", async (req, res) => {
  const o = await myBooking(req);
  const [tents] = await connection.execute("SELECT t.name, t.img, d.tent_qty AS qty, d.price FROM camp_orderdet d JOIN tent t ON t.id=d.tent_id WHERE d.camporder_id=?", [o.id]);
  const [acts] = await connection.execute("SELECT a.name, a.unit, d.quantity AS qty, d.price FROM add_act_orderdet d JOIN add_act_intro a ON a.id=d.activity_id WHERE d.activity_order_id=?", [o.id]);
  res.json({ ...shapeBooking(o), tentList: tents, actList: acts, addr: (await connection.execute("SELECT camp_add FROM camp WHERE Cid=?", [o.Cid]))[0][0].camp_add, payTxn: await paidTxn(req, "booking", o.order_no) });
});

router.post("/bookings/:no/cancel", async (req, res) => {
  const o = await myBooking(req);
  const unpaid = o.orderstatus_id === 1;
  if (!unpaid && o.orderstatus_id !== 6) throw new HttpError(422, "這筆訂位無法取消", "CANNOT_CANCEL");
  if (!unpaid && o.orderdate_start <= dateAdd(2)) throw new HttpError(422, "入住前 3 天內無法線上取消，請聯絡營主", "CANNOT_CANCEL");
  await connection.execute("UPDATE camp_order SET orderstatus_id=3 WHERE id=?", [o.id]);
  // 用過的優惠券退回
  if (o.coupon) await connection.execute("UPDATE coupon SET status=1 WHERE user_id=? AND promo_code=?", [req.member.id, o.coupon]);
  await logAct(req, asMember(req), "booking.cancel", o.order_no, unpaid ? `${o.camp_name}・尚未付款` : `${o.camp_name}・退款 NT$${o.total.toLocaleString("en-US")}`);
  res.json({ ok: true, message: unpaid ? "訂位已取消" : "訂位已取消，款項將退回原付款方式" });
});

const reviewRules = [
  body("stars").isInt({ min: 1, max: 5 }).withMessage("請選擇評分"),
  body("comment").trim().isLength({ min: 2, max: 500 }).withMessage("請寫下 2～500 字的評價"),
  validate,
];

// 撰寫營地評價：+2 點
router.post("/bookings/:no/review", ...reviewRules, async (req, res) => {
  await transaction(async (conn) => {
    const o = await myBooking(req, conn);
    if (bookingState(o) !== "已完成") throw new HttpError(422, "入住完成後才能評價", "NOT_DONE");
    if (Number(o.reviewed)) throw new HttpError(422, "這筆訂位已經評價過了", "REVIEWED");
    await conn.execute("INSERT INTO camp_rate (camp_id, user_id, order_id, camp_comment, camp_stars) VALUES (?, ?, ?, ?, ?)",
      [o.Cid, req.member.id, o.id, req.body.comment, req.body.stars]);
    await addPoints(conn, req.member.id, 2, "撰寫評價獎勵");
  });
  await logAct(req, asMember(req), "review.create", req.params.no || req.params.campId, `${req.body.stars} 星評價，獲得 2 點`);
  res.json({ ok: true, message: "感謝評價！已獲得 2 點森活點數" });
});

// 從營地頁直接評價：找最近一筆已完成、還沒評價的訂位
router.post("/camp-review/:campId", ...reviewRules, async (req, res) => {
  const [rows] = await connection.execute(
    BOOKING_SQL + " WHERE o.user_id=? AND (o.camp_id=? OR c.base_cid=?) AND (o.orderstatus_id=8 OR (o.orderstatus_id=6 AND o.orderdate_end<?)) HAVING reviewed=0 ORDER BY o.orderdate_start DESC LIMIT 1",
    [req.member.id, Number(req.params.campId) || 0, Number(req.params.campId) || 0, today()]);
  if (!rows.length) throw new HttpError(422, "入住過這個營地才能評價喔", "NO_STAY");
  req.params.no = rows[0].order_no;
  await transaction(async (conn) => {
    await conn.execute("INSERT INTO camp_rate (camp_id, user_id, order_id, camp_comment, camp_stars) VALUES (?, ?, ?, ?, ?)",
      [rows[0].Cid, req.member.id, rows[0].id, req.body.comment, req.body.stars]);
    await addPoints(conn, req.member.id, 2, "撰寫評價獎勵");
  });
  await logAct(req, asMember(req), "review.create", req.params.no || req.params.campId, `${req.body.stars} 星評價，獲得 2 點`);
  res.json({ ok: true, message: "感謝評價！已獲得 2 點森活點數" });
});

async function addPoints(conn, uid, v, note) {
  await conn.execute("UPDATE user SET point=point+? WHERE id=?", [v, uid]);
  await conn.execute("INSERT INTO point_log (user_id, points, note) VALUES (?, ?, ?)", [uid, v, note.slice(0, 100)]);
}

// ---------------- 商品訂單
const ORDER_STATUS = { 1: "待付款", 5: "已出貨", 6: "待出貨", 8: "已完成", 3: "已取消" };
/** 綠界（測試環境）付款成功的交易：顯示綠界交易編號 */
async function paidTxn(req, kind, no) {
  const [[t]] = await connection.execute("SELECT ecpay_trade_no AS tradeNo, DATE_FORMAT(paid_at, '%Y/%m/%d %H:%i') AS paidAt FROM pay_txn WHERE sandbox_id=? AND kind=? AND order_no=? AND status='paid' ORDER BY id DESC LIMIT 1", [req.sandbox.id, kind, no]);
  return t || null;
}
async function orderItems(oid, uid) {
  const [items] = await connection.execute(
    `SELECT d.product_id AS pid, p.product_name AS name, d.color, d.size, d.quantity AS qty, d.price, d.redeem_points AS pts,
       COALESCE((SELECT img FROM product_color WHERE product_id=d.product_id AND color=d.color LIMIT 1), (SELECT img FROM product_color WHERE product_id=d.product_id ORDER BY sort LIMIT 1)) AS img,
       (SELECT COUNT(*) FROM product_rate r WHERE r.order_id=d.product_orderid AND r.product_id=d.product_id AND r.user_id=?) AS reviewed
     FROM product_orderdet d JOIN product p ON p.Pid=d.product_id WHERE d.product_orderid=? ORDER BY d.id`, [uid, oid]);
  return items.map((i) => ({ ...i, reviewed: !!Number(i.reviewed) }));
}
function shapeOrder(o, items) {
  return { no: o.order_no, d: o.created_time.slice(0, 10).replace(/-/g, "/"), total: o.total, st: ORDER_STATUS[o.orderstatus_id] || "處理中", ship: o.ship_method,
    pay: o.pay_method, fare: o.fare, discount: o.discount, coupon: o.coupon, pts: o.points_used, receiver: o.receiver, phone: o.receiver_phone,
    address: o.receiver_address, items, canPay: o.orderstatus_id === 1 && o.pay_method === "信用卡" };
}

const ORDER_TABS = [null, 1, 6, 5, 8, 3]; // 全部、待付款、待出貨、已出貨、已完成、已取消
/** 會員的商品訂單：搜尋（訂單編號、商品名稱）＋狀態＋期間＋分頁；小蛙也用這個查 */
async function findOrders(uid, q = {}) {
  const where = ["o.user_id=?"], params = [uid];
  const kw = String(q.q || "").trim().slice(0, 30);
  if (kw) {
    where.push("(o.order_no LIKE ? OR EXISTS (SELECT 1 FROM product_orderdet d JOIN product p ON p.Pid=d.product_id WHERE d.product_orderid=o.id AND p.product_name LIKE ?))");
    params.push(`%${kw}%`, `%${kw}%`);
  }
  const [from, to] = rangeOf(q.range);
  if (from) { where.push("o.created_time >= ?"); params.push(from + " 00:00:00"); }
  if (to) { where.push("o.created_time <= ?"); params.push(to + " 23:59:59"); }
  const w = where.join(" AND ");
  const [cnt] = await connection.query(`SELECT o.orderstatus_id AS s, COUNT(*) AS n FROM product_order o WHERE ${w} GROUP BY o.orderstatus_id`, params);
  const counts = ORDER_TABS.map((s) => (s === null ? cnt.reduce((a, r) => a + Number(r.n), 0) : Number((cnt.find((r) => Number(r.s) === s) || {}).n || 0)));
  const tab = Number(q.tab) > 0 && Number(q.tab) < ORDER_TABS.length ? Number(q.tab) : 0;
  const total = counts[tab];
  const pages = Math.max(1, Math.ceil(total / PER)), page = Math.min(pageOf(q), pages);
  const [rows] = await connection.query(`SELECT o.* FROM product_order o WHERE ${w}${tab ? " AND o.orderstatus_id=?" : ""} ORDER BY o.created_time DESC, o.id DESC LIMIT ? OFFSET ?`,
    [...params, ...(tab ? [ORDER_TABS[tab]] : []), PER, (page - 1) * PER]);
  const data = [];
  for (const o of rows) data.push(shapeOrder(o, await orderItems(o.id, uid)));
  return { total, page, pages, counts, data };
}

router.get("/orders", async (req, res) => {
  if (req.query.paged) return res.json(await findOrders(req.member.id, req.query));
  const [rows] = await connection.execute("SELECT * FROM product_order WHERE user_id=? ORDER BY created_time DESC", [req.member.id]);
  const out = [];
  for (const o of rows) out.push(shapeOrder(o, await orderItems(o.id, req.member.id)));
  res.json(out);
});

router.get("/orders/:no", async (req, res) => {
  const [rows] = await connection.execute("SELECT * FROM product_order WHERE user_id=? AND order_no=?", [req.member.id, String(req.params.no).slice(0, 20)]);
  if (!rows.length) throw new HttpError(404, "找不到這筆訂單", "NOT_FOUND");
  res.json({ ...shapeOrder(rows[0], await orderItems(rows[0].id, req.member.id)), payTxn: await paidTxn(req, "order", rows[0].order_no) });
});

// 商品評價：訂單已出貨或完成才能評，+2 點
router.post("/orders/:no/review", body("pid").isInt({ min: 1 }), ...reviewRules, async (req, res) => {
  await transaction(async (conn) => {
    const [rows] = await conn.execute("SELECT * FROM product_order WHERE user_id=? AND order_no=?", [req.member.id, String(req.params.no).slice(0, 20)]);
    if (!rows.length) throw new HttpError(404, "找不到這筆訂單", "NOT_FOUND");
    if (![5, 8].includes(rows[0].orderstatus_id)) throw new HttpError(422, "商品寄出後才能評價", "NOT_SHIPPED");
    const [[has]] = await conn.execute("SELECT COUNT(*) AS n FROM product_orderdet WHERE product_orderid=? AND product_id=?", [rows[0].id, req.body.pid]);
    if (!has.n) throw new HttpError(422, "訂單裡沒有這個商品", "NOT_IN_ORDER");
    const [[done]] = await conn.execute("SELECT COUNT(*) AS n FROM product_rate WHERE order_id=? AND product_id=? AND user_id=?", [rows[0].id, req.body.pid, req.member.id]);
    if (done.n) throw new HttpError(422, "已經評價過了", "REVIEWED");
    await conn.execute("INSERT INTO product_rate (product_id, user_id, order_id, product_comment, product_stars) VALUES (?, ?, ?, ?, ?)",
      [req.body.pid, req.member.id, rows[0].id, req.body.comment, req.body.stars]);
    await addPoints(conn, req.member.id, 2, "撰寫評價獎勵");
  });
  await logAct(req, asMember(req), "review.create", req.params.no || req.params.campId, `${req.body.stars} 星評價，獲得 2 點`);
  res.json({ ok: true, message: "感謝評價！已獲得 2 點森活點數" });
});

// 我的評價：待評價（已完成的訂位、已寄出的商品）＋已評價
router.get("/reviews", async (req, res) => {
  const uid = req.member.id;
  const [bk] = await connection.execute(BOOKING_SQL + " WHERE o.user_id=? ORDER BY o.orderdate_start DESC", [uid]);
  const pendingCamps = bk.map(shapeBooking).filter((b) => b.canReview).map((b) => ({ kind: "camp", no: b.no, name: b.campName, img: b.img, d: b.outD }));
  const [po] = await connection.execute("SELECT * FROM product_order WHERE user_id=? AND orderstatus_id IN (5, 8) ORDER BY created_time DESC", [uid]);
  const pendingProducts = [];
  for (const o of po) for (const i of await orderItems(o.id, uid)) if (!i.reviewed && !pendingProducts.some((x) => x.no === o.order_no && x.pid === i.pid)) pendingProducts.push({ kind: "product", no: o.order_no, pid: i.pid, name: i.name, img: i.img, d: o.created_time.slice(0, 10) });
  const [cr] = await connection.execute(
    `SELECT 'camp' AS kind, c.camp_name AS name, p.img1 AS img, r.camp_stars AS s, r.camp_comment AS t, DATE_FORMAT(r.created_time, '%Y/%m/%d') AS d, r.created_time AS ts
     FROM camp_rate r JOIN camp c ON c.Cid=r.camp_id LEFT JOIN camp_pic p ON p.camp_id=c.Cid WHERE r.user_id=?`, [uid]);
  const [pr] = await connection.execute(
    `SELECT 'product' AS kind, pp.product_name AS name, (SELECT img FROM product_color WHERE product_id=pp.Pid ORDER BY sort LIMIT 1) AS img, r.product_stars AS s, r.product_comment AS t,
       DATE_FORMAT(r.comment_time, '%Y/%m/%d') AS d, r.comment_time AS ts FROM product_rate r JOIN product pp ON pp.Pid=r.product_id WHERE r.user_id=?`, [uid]);
  res.json({ pending: pendingCamps.concat(pendingProducts), done: cr.concat(pr).sort((a, b) => (a.ts < b.ts ? 1 : -1)) });
});

// ---------------- 點數、優惠券、收藏
router.get("/points", async (req, res) => {
  const [[m]] = await connection.execute("SELECT point FROM user WHERE id=?", [req.member.id]);
  const [log] = await connection.execute("SELECT points AS v, note AS t, DATE_FORMAT(created_time, '%Y/%m/%d') AS d FROM point_log WHERE user_id=? ORDER BY created_time DESC, id DESC", [req.member.id]);
  const earned = log.filter((l) => l.v > 0).reduce((s, l) => s + l.v, 0), used = -log.filter((l) => l.v < 0).reduce((s, l) => s + l.v, 0);
  res.json({ points: m.point, earned, used, log });
});

router.get("/coupons", async (req, res) => {
  const [rows] = await connection.execute("SELECT promo_code AS code, name, discount AS off, min_spend AS min, scope AS use_in, DATE_FORMAT(pastdue_date, '%Y/%m/%d') AS exp, status, pastdue_date < ? AS expired FROM coupon WHERE user_id=? ORDER BY status DESC, pastdue_date", [today(), req.member.id]);
  res.json(rows.map((c) => ({ code: c.code, name: c.name, off: c.off, min: c.min, use: c.use_in, exp: c.exp, used: !c.status, expired: !!Number(c.expired) })));
});

// 輸入代碼領取優惠券（代碼由管理者在後台建立；全站共用代碼＋這個沙盒的管理者新增的）
router.post("/coupons", body("code").trim().isLength({ min: 3, max: 30 }).withMessage("請輸入優惠代碼"), validate, async (req, res) => {
  const code = req.body.code.toUpperCase();
  const [[def]] = await connection.execute("SELECT * FROM promo_code WHERE code=? AND valid=1 AND (sandbox_id IS NULL OR sandbox_id=?) ORDER BY sandbox_id IS NULL LIMIT 1", [code, req.sandbox.id]);
  if (!def) throw new HttpError(404, "優惠代碼不存在或已停用", "NO_CODE");
  const [[had]] = await connection.execute("SELECT COUNT(*) AS n FROM coupon WHERE user_id=? AND promo_code=?", [req.member.id, code]);
  if (had.n) throw new HttpError(409, "已經領過這張優惠券", "CLAIMED");
  await connection.execute("INSERT INTO coupon (user_id, name, discount, min_spend, scope, promo_code, pastdue_date) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [req.member.id, def.name, def.discount, def.min_spend, def.scope, code, dateAdd(def.days_valid)]);
  await logAct(req, asMember(req), "coupon.claim", code, `${def.name}・折 NT$${def.discount}`);
  res.json({ ok: true, message: `已領取優惠券 ${code}` });
});

router.get("/favs", async (req, res) => {
  const sbx = req.sandbox.id, uid = req.member.id;
  const [camps] = await connection.query(
    `SELECT ${CAMP_FIELDS} ${CAMP_JOINS} JOIN camp_fav f ON f.camp_id=c.Cid AND f.user_id=? WHERE c.valid=1 AND ${VISIBLE}`, [...fieldParams(sbx, uid), uid, sbx, sbx]);
  const [products] = await connection.query(
    `SELECT ${PRODUCT_FIELDS} JOIN product_fav f ON f.product_id=p.Pid AND f.user_id=? WHERE p.valid=1 AND ${PVIS}`, [...productParams(sbx, uid), uid, sbx, sbx]);
  res.json({ camps: camps.map(shapeCamp), products: products.map(shapeProduct) });
});

// ---------------- 個人資料、密碼
router.put("/profile",
  body("name").trim().isLength({ min: 1, max: 30 }).withMessage("請輸入姓名"),
  body("phone").optional({ values: "falsy" }).trim().matches(/^09\d{2}-?\d{3}-?\d{3}$/).withMessage("手機格式不正確"),
  body("bday").optional({ values: "falsy" }).isISO8601().withMessage("生日格式不正確"),
  body("gender").optional().isIn(["", "男", "女", "其他"]),
  body("address").optional().trim().isLength({ max: 200 }),
  validate,
  async (req, res) => {
    await connection.execute("UPDATE user SET name=?, phone=?, bday=?, gender=?, address=? WHERE id=?",
      [req.body.name, req.body.phone || "", req.body.bday || null, req.body.gender || "", req.body.address || "", req.member.id]);
    req.session.member = { ...req.session.member, name: req.body.name };
    await logAct(req, asMember(req), "profile.update", req.body.name, "更新會員資料");
    res.json({ ok: true, message: "資料已更新" });
  });

router.put("/password",
  body("oldPassword").isString().isLength({ min: 1, max: 100 }).withMessage("請輸入目前的密碼"),
  body("password").isLength({ min: 8, max: 64 }).withMessage("新密碼至少 8 個字元").matches(/[A-Za-z]/).withMessage("密碼需包含英文字母").matches(/\d/).withMessage("密碼需包含數字"),
  body("repassword").custom((v, { req }) => { if (v !== req.body.password) throw new Error("兩次輸入的密碼不相同"); return true; }),
  validate,
  async (req, res) => {
    const [[u]] = await connection.execute("SELECT password FROM user WHERE id=?", [req.member.id]);
    if (!(await bcrypt.compare(req.body.oldPassword, u.password))) throw new HttpError(400, "目前的密碼不正確", "BAD_PASSWORD");
    await connection.execute("UPDATE user SET password=? WHERE id=?", [await bcrypt.hash(req.body.password, 10), req.member.id]);
    res.json({ ok: true, message: "密碼已更新" });
  });

module.exports = router;
module.exports.findBookings = findBookings;
module.exports.findOrders = findOrders;
module.exports.bookingState = bookingState;
module.exports.recycleText = recycleText;
module.exports.addPoints = addPoints;
