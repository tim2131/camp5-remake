// 平台管理者後台：營地審核與主打、商品、訂單出貨、會員點數、優惠代碼、活動、評價、客服訊息、操作紀錄
// 所有修改只影響這位訪客的沙盒（共用資料先複製一份再改）
const express = require("express");
const router = express.Router();
const { body } = require("express-validator");
const connection = require("../utils/db");
const { transaction } = require("../utils/db");
const validate = require("../middlewares/validate");
const { checkAdmin } = require("../middlewares/auth");
const { HttpError, asInt } = require("../utils/errors");
const { today, dateAdd, maskPhone } = require("../utils/format");
const { VISIBLE, AVIS, RVIS, ACT_CAMP } = require("../services/camps");
const { PVIS, TAGS } = require("../services/products");
const { ensureCampCopy, ensureProductCopy, ensureActCopy } = require("../services/sandbox");
const { logAct, asAdmin, ACTIONS } = require("../services/log");
const { addPoints } = require("./member");

router.use(checkAdmin);

const VALID_TEXT = { 0: "營主下架", 1: "上架中", 2: "審核中", 3: "已退回", 4: "平台停權" };
const ORDER_TEXT = { 1: "待付款", 3: "已取消", 5: "已出貨", 6: "待出貨", 8: "已完成" };
const like = (q) => `%${String(q || "").trim().slice(0, 30)}%`;
const pageOf = (req, total, per) => { const pages = Math.max(1, Math.ceil(total / per)); const page = Math.max(1, Math.min(pages, Number(req.query.page) || 1)); return { page, pages, offset: (page - 1) * per }; };
const ym = (d) => String(d).slice(0, 7);
const lastMonths = (n = 6) => { const out = []; const now = new Date(Date.now() + 8 * 3600e3); for (let i = n - 1; i >= 0; i--) out.push(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7)); return out; };
/** 訂位狀態（管理者看的）：跟會員、營主端同一套規則 */
function bookingState(o) {
  if (o.orderstatus_id === 1) return "待付款";
  if (o.orderstatus_id === 3) return "已取消";
  if (o.orderstatus_id === 8) return "已完成";
  if (o.orderstatus_id === 7) return "入住中";
  if (o.orderdate_end < today()) return "已完成";
  return "已付款";
}

router.get("/me", (req, res) => res.json(req.admin));

// ---------------- 營運總覽
router.get("/dashboard", async (req, res) => {
  const sbx = req.sandbox.id, month = today().slice(0, 7), months = lastMonths(6), from = months[0] + "-01";
  const [bk] = await connection.query(
    "SELECT orderdate_start AS d, total, orderstatus_id, recycle_status, recycle_points FROM camp_order WHERE (sandbox_id IS NULL OR sandbox_id=?) AND orderdate_start >= ?", [sbx, from]);
  const [po] = await connection.query(
    "SELECT o.created_time AS d, o.total, o.orderstatus_id, o.points_used FROM product_order o JOIN user u ON u.id=o.user_id WHERE u.sandbox_id=?", [sbx]);
  const [[cnt]] = await connection.query(
    `SELECT (SELECT COUNT(*) FROM user WHERE sandbox_id IS NULL OR sandbox_id=?) AS members,
            (SELECT COUNT(*) FROM camp_owner WHERE sandbox_id=?) AS owners,
            (SELECT COUNT(*) FROM camp c WHERE c.sandbox_id=? AND c.valid=2) AS pendingCamps,
            (SELECT COUNT(*) FROM product_order o JOIN user u ON u.id=o.user_id WHERE u.sandbox_id=? AND o.orderstatus_id=6) AS toShip,
            (SELECT COUNT(*) FROM contact_message WHERE sandbox_id=? AND handled=0) AS messages,
            (SELECT COALESCE(SUM(recycle_points), 0) FROM camp_order WHERE (sandbox_id IS NULL OR sandbox_id=?) AND recycle_status='approved') AS pointsIssued,
            (SELECT COUNT(*) FROM camp c WHERE c.valid=1 AND ${VISIBLE}) AS liveCamps`,
    [sbx, sbx, sbx, sbx, sbx, sbx, sbx, sbx]);
  const live = (o) => o.orderstatus_id !== 3 && o.orderstatus_id !== 1; // 已取消、待付款不算營收
  const trend = months.map((m) => ({
    month: m,
    bookings: bk.filter((o) => live(o) && ym(o.d) === m).reduce((s, o) => s + o.total, 0),
    orders: po.filter((o) => live(o) && ym(o.d) === m).reduce((s, o) => s + o.total, 0),
    count: bk.filter((o) => live(o) && ym(o.d) === m).length,
  }));
  const [pending] = await connection.query(
    `SELECT c.Cid AS id, c.camp_name AS name, ow.name AS owner, c.created_time AS created FROM camp c LEFT JOIN camp_owner ow ON ow.id=c.campowner_id
     WHERE c.sandbox_id=? AND c.valid=2 ORDER BY c.created_time`, [sbx]);
  const [ship] = await connection.query(
    `SELECT o.order_no AS no, u.name, o.total, o.ship_method AS ship, o.created_time AS created FROM product_order o JOIN user u ON u.id=o.user_id
     WHERE u.sandbox_id=? AND o.orderstatus_id=6 ORDER BY o.created_time`, [sbx]);
  const [logs] = await connection.query("SELECT role, actor_name AS who, action, target, detail, created_time AS at FROM activity_log WHERE sandbox_id=? ORDER BY created_time DESC, id DESC LIMIT 8", [sbx]);
  res.json({
    kpi: {
      bookingMonth: trend[5].bookings, bookingCount: trend[5].count, orderMonth: trend[5].orders,
      members: Number(cnt.members), owners: Number(cnt.owners), liveCamps: Number(cnt.liveCamps),
      pendingCamps: Number(cnt.pendingCamps), toShip: Number(cnt.toShip), messages: Number(cnt.messages),
      pointsIssued: Number(cnt.pointsIssued), pointsRedeemed: po.filter(live).reduce((s, o) => s + o.points_used, 0),
    },
    month, trend, pending, ship, logs: logs.map((l) => ({ ...l, label: (ACTIONS[l.action] || [l.action])[0] })),
  });
});

// ---------------- 營地
router.get("/camps", async (req, res) => {
  const sbx = req.sandbox.id;
  const [rows] = await connection.query(
    `SELECT c.Cid AS id, c.camp_name AS name, c.camp_tag AS tag, c.valid, c.review_note AS note, c.camp_price AS price, c.created_time AS created, c.sandbox_id,
       cc.camp_county AS county, p.img1 AS img, ow.name AS owner, ow.company_name AS company,
       (SELECT COUNT(*) FROM tent t WHERE t.camp_id=c.Cid AND t.valid=1) AS tents,
       (SELECT COUNT(*) FROM camp_order o WHERE o.camp_id IN (c.Cid, COALESCE(c.base_cid, 0)) AND (o.sandbox_id IS NULL OR o.sandbox_id=?) AND o.orderstatus_id<>3) AS orders,
       (SELECT ROUND(AVG(r.camp_stars), 1) FROM camp_rate r LEFT JOIN user u ON u.id=r.user_id WHERE r.camp_id IN (c.Cid, COALESCE(c.base_cid, 0)) AND r.valid=1 AND ${RVIS("camp")}) AS stars
     FROM camp c JOIN camp_county cc ON cc.Yid=c.campcounty_id LEFT JOIN camp_pic p ON p.camp_id=c.Cid LEFT JOIN camp_owner ow ON ow.id=c.campowner_id
     WHERE ${VISIBLE} ORDER BY c.valid=2 DESC, c.camp_tag=2 DESC, COALESCE(c.base_cid, c.Cid)`, [sbx, sbx, sbx, sbx, sbx]);
  res.json(rows.map((c) => ({ ...c, tagText: TAGS[c.tag] || "", st: VALID_TEXT[c.valid], stars: Number(c.stars || 0), owner: c.owner || "平台合作營地" })));
});

async function visibleCamp(req, id) {
  const sbx = req.sandbox.id;
  const [[c]] = await connection.query(
    `SELECT c.*, cc.camp_county, ce.camp_item AS env, ow.name AS owner, ow.company_name AS company, ow.phone AS owner_phone, p.img1, p.img2, p.img3, p.img4, p.img5, p.img6, p.img7, p.img8
     FROM camp c JOIN camp_county cc ON cc.Yid=c.campcounty_id JOIN camp_cate1 ce ON ce.id=c.campcate1_id LEFT JOIN camp_owner ow ON ow.id=c.campowner_id LEFT JOIN camp_pic p ON p.camp_id=c.Cid
     WHERE c.Cid=? AND ${VISIBLE}`, [asInt(id) || 0, sbx, sbx]);
  if (!c) throw new HttpError(404, "找不到這個營地", "NOT_FOUND");
  return c;
}

router.get("/camps/:id", async (req, res) => {
  const c = await visibleCamp(req, req.params.id);
  const [tents] = await connection.query("SELECT t.name, tc.tent_item AS type, t.price AS holiday, t.price_weekday AS weekday, t.quantity AS qty, t.number AS cap FROM tent t JOIN tent_cate1 tc ON tc.id=t.tentcate_id WHERE t.camp_id=? AND t.valid=1 ORDER BY t.id", [c.Cid]);
  const [[f]] = await connection.query("SELECT food, car, ac, wifi, tel, people FROM camp_facility WHERE camp_id=?", [c.Cid]);
  res.json({
    id: c.Cid, name: c.camp_name, owner: c.owner || "平台合作營地", company: c.company || "", ownerPhone: c.owner_phone || "", county: c.camp_county, env: c.env, addr: c.camp_add,
    price: c.camp_price, alt: c.altitude, pet: !!c.pet, theme: c.theme, intro: c.camp_intro, intro2: c.camp_intro2, rules: c.camp_note, tag: c.camp_tag, valid: c.valid, st: VALID_TEXT[c.valid],
    note: c.review_note, created: c.created_time, imgs: [c.img1, c.img2, c.img3, c.img4, c.img5, c.img6, c.img7, c.img8].filter(Boolean), tents, facility: f || {},
  });
});

router.patch("/camps/:id", body("tag").optional().isIn([0, 1, 2]), body("valid").optional().isIn([1, 4]), validate, async (req, res) => {
  const c = await visibleCamp(req, req.params.id);
  if (req.body.valid !== undefined && [2, 3].includes(c.valid)) throw new HttpError(422, "審核中或已退回的營地，請用「審核」處理", "IN_REVIEW");
  if (req.body.valid === 1 && c.valid === 0) throw new HttpError(422, "營主自己下架的營地，要由營主重新上架", "OWNER_OFF");
  const cid = await transaction(async (conn) => {
    const id = await ensureCampCopy(conn, req.sandbox.id, c.Cid);
    if (req.body.tag !== undefined) await conn.execute("UPDATE camp SET camp_tag=? WHERE Cid=?", [req.body.tag, id]);
    if (req.body.valid !== undefined) await conn.execute("UPDATE camp SET valid=? WHERE Cid=?", [req.body.valid, id]);
    return id;
  });
  if (req.body.tag !== undefined) await logAct(req, asAdmin(req), "camp.tag", c.camp_name, `標籤設為「${TAGS[req.body.tag] || "無"}」`);
  if (req.body.valid !== undefined) await logAct(req, asAdmin(req), req.body.valid === 4 ? "camp.suspend" : "camp.list", c.camp_name, req.body.valid === 4 ? "平台停權（前台不顯示）" : "恢復上架");
  res.json({ ok: true, id: cid, message: "已更新" });
});

router.post("/camps/:id/review", body("approve").isBoolean(), body("note").optional().trim().isLength({ max: 200 }), validate, async (req, res) => {
  const c = await visibleCamp(req, req.params.id);
  if (c.valid !== 2) throw new HttpError(422, "這個營地不在審核中", "BAD_STATE");
  const note = String(req.body.note || "").trim();
  if (!req.body.approve && note.length < 2) throw new HttpError(422, "請填寫退回原因，營主才知道要改什麼", "NEED_NOTE");
  await connection.execute("UPDATE camp SET valid=?, review_note=? WHERE Cid=?", [req.body.approve ? 1 : 3, req.body.approve ? "" : note, c.Cid]);
  await logAct(req, asAdmin(req), req.body.approve ? "camp.approve" : "camp.reject", c.camp_name, req.body.approve ? "審核通過，已上架" : `退回原因：${note}`);
  res.json({ ok: true, message: req.body.approve ? "審核通過，營地已上架" : "已退回，營主會看到退回原因" });
});

// ---------------- 商品
router.get("/products", async (req, res) => {
  const sbx = req.sandbox.id;
  const [rows] = await connection.query(
    `SELECT p.Pid AS id, p.product_name AS name, p.product_tag AS tag, p.product_price AS price, p.product_price_old AS old, p.product_point AS pts, p.product_stock AS stock, p.valid,
       pc.name AS cat, p.category_id AS catId, (SELECT img FROM product_color WHERE product_id=p.Pid ORDER BY sort LIMIT 1) AS img,
       (SELECT COALESCE(SUM(d.quantity), 0) FROM product_orderdet d JOIN product_order o ON o.id=d.product_orderid JOIN user u ON u.id=o.user_id
         WHERE d.product_id IN (p.Pid, COALESCE(p.base_pid, 0)) AND u.sandbox_id=? AND o.orderstatus_id<>3) AS sold
     FROM product p JOIN product_cate_big pc ON pc.id=p.category_id WHERE ${PVIS} ORDER BY p.valid DESC, p.product_tag=2 DESC, COALESCE(p.base_pid, p.Pid)`, [sbx, sbx, sbx]);
  res.json(rows.map((p) => ({ ...p, sold: Number(p.sold), tagText: TAGS[p.tag] || "" })));
});

async function visibleProduct(req, id) {
  const [[p]] = await connection.query(`SELECT p.* FROM product p WHERE p.Pid=? AND ${PVIS}`, [asInt(id) || 0, req.sandbox.id, req.sandbox.id]);
  if (!p) throw new HttpError(404, "找不到這個商品", "NOT_FOUND");
  return p;
}

router.get("/products/:id", async (req, res) => {
  const p = await visibleProduct(req, req.params.id);
  const [colors] = await connection.query("SELECT color AS n, hex AS c, img FROM product_color WHERE product_id=? ORDER BY sort", [p.Pid]);
  const [sizes] = await connection.query("SELECT size FROM product_size WHERE product_id=? ORDER BY sort", [p.Pid]);
  res.json({
    id: p.Pid, name: p.product_name, catId: p.category_id, tag: p.product_tag, price: p.product_price, old: p.product_price_old, pts: p.product_point, stock: p.product_stock,
    intro: p.product_intro || "", feats: JSON.parse(p.product_feats || "[]"), spec: JSON.parse(p.product_spec || "{}"), valid: p.valid, colors, sizes: sizes.map((s) => s.size),
  });
});

const productRules = [
  body("name").trim().isLength({ min: 2, max: 40 }).withMessage("請輸入商品名稱（2～40 字）"),
  body("catId").isInt({ min: 1 }).withMessage("請選擇分類"),
  body("price").isInt({ min: 1, max: 100000 }).withMessage("請輸入售價"),
  body("old").optional().isInt({ min: 0, max: 100000 }),
  body("pts").isInt({ min: 0, max: 1000 }).withMessage("兌換點數 0～1000（0＝不能兌換）"),
  body("stock").isInt({ min: 0, max: 99999 }).withMessage("請輸入庫存"),
  body("tag").optional().isIn([0, 1, 2]),
  body("intro").trim().isLength({ min: 10, max: 1000 }).withMessage("商品介紹至少 10 個字"),
  body("feats").optional().isArray({ max: 8 }), body("feats.*").isString().trim().isLength({ min: 1, max: 60 }),
  body("spec").optional().isObject(),
  body("colors").isArray({ min: 1, max: 8 }).withMessage("至少要有一個顏色"),
  body("colors.*.n").trim().isLength({ min: 1, max: 20 }).withMessage("請輸入顏色名稱"),
  body("colors.*.c").matches(/^#[0-9A-Fa-f]{6}$/).withMessage("色碼格式為 #RRGGBB"),
  body("colors.*.img").isString().matches(/^(\/api\/uploads\/\d+|[A-Za-z0-9_-]{1,40})$/).withMessage("請選擇商品照片"),
  body("sizes").isArray({ min: 1, max: 8 }).withMessage("至少要有一個規格"), body("sizes.*").isString().trim().isLength({ min: 1, max: 20 }),
  validate,
];
async function saveProductParts(conn, pid, b) {
  await conn.execute("DELETE FROM product_color WHERE product_id=?", [pid]);
  for (const [i, c] of b.colors.entries()) await conn.execute("INSERT INTO product_color (product_id, color, hex, img, sort) VALUES (?, ?, ?, ?, ?)", [pid, c.n.trim(), c.c, c.img, i]);
  await conn.execute("DELETE FROM product_size WHERE product_id=?", [pid]);
  for (const [i, s] of b.sizes.entries()) await conn.execute("INSERT INTO product_size (product_id, size, sort) VALUES (?, ?, ?)", [pid, s.trim(), i]);
}
const specOf = (b) => JSON.stringify(Object.fromEntries(Object.entries(b.spec || {}).slice(0, 8).map(([k, v]) => [String(k).slice(0, 12), String(v).slice(0, 40)])));

router.post("/products", ...productRules, async (req, res) => {
  const b = req.body;
  const id = await transaction(async (conn) => {
    const [r] = await conn.execute(
      `INSERT INTO product (sandbox_id, category_id, product_name, product_tag, product_price, product_price_old, product_point, product_intro, product_feats, product_spec, product_stock)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.sandbox.id, b.catId, b.name, b.tag || 0, b.price, b.old || 0, b.pts, b.intro, JSON.stringify(b.feats || []), specOf(b), b.stock]);
    await saveProductParts(conn, r.insertId, b);
    return r.insertId;
  });
  await logAct(req, asAdmin(req), "product.create", b.name, `NT$${b.price}・${b.pts} 點兌換・庫存 ${b.stock}`);
  res.json({ id, message: "商品已上架" });
});

router.put("/products/:id", ...productRules, async (req, res) => {
  const p = await visibleProduct(req, req.params.id);
  const b = req.body;
  const id = await transaction(async (conn) => {
    const pid = await ensureProductCopy(conn, req.sandbox.id, p.Pid);
    await conn.execute(
      `UPDATE product SET category_id=?, product_name=?, product_tag=?, product_price=?, product_price_old=?, product_point=?, product_intro=?, product_feats=?, product_spec=?, product_stock=? WHERE Pid=?`,
      [b.catId, b.name, b.tag ?? p.product_tag, b.price, b.old || 0, b.pts, b.intro, JSON.stringify(b.feats || []), specOf(b), b.stock, pid]);
    await saveProductParts(conn, pid, b);
    return pid;
  });
  await logAct(req, asAdmin(req), "product.update", b.name, `NT$${b.price}・${b.pts} 點兌換・庫存 ${b.stock}`);
  res.json({ ok: true, id, message: "商品已更新" });
});

router.patch("/products/:id", body("tag").optional().isIn([0, 1, 2]), body("valid").optional().isIn([0, 1]), validate, async (req, res) => {
  const p = await visibleProduct(req, req.params.id);
  const id = await transaction(async (conn) => {
    const pid = await ensureProductCopy(conn, req.sandbox.id, p.Pid);
    if (req.body.tag !== undefined) await conn.execute("UPDATE product SET product_tag=? WHERE Pid=?", [req.body.tag, pid]);
    if (req.body.valid !== undefined) await conn.execute("UPDATE product SET valid=? WHERE Pid=?", [req.body.valid, pid]);
    return pid;
  });
  if (req.body.tag !== undefined) await logAct(req, asAdmin(req), "product.tag", p.product_name, `標籤設為「${TAGS[req.body.tag] || "無"}」`);
  if (req.body.valid !== undefined) await logAct(req, asAdmin(req), req.body.valid ? "product.list" : "product.unlist", p.product_name);
  res.json({ ok: true, id });
});

// ---------------- 訂位（平台歷史＋這個沙盒）

/** 期間篩選：近 3／6 個月、今年、去年 → [起, 迄]（YYYY-MM-DD，沒有就是 null） */
function rangeOf(r) {
  const t = today(), y = Number(t.slice(0, 4));
  if (r === "3m") return [dateAdd(-91), null];
  if (r === "6m") return [dateAdd(-183), null];
  if (r === "year") return [`${y}-01-01`, `${y}-12-31`];
  if (r === "lastyear") return [`${y - 1}-01-01`, `${y - 1}-12-31`];
  return [null, null];
}

router.get("/bookings", async (req, res) => {
  const sbx = req.sandbox.id, where = ["(o.sandbox_id IS NULL OR o.sandbox_id=?)"], params = [sbx];
  if (req.query.q) { where.push("(o.order_no LIKE ? OR o.contact_name LIKE ? OR c.camp_name LIKE ?)"); params.push(like(req.query.q), like(req.query.q), like(req.query.q)); }
  const [from, to] = rangeOf(req.query.range);
  if (from) { where.push("o.orderdate_start >= ?"); params.push(from); }
  if (to) { where.push("o.orderdate_start <= ?"); params.push(to); }
  const ST = {
    upcoming: "o.orderstatus_id IN (6, 7) AND o.orderdate_end >= CURDATE()",
    done: "(o.orderstatus_id=8 OR (o.orderstatus_id=6 AND o.orderdate_end < CURDATE()))",
    cancel: "o.orderstatus_id=3",
    recycle: "o.recycle_status='pending'",
  };
  // 各分頁筆數（套用目前的搜尋與期間）
  const W0 = where.join(" AND ");
  const [[cn]] = await connection.query(`SELECT COUNT(*) AS \`all\`, ${Object.entries(ST).map(([k, v]) => `SUM(CASE WHEN ${v} THEN 1 ELSE 0 END) AS ${k}`).join(", ")} FROM camp_order o JOIN camp c ON c.Cid=o.camp_id WHERE ${W0}`, params);
  const counts = Object.fromEntries(Object.entries(cn).map(([k, v]) => [k === "all" ? "" : k, Number(v || 0)]));
  const st = String(req.query.st || "");
  if (ST[st]) where.push(ST[st]);
  const W = where.join(" AND ");
  const [[{ n }]] = await connection.query(`SELECT COUNT(*) AS n FROM camp_order o JOIN camp c ON c.Cid=o.camp_id WHERE ${W}`, params);
  const { page, pages, offset } = pageOf(req, n, 20);
  const [rows] = await connection.query(
    `SELECT o.order_no AS no, o.orderstatus_id, o.orderdate_start, o.orderdate_end, o.total, o.contact_name AS guest, o.contact_phone AS phone, o.created_time AS created,
       o.recycle_status, o.recycle_points, o.coupon, c.camp_name AS camp, o.sandbox_id IS NULL AS history
     FROM camp_order o JOIN camp c ON c.Cid=o.camp_id WHERE ${W} ORDER BY o.created_time DESC, o.id DESC LIMIT ? OFFSET ?`, [...params, 20, offset]);
  res.json({
    total: n, page, pages, counts,
    data: rows.map((o) => ({ no: o.no, camp: o.camp, guest: o.guest, phone: maskPhone(o.phone), inD: o.orderdate_start, outD: o.orderdate_end, total: o.total, created: o.created, coupon: o.coupon,
      st: bookingState(o), recycle: o.recycle_status === "approved" ? `已核發 ${o.recycle_points} 點` : o.recycle_status === "pending" ? "待審核" : o.recycle_status === "rejected" ? "已退回" : "—", history: !!Number(o.history) })),
  });
});

// ---------------- 商品訂單（出貨狀態）
router.get("/orders", async (req, res) => {
  const sbx = req.sandbox.id, where = ["u.sandbox_id=?"], params = [sbx];
  if (req.query.q) {
    where.push("(o.order_no LIKE ? OR u.name LIKE ? OR EXISTS (SELECT 1 FROM product_orderdet d JOIN product p ON p.Pid=d.product_id WHERE d.product_orderid=o.id AND p.product_name LIKE ?))");
    params.push(like(req.query.q), like(req.query.q), like(req.query.q));
  }
  const [from, to] = rangeOf(req.query.range);
  if (from) { where.push("o.created_time >= ?"); params.push(from + " 00:00:00"); }
  if (to) { where.push("o.created_time <= ?"); params.push(to + " 23:59:59"); }
  const ST = { unpaid: 1, ship: 6, shipped: 5, done: 8, cancel: 3 };
  const [cnt] = await connection.query(`SELECT o.orderstatus_id AS s, COUNT(*) AS n FROM product_order o JOIN user u ON u.id=o.user_id WHERE ${where.join(" AND ")} GROUP BY o.orderstatus_id`, params);
  const counts = { "": cnt.reduce((a, r) => a + Number(r.n), 0) };
  for (const [k, v] of Object.entries(ST)) counts[k] = Number((cnt.find((r) => Number(r.s) === v) || {}).n || 0);
  const st = String(req.query.st || "");
  if (ST[st]) { where.push("o.orderstatus_id=?"); params.push(ST[st]); }
  const W = where.join(" AND ");
  const [[{ n }]] = await connection.query(`SELECT COUNT(*) AS n FROM product_order o JOIN user u ON u.id=o.user_id WHERE ${W}`, params);
  const { page, pages, offset } = pageOf(req, n, 20);
  const [rows] = await connection.query(
    `SELECT o.id, o.order_no AS no, o.orderstatus_id AS sid, o.total, o.points_used AS pts, o.fare, o.ship_method AS ship, o.pay_method AS pay, o.receiver, o.receiver_phone AS phone,
       o.receiver_address AS address, o.created_time AS created, u.name AS member, u.user_name AS email
     FROM product_order o JOIN user u ON u.id=o.user_id WHERE ${W} ORDER BY o.created_time DESC, o.id DESC LIMIT ? OFFSET ?`, [...params, 20, offset]);
  const ids = rows.map((r) => r.id).concat(0);
  const [items] = await connection.query(
    "SELECT d.product_orderid AS oid, p.product_name AS name, d.color, d.size, d.quantity AS qty, d.price, d.redeem_points AS pts FROM product_orderdet d JOIN product p ON p.Pid=d.product_id WHERE d.product_orderid IN (?) ORDER BY d.id", [ids]);
  res.json({ total: n, page, pages, counts, data: rows.map(({ id, sid, ...o }) => ({ ...o, phone: maskPhone(o.phone), st: ORDER_TEXT[sid] || "處理中", sid, items: items.filter((i) => i.oid === id).map(({ oid, ...i }) => i) })) });
});

router.patch("/orders/:no", body("status").isIn([5, 8]).withMessage("狀態不正確"), validate, async (req, res) => {
  const [[o]] = await connection.query(
    "SELECT o.id, o.order_no, o.orderstatus_id, o.ship_method FROM product_order o JOIN user u ON u.id=o.user_id WHERE u.sandbox_id=? AND o.order_no=?", [req.sandbox.id, String(req.params.no).slice(0, 20)]);
  if (!o) throw new HttpError(404, "找不到這筆訂單", "NOT_FOUND");
  const next = req.body.status;
  if ((next === 5 && o.orderstatus_id !== 6) || (next === 8 && o.orderstatus_id !== 5)) throw new HttpError(422, next === 5 ? "只有待出貨的訂單可以出貨" : "出貨後才能標記完成", "BAD_STATE");
  await connection.execute("UPDATE product_order SET orderstatus_id=? WHERE id=?", [next, o.id]);
  await logAct(req, asAdmin(req), next === 5 ? "order.ship" : "order.complete", o.order_no, next === 5 ? `${o.ship_method}出貨` : "會員已收貨");
  res.json({ ok: true, st: ORDER_TEXT[next], message: next === 5 ? "已標記出貨，會員會看到「已出貨」" : "訂單已完成" });
});

// ---------------- 會員
router.get("/members", async (req, res) => {
  const sbx = req.sandbox.id, where = ["(u.sandbox_id IS NULL OR u.sandbox_id=?)"], params = [sbx];
  if (req.query.q) { where.push("(u.name LIKE ? OR u.user_name LIKE ? OR u.phone LIKE ?)"); params.push(like(req.query.q), like(req.query.q), like(req.query.q)); }
  if (req.query.scope === "sandbox") where.push("u.sandbox_id IS NOT NULL");
  const W = where.join(" AND ");
  const [[{ n }]] = await connection.query(`SELECT COUNT(*) AS n FROM user u WHERE ${W}`, params);
  const { page, pages, offset } = pageOf(req, n, 20);
  const [rows] = await connection.query(
    `SELECT u.id, u.name, u.user_name AS email, u.phone, u.level, u.point, u.acc_total AS total, u.created_time AS created, u.provider, u.sandbox_id IS NOT NULL AS editable,
       (u.locked_until IS NOT NULL AND u.locked_until > NOW()) AS locked,
       (SELECT COUNT(*) FROM camp_order o WHERE o.user_id=u.id AND o.orderstatus_id<>3) AS bookings
     FROM user u WHERE ${W} ORDER BY u.sandbox_id IS NULL, u.created_time DESC LIMIT ? OFFSET ?`, [...params, 20, offset]);
  res.json({ total: n, page, pages, data: rows.map((u) => ({ ...u, phone: maskPhone(u.phone), editable: !!Number(u.editable), locked: !!Number(u.locked), bookings: Number(u.bookings) })) });
});

async function visibleMember(req, id) {
  const [[u]] = await connection.query("SELECT * FROM user WHERE id=? AND (sandbox_id IS NULL OR sandbox_id=?)", [asInt(id) || 0, req.sandbox.id]);
  if (!u) throw new HttpError(404, "找不到這位會員", "NOT_FOUND");
  return u;
}

router.get("/members/:id", async (req, res) => {
  const u = await visibleMember(req, req.params.id);
  const [log] = await connection.query("SELECT points AS v, note AS t, created_time AS d FROM point_log WHERE user_id=? ORDER BY created_time DESC, id DESC LIMIT 30", [u.id]);
  const [bk] = await connection.query(
    "SELECT o.order_no AS no, c.camp_name AS camp, o.orderdate_start AS inD, o.total, o.orderstatus_id, o.orderdate_end FROM camp_order o JOIN camp c ON c.Cid=o.camp_id WHERE o.user_id=? ORDER BY o.orderdate_start DESC LIMIT 10", [u.id]);
  const [po] = await connection.query("SELECT order_no AS no, total, points_used AS pts, orderstatus_id AS sid, created_time AS created FROM product_order WHERE user_id=? ORDER BY created_time DESC LIMIT 10", [u.id]);
  res.json({
    id: u.id, name: u.name, email: u.user_name, phone: maskPhone(u.phone), level: u.level, point: u.point, total: u.acc_total, created: u.created_time, provider: u.provider,
    editable: u.sandbox_id === req.sandbox.id, locked: !!(u.locked_until && new Date(u.locked_until.replace(" ", "T") + "+08:00") > new Date()),
    log, bookings: bk.map((o) => ({ no: o.no, camp: o.camp, inD: o.inD, total: o.total, st: bookingState(o) })), orders: po.map((o) => ({ ...o, st: ORDER_TEXT[o.sid] || "處理中" })),
  });
});

function editableMember(req, u) {
  if (u.sandbox_id !== req.sandbox.id) throw new HttpError(422, "平台既有會員在示範環境中是唯讀的，可以對這個示範環境的會員操作", "READ_ONLY");
}

router.post("/members/:id/points",
  body("points").isInt({ min: -500, max: 500 }).custom((v) => Number(v) !== 0).withMessage("請輸入 -500～500 的點數（不能是 0）"),
  body("note").trim().isLength({ min: 2, max: 40 }).withMessage("請填寫調整原因（2～40 字）"),
  validate,
  async (req, res) => {
    const u = await visibleMember(req, req.params.id);
    editableMember(req, u);
    const v = Number(req.body.points);
    if (u.point + v < 0) throw new HttpError(422, `會員目前只有 ${u.point} 點，扣點後不能小於 0`, "NO_POINTS");
    await transaction((conn) => addPoints(conn, u.id, v, `平台調整・${req.body.note}`));
    await logAct(req, asAdmin(req), "points.adjust", u.name, `${v > 0 ? "+" : ""}${v} 點・${req.body.note}`);
    res.json({ ok: true, point: u.point + v, message: `已${v > 0 ? "補發" : "扣除"} ${Math.abs(v)} 點` });
  });

router.post("/members/:id/unlock", async (req, res) => {
  const u = await visibleMember(req, req.params.id);
  editableMember(req, u);
  await connection.execute("UPDATE user SET failed_login=0, locked_until=NULL WHERE id=?", [u.id]);
  await logAct(req, asAdmin(req), "member.unlock", u.name, "解除密碼錯誤鎖定");
  res.json({ ok: true, message: "已解除鎖定" });
});

// ---------------- 營主
router.get("/owners", async (req, res) => {
  const sbx = req.sandbox.id;
  const [rows] = await connection.query(
    "SELECT id, name, company_name AS company, email, phone, tax_id AS tax, created_time AS created FROM camp_owner WHERE sandbox_id=? ORDER BY created_time", [sbx]);
  const [camps] = await connection.query("SELECT Cid AS id, campowner_id AS owner, camp_name AS name, valid FROM camp WHERE sandbox_id=? AND campowner_id IS NOT NULL ORDER BY Cid", [sbx]);
  res.json(rows.map((o) => ({ ...o, phone: maskPhone(o.phone), camps: camps.filter((c) => c.owner === o.id).map((c) => ({ id: c.id, name: c.name, st: VALID_TEXT[c.valid] })) })));
});

// ---------------- 優惠代碼
router.get("/promos", async (req, res) => {
  const sbx = req.sandbox.id;
  const [rows] = await connection.query(
    `SELECT p.id, p.code, p.name, p.discount, p.min_spend AS min, p.scope, p.days_valid AS days, p.valid, p.created_time AS created,
       (SELECT COUNT(*) FROM coupon cp JOIN user u ON u.id=cp.user_id WHERE cp.promo_code=p.code AND u.sandbox_id=?) AS claimed,
       (SELECT COUNT(*) FROM coupon cp JOIN user u ON u.id=cp.user_id WHERE cp.promo_code=p.code AND u.sandbox_id=? AND cp.status=0) AS used
     FROM promo_code p WHERE (p.sandbox_id IS NULL AND NOT EXISTS (SELECT 1 FROM promo_code s WHERE s.sandbox_id=? AND s.code=p.code)) OR p.sandbox_id=? ORDER BY p.valid DESC, p.id`, [sbx, sbx, sbx, sbx]);
  res.json(rows.map((r) => ({ ...r, claimed: Number(r.claimed), used: Number(r.used) })));
});

router.post("/promos",
  body("code").trim().toUpperCase().matches(/^[A-Z0-9]{3,20}$/).withMessage("代碼為 3～20 個英文或數字"),
  body("name").trim().isLength({ min: 2, max: 30 }).withMessage("請輸入優惠名稱"),
  body("discount").isInt({ min: 10, max: 5000 }).withMessage("折抵金額 10～5000"),
  body("min").isInt({ min: 0, max: 50000 }).withMessage("請輸入最低消費（沒有就填 0）"),
  body("scope").isIn(["訂營", "商城", "全站"]).withMessage("請選擇適用範圍"),
  body("days").isInt({ min: 1, max: 365 }).withMessage("有效天數 1～365"),
  validate,
  async (req, res) => {
    const b = req.body, sbx = req.sandbox.id;
    if (Number(b.min) && Number(b.discount) >= Number(b.min)) throw new HttpError(422, "折抵金額要小於最低消費", "BAD_PROMO");
    const [[dup]] = await connection.query("SELECT COUNT(*) AS n FROM promo_code WHERE code=? AND (sandbox_id IS NULL OR sandbox_id=?)", [b.code, sbx]);
    if (dup.n || ["WELCOME100", "GREEN100", "CAMP500", "SPRING200"].includes(b.code)) throw new HttpError(409, "這個代碼已經存在", "DUP");
    await connection.execute("INSERT INTO promo_code (sandbox_id, code, name, discount, min_spend, scope, days_valid) VALUES (?, ?, ?, ?, ?, ?, ?)", [sbx, b.code, b.name, b.discount, b.min, b.scope, b.days]);
    await logAct(req, asAdmin(req), "promo.create", b.code, `${b.name}・折 NT$${b.discount}${Number(b.min) ? `・滿 ${b.min}` : ""}・${b.scope}`);
    res.json({ ok: true, message: `已建立優惠代碼 ${b.code}，會員可以在「優惠券」輸入領取` });
  });

router.patch("/promos/:id", body("valid").isIn([0, 1]), validate, async (req, res) => {
  const sbx = req.sandbox.id;
  const [[p]] = await connection.query("SELECT * FROM promo_code WHERE id=? AND (sandbox_id IS NULL OR sandbox_id=?)", [asInt(req.params.id) || 0, sbx]);
  if (!p) throw new HttpError(404, "找不到這個代碼", "NOT_FOUND");
  if (p.sandbox_id) await connection.execute("UPDATE promo_code SET valid=? WHERE id=?", [req.body.valid, p.id]);
  else await connection.execute("INSERT INTO promo_code (sandbox_id, code, name, discount, min_spend, scope, days_valid, valid) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [sbx, p.code, p.name, p.discount, p.min_spend, p.scope, p.days_valid, req.body.valid]);
  await logAct(req, asAdmin(req), "promo.toggle", p.code, req.body.valid ? "啟用" : "停用（已領取的不受影響）");
  res.json({ ok: true });
});

// ---------------- 加購活動
router.get("/acts", async (req, res) => {
  const sbx = req.sandbox.id;
  const [rows] = await connection.query(
    `SELECT a.id, a.name, a.price, a.unit, a.when_text AS \`when\`, a.pic AS img, a.eco, a.valid, c.camp_name AS camp, c.valid AS campValid,
       (SELECT COALESCE(SUM(d.quantity), 0) FROM add_act_orderdet d JOIN camp_order o ON o.id=d.activity_order_id WHERE d.activity_id IN (a.id, COALESCE(a.base_aid, 0)) AND o.sandbox_id=? AND o.orderstatus_id<>3) AS sold
     FROM add_act_intro a ${ACT_CAMP} WHERE ${AVIS} ORDER BY a.eco DESC, COALESCE(a.base_aid, a.id)`, [sbx, sbx, sbx, sbx]);
  res.json(rows.map((a) => ({ ...a, eco: !!a.eco, camp: a.camp || "全台合作營地", sold: Number(a.sold) })));
});

router.patch("/acts/:id", body("valid").isIn([0, 1]), validate, async (req, res) => {
  const sbx = req.sandbox.id;
  const [[a]] = await connection.query(`SELECT a.* FROM add_act_intro a WHERE a.id=? AND ${AVIS}`, [asInt(req.params.id) || 0, sbx, sbx]);
  if (!a) throw new HttpError(404, "找不到這個活動", "NOT_FOUND");
  if (a.eco && !req.body.valid) throw new HttpError(422, "環保回收集點是平台的常態活動，不能下架", "CORE");
  await transaction(async (conn) => {
    const id = await ensureActCopy(conn, sbx, a.id);
    await conn.execute("UPDATE add_act_intro SET valid=? WHERE id=?", [req.body.valid, id]);
  });
  await logAct(req, asAdmin(req), req.body.valid ? "act.list" : "act.unlist", a.name, "平台調整");
  res.json({ ok: true });
});

// ---------------- 評價
router.get("/reviews", async (req, res) => {
  const sbx = req.sandbox.id, kind = req.query.kind === "product" ? "product" : "camp";
  const T = kind === "camp"
    ? { t: "camp_rate", fk: "camp_id", star: "camp_stars", text: "camp_comment", time: "created_time", join: "JOIN camp x ON x.Cid=r.camp_id", name: "x.camp_name" }
    : { t: "product_rate", fk: "product_id", star: "product_stars", text: "product_comment", time: "comment_time", join: "JOIN product x ON x.Pid=r.product_id", name: "x.product_name" };
  const where = [`r.valid=1`, `(r.user_id IS NULL OR u.sandbox_id=?)`], params = [sbx];
  if (req.query.q) { where.push(`(${T.name} LIKE ? OR r.${T.text} LIKE ?)`); params.push(like(req.query.q), like(req.query.q)); }
  if (req.query.stars) { where.push(`r.${T.star}<=?`); params.push(Number(req.query.stars) || 5); }
  if (req.query.hidden === "1") { where.push(`EXISTS (SELECT 1 FROM review_hidden h WHERE h.sandbox_id=? AND h.kind=? AND h.review_id=r.id)`); params.push(sbx, kind); }
  const W = where.join(" AND ");
  const FROM = `FROM ${T.t} r LEFT JOIN user u ON u.id=r.user_id ${T.join}`;
  const [[{ n }]] = await connection.query(`SELECT COUNT(*) AS n ${FROM} WHERE ${W}`, params);
  const { page, pages, offset } = pageOf(req, n, 20);
  const [rows] = await connection.query(
    `SELECT r.id, r.${T.star} AS s, r.${T.text} AS t, r.${T.time} AS d, COALESCE(u.name, r.reviewer_name) AS u, ${T.name} AS target, u.sandbox_id IS NOT NULL AS mine,
       EXISTS (SELECT 1 FROM review_hidden h WHERE h.sandbox_id=? AND h.kind=? AND h.review_id=r.id) AS hidden
     ${FROM} WHERE ${W} ORDER BY r.${T.time} DESC, r.id DESC LIMIT ? OFFSET ?`, [sbx, kind, ...params, 20, offset]);
  res.json({ total: n, page, pages, data: rows.map((r) => ({ ...r, hidden: !!Number(r.hidden), mine: !!Number(r.mine) })) });
});

router.post("/reviews/:kind/:id", body("hidden").isBoolean(), validate, async (req, res) => {
  const sbx = req.sandbox.id, kind = req.params.kind === "product" ? "product" : "camp", id = asInt(req.params.id) || 0;
  const t = kind === "camp" ? "camp_rate" : "product_rate";
  const [[r]] = await connection.query(`SELECT r.id, r.${kind}_comment AS t FROM ${t} r LEFT JOIN user u ON u.id=r.user_id WHERE r.id=? AND (r.user_id IS NULL OR u.sandbox_id=?)`, [id, sbx]);
  if (!r) throw new HttpError(404, "找不到這則評價", "NOT_FOUND");
  if (req.body.hidden) await connection.execute("INSERT IGNORE INTO review_hidden (sandbox_id, kind, review_id) VALUES (?, ?, ?)", [sbx, kind, id]);
  else await connection.execute("DELETE FROM review_hidden WHERE sandbox_id=? AND kind=? AND review_id=?", [sbx, kind, id]);
  await logAct(req, asAdmin(req), req.body.hidden ? "review.hide" : "review.show", `${kind === "camp" ? "營地" : "商品"}評價 #${id}`, String(r.t).slice(0, 40));
  res.json({ ok: true, message: req.body.hidden ? "已隱藏，前台的則數與平均分數已重算" : "已恢復顯示" });
});

// ---------------- 客服訊息
router.get("/messages", async (req, res) => {
  const [rows] = await connection.query("SELECT id, type, name, email, message, handled, created_time AS created FROM contact_message WHERE sandbox_id=? ORDER BY handled, created_time DESC", [req.sandbox.id]);
  res.json(rows.map((m) => ({ ...m, handled: !!m.handled })));
});

router.patch("/messages/:id", body("handled").isBoolean(), validate, async (req, res) => {
  const [[m]] = await connection.query("SELECT id, type, name FROM contact_message WHERE id=? AND sandbox_id=?", [asInt(req.params.id) || 0, req.sandbox.id]);
  if (!m) throw new HttpError(404, "找不到這則訊息", "NOT_FOUND");
  await connection.execute("UPDATE contact_message SET handled=? WHERE id=?", [req.body.handled ? 1 : 0, m.id]);
  await logAct(req, asAdmin(req), "message.handle", `${m.type}・${m.name}`, req.body.handled ? "標記已處理" : "改回未處理");
  res.json({ ok: true });
});

// ---------------- 操作紀錄：?role=member|owner|admin&cat=上架|下單|回收點數|帳號|其他&action=&from=&to=&q=&page=
router.get("/logs", async (req, res) => {
  const sbx = req.sandbox.id, where = ["sandbox_id=?"], params = [sbx];
  if (["member", "owner", "admin"].includes(req.query.role)) { where.push("role=?"); params.push(req.query.role); }
  const cat = String(req.query.cat || "");
  const acts = Object.entries(ACTIONS).filter(([, v]) => v[1] === cat).map(([k]) => k);
  if (cat && acts.length) { where.push("action IN (?)"); params.push(acts); }
  if (req.query.action && ACTIONS[req.query.action]) { where.push("action=?"); params.push(req.query.action); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.from || "")) { where.push("created_time >= ?"); params.push(req.query.from + " 00:00:00"); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.to || "")) { where.push("created_time <= ?"); params.push(req.query.to + " 23:59:59"); }
  if (req.query.q) { where.push("(actor_name LIKE ? OR target LIKE ? OR detail LIKE ?)"); params.push(like(req.query.q), like(req.query.q), like(req.query.q)); }
  const W = where.join(" AND ");
  const [[{ n }]] = await connection.query(`SELECT COUNT(*) AS n FROM activity_log WHERE ${W}`, params);
  const { page, pages, offset } = pageOf(req, n, 25);
  const [rows] = await connection.query(`SELECT id, role, actor_name AS who, action, target, detail, created_time AS at FROM activity_log WHERE ${W} ORDER BY created_time DESC, id DESC LIMIT ? OFFSET ?`, [...params, 25, offset]);
  res.json({
    total: n, page, pages,
    data: rows.map((l) => ({ ...l, label: (ACTIONS[l.action] || [l.action])[0], cat: (ACTIONS[l.action] || [null, "其他"])[1] })),
    actions: Object.entries(ACTIONS).map(([k, [label, c]]) => ({ k, label, cat: c })),
  });
});

module.exports = router;
