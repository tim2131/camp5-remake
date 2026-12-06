// 營主中心（原本 Camp-be-center：CampRouter、AddTent）
// 營主只能看到、修改自己的營地與訂單；所有 SQL 都用參數化查詢（原本有幾處用字串組 SQL）
const express = require("express");
const router = express.Router();
const multer = require("multer");
const connection = require("../utils/db");
const { transaction } = require("../utils/db");
const { body } = require("express-validator");
const validate = require("../middlewares/validate");
const { checkCampLogin } = require("../middlewares/auth");
const { uploadLimiter } = require("../middlewares/rateLimit");
const { HttpError, asInt } = require("../utils/errors");
const { today, dateAdd, maskName, maskPhone } = require("../utils/format");
const { addPoints } = require("./member");
const { logAct, asOwner } = require("../services/log");
const { AVIS } = require("../services/camps");

router.use(checkCampLogin);

/** 營主擁有的營地條件：自己建立的、或示範營主對應的原始營地在這個沙盒的複製版本 */
const OWN = "c.campowner_id=? AND c.sandbox_id=?";
const ownParams = (req) => [req.campmember.id, req.sandbox.id];
const VALID_TEXT = { 0: "已下架", 1: "上架中", 2: "審核中", 3: "已退回", 4: "平台停權" };

async function myCamp(req, id) {
  const cid = asInt(id);
  const [rows] = await connection.execute(
    `SELECT c.*, p.img1, p.img2, p.img3, p.img4, p.img5, p.img6, p.img7, p.img8, cc.camp_county, ce.camp_item AS env FROM camp c
     LEFT JOIN camp_pic p ON p.camp_id=c.Cid JOIN camp_county cc ON cc.Yid=c.campcounty_id JOIN camp_cate1 ce ON ce.id=c.campcate1_id
     WHERE c.Cid=? AND ${OWN}`, [cid || 0, ...ownParams(req)]);
  if (!rows.length) throw new HttpError(404, "找不到這個營地", "NOT_FOUND");
  return rows[0];
}

/** 營主端訂單的狀態 */
function ownerState(o) {
  if (o.orderstatus_id === 1) return "待付款";
  if (o.orderstatus_id === 3) return "已取消";
  if (o.orderstatus_id === 8) return "已完成";
  if (o.orderstatus_id === 7) return o.orderdate_end === today() ? "今日退房" : "入住中";
  if (o.orderdate_start <= today() && o.orderdate_end >= today()) return "今日入住";
  if (o.orderdate_end < today()) return "已完成";
  return "已付款";
}
const recycleText = (o) => (o.recycle_status === "approved" ? `已核發 ${o.recycle_points} 點` : o.recycle_status === "pending" ? "待審核" : o.recycle_status === "rejected" ? "已退回" : "—");

const ORDER_SQL = `
  SELECT o.*, c.camp_name, COALESCE(u.name, o.contact_name) AS guest_name,
    (SELECT GROUP_CONCAT(CONCAT(t.name, ' × ', d.tent_qty) SEPARATOR '、') FROM camp_orderdet d JOIN tent t ON t.id=d.tent_id WHERE d.camporder_id=o.id) AS tents
  FROM camp_order o JOIN camp c ON c.Cid=o.camp_id LEFT JOIN user u ON u.id=o.user_id
  WHERE o.sandbox_id=? AND ${OWN}`;

const shapeOrder = (o) => ({
  no: o.order_no, campId: o.camp_id, campName: o.camp_name, guest: maskName(o.guest_name), phone: maskPhone(o.contact_phone), tents: o.tents || "",
  inD: o.orderdate_start, outD: o.orderdate_end, people: o.number_people, total: o.total, st: ownerState(o), recycle: recycleText(o),
  recycleStatus: o.recycle_status, items: o.recycle_items ? o.recycle_items.split("、") : [], points: o.recycle_points, note: o.recycle_note,
  created: o.created_time, isMember: !!o.user_id,
});

// 目前登入的營主（原本 /campmember）
router.get("/me", async (req, res) => {
  const [[m]] = await connection.execute("SELECT id, company_name, name, email, phone, address, tax_id, bank, created_time FROM camp_owner WHERE id=?", [req.campmember.id]);
  if (!m) throw new HttpError(401, "請重新登入", "NOT_LOGIN");
  res.json(m);
});

router.get("/dashboard", async (req, res) => {
  const [orders] = await connection.execute(ORDER_SQL + " ORDER BY o.orderdate_start", [req.sandbox.id, ...ownParams(req)]);
  const [camps] = await connection.execute(`SELECT c.Cid, c.valid FROM camp c WHERE ${OWN}`, ownParams(req));
  const shaped = orders.map(shapeOrder);
  const month = today().slice(0, 7);
  res.json({
    company: req.campmember.company_name,
    kpi: {
      today: shaped.filter((o) => o.inD === today() || o.st === "入住中" || o.st === "今日退房").length,
      pendingRecycle: shaped.filter((o) => o.recycleStatus === "pending").length,
      monthRevenue: orders.filter((o) => o.orderstatus_id !== 3 && o.orderstatus_id !== 1 && o.orderdate_start.startsWith(month)).reduce((s, o) => s + o.total, 0),
      camps: camps.filter((c) => c.valid === 1).length,
      issuedPoints: orders.filter((o) => o.recycle_status === "approved").reduce((s, o) => s + o.recycle_points, 0),
    },
    todo: shaped.filter((o) => o.recycleStatus === "pending" || o.st === "今日入住").slice(0, 5),
    upcoming: shaped.filter((o) => o.st === "已付款").slice(0, 5),
  });
});

// ---------------- 營地
router.get("/camps", async (req, res) => {
  const [rows] = await connection.execute(
    `SELECT c.Cid, c.base_cid, c.camp_name, c.camp_price, c.camp_add, c.valid, c.review_note, p.img1, cc.camp_county,
       (SELECT COUNT(*) FROM tent t WHERE t.camp_id=c.Cid AND t.valid=1) AS tents,
       (SELECT GROUP_CONCAT(DISTINCT tc.tent_item ORDER BY t.id SEPARATOR '、') FROM tent t JOIN tent_cate1 tc ON tc.id=t.tentcate_id WHERE t.camp_id=c.Cid AND t.valid=1) AS tent_names,
       (SELECT COUNT(*) FROM add_act_intro a WHERE a.camp_id=c.Cid AND a.sandbox_id=c.sandbox_id AND a.valid=1) AS acts,
       (SELECT COUNT(*) FROM camp_order o WHERE o.camp_id=c.Cid AND o.orderstatus_id<>3 AND o.orderdate_end>=?) AS upcoming, ce.camp_item AS env
     FROM camp c LEFT JOIN camp_pic p ON p.camp_id=c.Cid JOIN camp_county cc ON cc.Yid=c.campcounty_id JOIN camp_cate1 ce ON ce.id=c.campcate1_id WHERE ${OWN} ORDER BY c.valid=1 DESC, c.Cid`,
    [today(), ...ownParams(req)]);
  res.json(rows.map((c) => ({ id: c.Cid, name: c.camp_name, price: c.camp_price, addr: c.camp_add, county: c.camp_county, img: c.img1, st: VALID_TEXT[c.valid], valid: c.valid, reviewNote: c.review_note, tents: c.tents, upcoming: Number(c.upcoming), env: c.env, tentNames: String(c.tent_names || "").split("、").filter(Boolean), acts: Number(c.acts) })));
});

router.get("/camps/:id", async (req, res) => {
  const c = await myCamp(req, req.params.id);
  const [tents] = await connection.execute("SELECT t.id, t.name, t.tentcate_id AS type, t.price AS holiday, t.price_weekday AS weekday, t.quantity AS qty, t.number AS cap, t.img FROM tent t WHERE t.camp_id=? AND t.valid=1 ORDER BY t.id", [c.Cid]);
  const [[f]] = await connection.execute("SELECT food, car, ac, wifi, tel, people FROM camp_facility WHERE camp_id=?", [c.Cid]);
  const [acts] = await connection.query(
    `SELECT a.id, a.name, a.price, a.unit, a.intro, a.pic AS img, a.when_text AS \`when\`, a.pts_text AS pts, a.valid FROM add_act_intro a WHERE a.camp_id IN (?) AND ${AVIS} ORDER BY COALESCE(a.base_aid, a.id)`,
    [[c.Cid, c.base_cid || 0], req.sandbox.id, req.sandbox.id]);
  res.json({
    acts, reviewNote: c.review_note,
    id: c.Cid, name: c.camp_name, county: c.campcounty_id, env: c.campcate1_id, price: c.camp_price, old: c.camp_price_old, addr: c.camp_add,
    intro: c.camp_intro, intro2: c.camp_intro2, note: c.camp_note, alt: c.altitude, pet: !!c.pet, theme: c.theme, valid: c.valid, st: VALID_TEXT[c.valid],
    imgs: [c.img1, c.img2, c.img3, c.img4, c.img5, c.img6, c.img7, c.img8].filter(Boolean), tents, facility: f || {},
  });
});

const campRules = [
  body("name").trim().isLength({ min: 2, max: 40 }).withMessage("請輸入營地名稱（2～40 字）"),
  body("county").isInt({ min: 1 }).withMessage("請選擇縣市"),
  body("env").isInt({ min: 1 }).withMessage("請選擇環境特色"),
  body("addr").trim().isLength({ min: 5, max: 200 }).withMessage("請輸入完整地址"),
  body("price").isInt({ min: 100, max: 100000 }).withMessage("請輸入每晚最低價"),
  body("intro").trim().isLength({ min: 10, max: 1000 }).withMessage("營地介紹至少 10 個字"),
  body("intro2").optional().trim().isLength({ max: 1000 }).withMessage("回收與環保說明最多 1000 字"),
  body("note").optional().trim().isLength({ max: 1000 }).withMessage("入住須知最多 1000 字"),
  body("alt").optional({ values: "falsy" }).isInt({ min: 0, max: 4000 }).withMessage("海拔請輸入 0～4000 公尺"),
  body("pet").optional().isBoolean(),
  body("theme").optional().isIn(["", "寵物友善", "手作體驗", "主題活動"]).withMessage("請選擇主題"),
  body("imgs").optional().isArray({ max: 8 }).withMessage("最多 8 張照片"),
  body("imgs.*").isString().matches(/^(\/api\/uploads\/\d+|[A-Za-z0-9_-]{1,40})$/).withMessage("照片格式不正確"),
  body("tents").optional().isArray({ max: 10 }).withMessage("最多 10 種帳型"),
  body("tents.*.name").trim().isLength({ min: 1, max: 30 }).withMessage("請輸入帳型名稱"),
  body("tents.*.type").isInt({ min: 1 }).withMessage("請選擇帳型類型"),
  body("tents.*.holiday").isInt({ min: 0, max: 100000 }).withMessage("假日價格請輸入 0～100000"),
  body("tents.*.weekday").isInt({ min: 0, max: 100000 }).withMessage("平日價格請輸入 0～100000"),
  body("tents.*.qty").isInt({ min: 1, max: 50 }).withMessage("可預訂數量 1～50 帳"),
  body("tents.*.cap").trim().isLength({ min: 1, max: 20 }).withMessage("請選擇可入住人數"),
  body("facility").optional().isObject().withMessage("設施資料格式不正確"),
  validate,
];

async function saveTents(conn, cid, tents) {
  if (!tents) return;
  const [old] = await conn.execute("SELECT id FROM tent WHERE camp_id=?", [cid]);
  const keep = new Set();
  for (const t of tents) {
    const tid = asInt(t.id);
    if (tid && old.some((o) => o.id === tid)) {
      await conn.execute("UPDATE tent SET name=?, tentcate_id=?, price=?, price_weekday=?, quantity=?, number=?, valid=1 WHERE id=? AND camp_id=?",
        [t.name, t.type, t.holiday, t.weekday, t.qty, t.cap, tid, cid]);
      keep.add(tid);
    } else {
      await conn.execute("INSERT INTO tent (camp_id, tentcate_id, name, price, price_weekday, quantity, number, img, intro) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [cid, t.type, t.name, t.holiday, t.weekday, t.qty, t.cap, ["tent1", "tent2", "tent3", "tent4"][t.type % 4], `${t.name}，最多可住 ${t.cap}。`]);
    }
  }
  // 刪掉的帳型改成停用（已經有訂單的帳型不能直接刪）
  for (const o of old) if (!keep.has(o.id)) await conn.execute("UPDATE tent SET valid=0 WHERE id=?", [o.id]);
}

async function savePics(conn, cid, imgs) {
  if (!imgs) return;
  const v = imgs.concat(Array(8).fill("")).slice(0, 8);
  await conn.execute(
    "INSERT INTO camp_pic (camp_id, img1, img2, img3, img4, img5, img6, img7, img8) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE img1=VALUES(img1), img2=VALUES(img2), img3=VALUES(img3), img4=VALUES(img4), img5=VALUES(img5), img6=VALUES(img6), img7=VALUES(img7), img8=VALUES(img8)",
    [cid, ...v]);
}

async function saveFacility(conn, cid, f) {
  if (!f) return;
  const v = ["food", "car", "ac", "wifi", "tel", "people"].map((k) => String(f[k] || "").slice(0, 100));
  await conn.execute("INSERT INTO camp_facility (camp_id, food, car, ac, wifi, tel, people) VALUES (?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE food=VALUES(food), car=VALUES(car), ac=VALUES(ac), wifi=VALUES(wifi), tel=VALUES(tel), people=VALUES(people)", [cid, ...v]);
}

// 新增營地：送出後是「審核中」，平台審核通過才會出現在前台
router.post("/camps", ...campRules, async (req, res) => {
  const b = req.body;
  const [[county]] = await connection.execute("SELECT campregion_id FROM camp_county WHERE Yid=?", [b.county]);
  if (!county) throw new HttpError(422, "縣市不正確", "BAD_COUNTY");
  const id = await transaction(async (conn) => {
    const [r] = await conn.execute(
      `INSERT INTO camp (sandbox_id, campowner_id, campcate1_id, campregion_id, campcounty_id, camp_name, camp_price, camp_add, camp_intro, camp_intro2, camp_note, altitude, pet, theme, map_x, map_y, valid)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0.5, 0.5, 2)`,
      [req.sandbox.id, req.campmember.id, b.env, county.campregion_id, b.county, b.name, b.price, b.addr, b.intro, b.intro2 || "", b.note || "", b.alt || 0, b.pet ? 1 : 0, b.theme || ""]);
    await savePics(conn, r.insertId, b.imgs && b.imgs.length ? b.imgs : ["camp21w", "camp4"]);
    await saveTents(conn, r.insertId, b.tents || []);
    await saveFacility(conn, r.insertId, b.facility);
    return r.insertId;
  });
  await logAct(req, asOwner(req), "camp.create", b.name, `送出營地資料，等待審核（${(b.tents || []).length} 種帳型）`);
  res.json({ id, st: "審核中", message: "已送出審核，通過後就會上架" });
});

router.put("/camps/:id", ...campRules, async (req, res) => {
  const c = await myCamp(req, req.params.id);
  const b = req.body;
  const [[county]] = await connection.execute("SELECT campregion_id FROM camp_county WHERE Yid=?", [b.county]);
  if (!county) throw new HttpError(422, "縣市不正確", "BAD_COUNTY");
  if (c.valid === 4) throw new HttpError(422, "營地已被平台停權，請聯絡平台客服", "SUSPENDED");
  const resubmit = c.valid === 3; // 被退回的營地，修改後重新送審
  await transaction(async (conn) => {
    await conn.execute(
      "UPDATE camp SET camp_name=?, campcate1_id=?, campregion_id=?, campcounty_id=?, camp_price=?, camp_add=?, camp_intro=?, camp_intro2=?, camp_note=?, altitude=?, pet=?, theme=?" + (resubmit ? ", valid=2, review_note=''" : "") + " WHERE Cid=?",
      [b.name, b.env, county.campregion_id, b.county, b.price, b.addr, b.intro, b.intro2 || "", b.note || "", b.alt || 0, b.pet ? 1 : 0, b.theme || "", c.Cid]);
    await savePics(conn, c.Cid, b.imgs);
    await saveTents(conn, c.Cid, b.tents);
    await saveFacility(conn, c.Cid, b.facility);
  });
  await logAct(req, asOwner(req), "camp.update", b.name, resubmit ? "修改後重新送審" : "更新營地資料");
  res.json({ ok: true, message: resubmit ? "已修改並重新送出審核" : "營地資料已更新", st: resubmit ? "審核中" : VALID_TEXT[c.valid] });
});

// 上架／下架（審核中的不能自己上架）
router.patch("/camps/:id/status", body("valid").isIn([0, 1]), validate, async (req, res) => {
  const c = await myCamp(req, req.params.id);
  if (c.valid === 2) throw new HttpError(422, "審核中的營地，通過後才能上架", "IN_REVIEW");
  if (c.valid === 3) throw new HttpError(422, "營地被退回，請依退回原因修改後重新送審", "REJECTED");
  if (c.valid === 4) throw new HttpError(422, "營地已被平台停權，請聯絡平台客服", "SUSPENDED");
  await connection.execute("UPDATE camp SET valid=? WHERE Cid=?", [req.body.valid, c.Cid]);
  await logAct(req, asOwner(req), req.body.valid ? "camp.list" : "camp.unlist", c.camp_name);
  res.json({ ok: true, valid: req.body.valid, st: VALID_TEXT[req.body.valid] });
});

// ---------------- 上傳照片（存在資料庫，只接受 JPG／PNG／WebP，2MB 以內）
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => cb(null, ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)),
});
const MAGIC = { "image/jpeg": [0xff, 0xd8, 0xff], "image/png": [0x89, 0x50, 0x4e, 0x47], "image/webp": [0x52, 0x49, 0x46, 0x46] };
router.post("/upload", uploadLimiter, upload.single("file"), async (req, res) => {
  const f = req.file;
  // 不只看副檔名與 Content-Type，還要檢查檔案開頭的格式標記，避免把其他檔案偽裝成圖片
  if (!f || !MAGIC[f.mimetype] || !MAGIC[f.mimetype].every((b, i) => f.buffer[i] === b)) throw new HttpError(422, "請上傳 JPG、PNG 或 WebP 圖片", "BAD_FILE");
  const [[cnt]] = await connection.execute("SELECT COUNT(*) AS n FROM upload WHERE sandbox_id=?", [req.sandbox.id]);
  if (cnt.n >= 30) throw new HttpError(422, "示範環境最多上傳 30 張照片", "TOO_MANY");
  const [r] = await connection.execute("INSERT INTO upload (sandbox_id, owner_id, mime, data) VALUES (?, ?, ?, ?)", [req.sandbox.id, req.campmember.id, f.mimetype, f.buffer]);
  res.json({ url: `/api/uploads/${r.insertId}` });
});

// ---------------- 房況日曆
router.get("/calendar", async (req, res) => {
  const m = /^\d{4}-\d{2}$/.test(String(req.query.month)) ? String(req.query.month) : today().slice(0, 7);
  const first = m + "-01", next = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1)).toISOString().slice(0, 10);
  const cid = asInt(req.query.camp);
  const [camps] = await connection.execute(`SELECT c.Cid, c.camp_name FROM camp c WHERE ${OWN} AND c.valid NOT IN (2, 3) ORDER BY c.valid=1 DESC, c.Cid`, ownParams(req));
  const camp = camps.find((c) => c.Cid === cid) || camps[0];
  if (!camp) return res.json({ month: m, camps: [], days: {} });
  const [tents] = await connection.execute("SELECT id, name, quantity FROM tent WHERE camp_id=? AND valid=1", [camp.Cid]);
  const [orders] = await connection.execute(
    `SELECT o.order_no, o.orderdate_start AS s, o.orderdate_end AS e, d.tent_id, d.tent_qty AS q, COALESCE(u.name, o.contact_name) AS g FROM camp_order o
     JOIN camp_orderdet d ON d.camporder_id=o.id LEFT JOIN user u ON u.id=o.user_id
     WHERE o.camp_id=? AND o.orderstatus_id<>3 AND o.orderdate_start<? AND o.orderdate_end>?`, [camp.Cid, next, first]);
  const total = tents.reduce((s, t) => s + t.quantity, 0);
  const days = {};
  for (let t = new Date(first + "T00:00:00Z"); t.toISOString().slice(0, 10) < next; t = new Date(t.getTime() + 86400e3)) {
    const d = t.toISOString().slice(0, 10);
    const os = orders.filter((o) => o.s <= d && o.e > d);
    const booked = os.reduce((s, o) => s + o.q, 0);
    days[d] = { booked, total, checkin: orders.filter((o) => o.s === d).map((o) => maskName(o.g)) };
  }
  res.json({ month: m, camp: { id: camp.Cid, name: camp.camp_name }, camps: camps.map((c) => ({ id: c.Cid, name: c.camp_name })), days });
});

// ---------------- 訂單
router.get("/orders", async (req, res) => {
  const [rows] = await connection.execute(ORDER_SQL + " ORDER BY o.orderdate_start DESC", [req.sandbox.id, ...ownParams(req)]);
  res.json(rows.map(shapeOrder));
});

async function myOrder(req, conn = connection, lock = false) {
  const [rows] = await conn.execute(ORDER_SQL + " AND o.order_no=?" + (lock ? " FOR UPDATE" : ""), [req.sandbox.id, ...ownParams(req), String(req.params.no).slice(0, 20)]);
  if (!rows.length) throw new HttpError(404, "找不到這筆訂單", "NOT_FOUND");
  return rows[0];
}

router.get("/orders/:no", async (req, res) => {
  const o = await myOrder(req);
  const [acts] = await connection.execute("SELECT a.name, d.quantity AS qty, a.unit FROM add_act_orderdet d JOIN add_act_intro a ON a.id=d.activity_id WHERE d.activity_order_id=?", [o.id]);
  res.json({ ...shapeOrder(o), acts, pay: o.pay_method, contactEmail: o.contact_email ? o.contact_email.replace(/^(.).*(@.*)$/, "$1***$2") : "" });
});

// 辦理入住：旅客登記回收物，退房時審核
router.post("/orders/:no/checkin", body("items").optional().isArray({ max: 10 }), body("items.*").isString().trim().isLength({ min: 1, max: 30 }), validate, async (req, res) => {
  const o = await myOrder(req);
  if (o.orderstatus_id !== 6) throw new HttpError(422, "這筆訂單目前無法辦理入住", "BAD_STATE");
  if (o.orderdate_start > dateAdd(0)) throw new HttpError(422, "還沒到入住日，無法辦理入住", "TOO_EARLY");
  // 旅客登記的回收物（沒有回收物也可以入住，退房時直接完成）
  const items = (req.body.items || []).map((x) => String(x).trim()).filter(Boolean).join("、").slice(0, 500);
  await connection.execute("UPDATE camp_order SET orderstatus_id=7, recycle_status=?, recycle_items=? WHERE id=?", [items ? "pending" : "", items, o.id]);
  await logAct(req, asOwner(req), "recycle.checkin", o.order_no, `${maskName(o.guest_name)} 入住` + (items ? `，登記回收物：${items}` : "，未登記回收物"));
  res.json({ ok: true, message: items ? "已辦理入住，退房時可審核回收" : "已辦理入住（沒有登記回收物）" });
});

/** 訂位完成（退房）時發放加購活動的點數：活動標示「參加贈 N 點」才會自動發（其他說明文字只是說明） */
const ACT_PTS = /參加贈\s*(\d{1,2})\s*點/;
async function awardActPoints(conn, o) {
  if (!o.user_id) return 0;
  const [rows] = await conn.execute("SELECT a.name, a.pts_text FROM add_act_orderdet d JOIN add_act_intro a ON a.id=d.activity_id WHERE d.activity_order_id=? ORDER BY d.id", [o.id]);
  let sum = 0;
  for (const r of rows) {
    const m = ACT_PTS.exec(r.pts_text || "");
    if (!m || !+m[1]) continue;
    await addPoints(conn, o.user_id, +m[1], "參加活動・" + r.name);
    sum += +m[1];
  }
  return sum;
}
const actMsg = (n) => (n ? `，並發放活動點數 ${n} 點` : "");

// 退房：沒有登記回收物的訂位，退房後直接完成
router.post("/orders/:no/checkout", async (req, res) => {
  const r = await transaction(async (conn) => {
    const o = await myOrder(req, conn, true);
    if (o.orderstatus_id !== 7) throw new HttpError(422, "這筆訂單不是入住中", "BAD_STATE");
    if (o.recycle_status === "pending") throw new HttpError(422, "請先審核旅客的回收物", "NEED_REVIEW");
    await conn.execute("UPDATE camp_order SET orderstatus_id=8 WHERE id=?", [o.id]);
    return { o, act: await awardActPoints(conn, o) };
  });
  await logAct(req, asOwner(req), "recycle.checkin", r.o.order_no, `${maskName(r.o.guest_name)} 退房，訂位完成${actMsg(r.act)}`);
  res.json({ ok: true, message: "已辦理退房，訂位完成" + actMsg(r.act) });
});

// 審核回收：核發點數給會員（同一個沙盒的會員點數會即時增加）
router.post("/orders/:no/approve", body("points").isInt({ min: 5, max: 30 }).withMessage("點數為 5～30 點"), validate, async (req, res) => {
  const result = await transaction(async (conn) => {
    const o = await myOrder(req, conn, true);
    if (o.recycle_status !== "pending") throw new HttpError(422, "這筆訂單沒有待審核的回收", "BAD_STATE");
    await conn.execute("UPDATE camp_order SET orderstatus_id=8, recycle_status='approved', recycle_points=? WHERE id=?", [req.body.points, o.id]);
    if (o.user_id) await addPoints(conn, o.user_id, req.body.points, "回收審核通過・" + o.camp_name);
    return { guest: maskName(o.guest_name), act: await awardActPoints(conn, o) };
  });
  await logAct(req, asOwner(req), "recycle.approve", req.params.no, `核發 ${req.body.points} 點給${result.guest}${actMsg(result.act)}`);
  res.json({ ok: true, message: `已核發 ${req.body.points} 點給旅客 ${result.guest}${actMsg(result.act)}` });
});

router.post("/orders/:no/reject", body("reason").trim().isLength({ min: 1, max: 100 }).withMessage("請選擇退回原因"), validate, async (req, res) => {
  const r = await transaction(async (conn) => {
    const o = await myOrder(req, conn, true);
    if (o.recycle_status !== "pending") throw new HttpError(422, "這筆訂單沒有待審核的回收", "BAD_STATE");
    await conn.execute("UPDATE camp_order SET orderstatus_id=8, recycle_status='rejected', recycle_note=? WHERE id=?", [req.body.reason, o.id]);
    return { o, act: await awardActPoints(conn, o) };
  });
  await logAct(req, asOwner(req), "recycle.reject", r.o.order_no, `退回原因：${req.body.reason}${actMsg(r.act)}`);
  res.json({ ok: true, message: "已退回，旅客會收到通知" + actMsg(r.act) });
});

// ---------------- 加購活動（企劃書：營主可以把自己的營地連結環保活動）
const actRules = [
  body("name").trim().isLength({ min: 2, max: 30 }).withMessage("請輸入活動名稱（2～30 字）"),
  body("price").isInt({ min: 0, max: 20000 }).withMessage("請輸入費用（免費填 0）"),
  body("unit").isIn(["人", "組", "隻", "帳"]).withMessage("請選擇計價單位"),
  body("when").trim().isLength({ min: 1, max: 30 }).withMessage("請輸入活動時間，例如 12 月、每週六"),
  body("intro").trim().isLength({ min: 10, max: 300 }).withMessage("活動介紹 10～300 字"),
  body("pts").optional().trim().isLength({ max: 30 }),
  body("img").optional().isString().matches(/^(\/api\/uploads\/\d+|[A-Za-z0-9_-]{1,40})$/),
  validate,
];
async function myAct(req, conn, aid) {
  const [[a]] = await conn.query(
    `SELECT a.*, c.camp_name FROM add_act_intro a JOIN camp c ON c.Cid=a.camp_id WHERE a.id=? AND ${OWN}`, [asInt(aid) || 0, ...ownParams(req)]);
  if (!a) throw new HttpError(404, "找不到這個活動", "NOT_FOUND");
  return a;
}
router.post("/camps/:id/acts", ...actRules, async (req, res) => {
  const c = await myCamp(req, req.params.id);
  const b = req.body;
  const [r] = await connection.execute(
    "INSERT INTO add_act_intro (sandbox_id, price, intro, name, pic, unit, when_text, camp_id, pts_text) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [req.sandbox.id, b.price, b.intro, b.name, b.img || "xamsHandMade", b.unit, b.when, c.Cid, b.pts || ""]);
  await logAct(req, asOwner(req), "act.create", b.name, `${c.camp_name}・NT$${b.price}／${b.unit}`);
  res.json({ id: r.insertId, message: "活動已上架" });
});
router.put("/acts/:aid", ...actRules, async (req, res) => {
  const a = await myAct(req, connection, req.params.aid);
  const b = req.body;
  await connection.execute("UPDATE add_act_intro SET price=?, intro=?, name=?, pic=COALESCE(?, pic), unit=?, when_text=?, pts_text=? WHERE id=?",
    [b.price, b.intro, b.name, b.img || null, b.unit, b.when, b.pts || "", a.id]);
  await logAct(req, asOwner(req), "act.update", b.name, `${a.camp_name}・NT$${b.price}／${b.unit}`);
  res.json({ ok: true, message: "活動已更新" });
});
router.patch("/acts/:aid/status", body("valid").isIn([0, 1]), validate, async (req, res) => {
  const a = await myAct(req, connection, req.params.aid);
  await connection.execute("UPDATE add_act_intro SET valid=? WHERE id=?", [req.body.valid, a.id]);
  await logAct(req, asOwner(req), req.body.valid ? "act.list" : "act.unlist", a.name, a.camp_name);
  res.json({ ok: true, valid: req.body.valid });
});

// ---------------- 營主資料（原本 UPDATE camp_owner 用字串組 SQL，改成參數化）
router.put("/profile",
  body("company_name").trim().isLength({ min: 1, max: 60 }).withMessage("請輸入公司名稱"),
  body("name").trim().isLength({ min: 1, max: 30 }).withMessage("請輸入聯絡人"),
  body("phone").optional({ values: "falsy" }).trim().matches(/^0\d{1,3}-?\d{3,4}-?\d{3,4}$/).withMessage("電話格式不正確"),
  body("address").optional().trim().isLength({ max: 200 }),
  body("tax_id").optional({ values: "falsy" }).matches(/^\d{8}$/).withMessage("統一編號為 8 碼數字"),
  body("bank").optional().trim().isLength({ max: 60 }),
  validate,
  async (req, res) => {
    const b = req.body;
    await connection.execute("UPDATE camp_owner SET company_name=?, name=?, phone=?, address=?, tax_id=?, bank=? WHERE id=?",
      [b.company_name, b.name, b.phone || "", b.address || "", b.tax_id || "", b.bank || "", req.campmember.id]);
    req.session.campmember = { ...req.session.campmember, company_name: b.company_name, name: b.name };
    await logAct(req, asOwner(req), "profile.update", b.company_name, "更新營主資料");
    res.json({ ok: true, message: "資料已更新" });
  });

module.exports = router;
