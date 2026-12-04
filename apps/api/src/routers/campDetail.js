// 營地詳細、房況、收藏、評價、活動、訂位（原本 /api/camp/:campId、/api/tentcate/:campId、/api/map/:campId、/api/act/:campId 合併整理）
const express = require("express");
const router = express.Router();
const connection = require("../utils/db");
const { transaction } = require("../utils/db");
const { body } = require("express-validator");
const validate = require("../middlewares/validate");
const { checkLogin } = require("../middlewares/auth");
const { HttpError, asInt } = require("../utils/errors");
const { VISIBLE, CAMP_FIELDS, CAMP_JOINS, fieldParams, shapeCamp, findVisibleCamp } = require("../services/camps");
const { quote, ACTIVE } = require("../services/booking");
const { orderNo, today, maskName } = require("../utils/format");

const memberId = (req) => (req.session?.member?.sandbox === req.sandbox?.id ? req.session.member.id : 0);

async function campOr404(req) {
  const id = asInt(req.params.campId);
  if (!id) throw new HttpError(404, "找不到這個營地", "NOT_FOUND");
  // 營主可以預覽自己還沒上架的營地
  const own = req.session?.campmember?.sandbox === req.sandbox.id ? req.session.campmember : null;
  const camp = await findVisibleCamp(id, req.sandbox.id, memberId(req), { includeHidden: !!own });
  if (!camp || (camp.valid !== 1 && !(own && (camp.campowner_id === own.id || camp.campowner_id === own.base_id)))) throw new HttpError(404, "找不到這個營地", "NOT_FOUND");
  return camp;
}

/** 這個營地的評價：示範評價＋這個沙盒會員寫的評價 */
async function reviews(camp, sbx, page = 1) {
  const ids = [camp.Cid, camp.base_cid || 0];
  const [rows] = await connection.query(
    `SELECT r.id, r.camp_stars AS s, r.camp_comment AS t, DATE_FORMAT(r.created_time, '%Y/%m/%d') AS d, COALESCE(u.name, r.reviewer_name) AS u
     FROM camp_rate r LEFT JOIN user u ON u.id=r.user_id
     WHERE r.camp_id IN (?) AND r.valid=1 AND (r.user_id IS NULL OR u.sandbox_id=?) ORDER BY r.created_time DESC, r.id DESC`,
    [ids, sbx],
  );
  const per = 3, pages = Math.max(1, Math.ceil(rows.length / per));
  page = Math.max(1, Math.min(pages, page));
  const dist = [5, 4, 3, 2, 1].map((n) => rows.filter((r) => r.s === n).length); // 各星等則數（評價摘要的長條圖）
  return { page, pages, total: rows.length, dist, data: rows.slice((page - 1) * per, page * per).map((r) => ({ ...r, u: r.u.includes("*") ? r.u : maskName(r.u) })) };
}

router.get("/camp/:campId", async (req, res) => {
  const camp = await campOr404(req);
  const sbx = req.sandbox.id;
  const [[facility]] = await connection.execute("SELECT food, car, ac, wifi, tel, people FROM camp_facility WHERE camp_id=?", [camp.Cid]);
  const [tents] = await connection.execute(
    "SELECT t.id, t.name, t.price, t.price_weekday, t.quantity, t.number, t.img, t.intro, tc.tent_item AS type FROM tent t JOIN tent_cate1 tc ON tc.id=t.tentcate_id WHERE t.camp_id=? AND t.valid=1 ORDER BY t.id",
    [camp.Cid],
  );
  const [acts] = await connection.query(
    "SELECT id, name, price, unit, pic AS img, intro AS `desc`, when_text AS `when`, pts_text AS pts, eco FROM add_act_intro WHERE valid=1 AND (camp_id IN (?) OR eco=1) ORDER BY eco DESC, id",
    [[camp.Cid, camp.base_cid || 0]],
  );
  const extra = acts.length < 3
    ? (await connection.query("SELECT id, name, price, unit, pic AS img, intro AS `desc`, when_text AS `when`, pts_text AS pts, eco FROM add_act_intro WHERE valid=1 AND price>0 AND id NOT IN (?) ORDER BY id LIMIT ?",
      [acts.map((a) => a.id).concat(0), 3 - acts.length]))[0]
    : [];
  const [near] = await connection.query(
    `SELECT ${CAMP_FIELDS} ${CAMP_JOINS} WHERE c.valid=1 AND ${VISIBLE} AND c.Cid<>? AND c.campregion_id=? ORDER BY stars DESC LIMIT 3`,
    [...fieldParams(sbx, memberId(req)), sbx, sbx, camp.Cid, camp.region_id],
  );
  res.json({
    ...shapeCamp(camp),
    note: camp.camp_note,
    intro: camp.camp_intro,
    intro2: camp.camp_intro2,
    facility,
    tents: tents.map((t) => ({ id: t.id, name: t.name, type: t.type, img: t.img, holiday: t.price, weekday: t.price_weekday, cap: t.number, qty: t.quantity, intro: t.intro })),
    acts: acts.concat(extra).map((a) => ({ ...a, eco: !!a.eco })),
    reviews: await reviews(camp, sbx),
    nearby: near.map(shapeCamp),
  });
});

router.get("/camp/:campId/reviews", async (req, res) => {
  const camp = await campOr404(req);
  res.json(await reviews(camp, req.sandbox.id, Number(req.query.page) || 1));
});

// 房況：?month=2026-12 → 每天每個帳型剩幾帳（灰色＝全部訂滿）
router.get("/camp/:campId/availability", async (req, res) => {
  const camp = await campOr404(req);
  const m = /^\d{4}-\d{2}$/.test(String(req.query.month)) ? String(req.query.month) : today().slice(0, 7);
  const first = m + "-01";
  const next = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1)).toISOString().slice(0, 10);
  const [tents] = await connection.execute("SELECT id, quantity FROM tent WHERE camp_id=? AND valid=1", [camp.Cid]);
  const [used] = await connection.execute(
    `SELECT d.tent_id, o.orderdate_start AS s, o.orderdate_end AS e, d.tent_qty AS q FROM camp_orderdet d JOIN camp_order o ON o.id=d.camporder_id
     WHERE o.camp_id=? AND ${ACTIVE} AND o.orderdate_start < ? AND o.orderdate_end > ?`, [camp.Cid, next, first]);
  const days = {};
  for (let t = new Date(first + "T00:00:00Z"); t.toISOString().slice(0, 10) < next; t = new Date(t.getTime() + 86400e3)) {
    const d = t.toISOString().slice(0, 10);
    const left = {};
    for (const tn of tents) left[tn.id] = tn.quantity - used.filter((u) => u.tent_id === tn.id && u.s <= d && u.e > d).reduce((s, u) => s + u.q, 0);
    days[d] = { left, full: Object.values(left).every((v) => v <= 0), past: d < today() };
  }
  res.json({ month: m, days });
});

// 收藏／取消收藏
router.post("/camp/:campId/fav", checkLogin, async (req, res) => {
  const camp = await campOr404(req);
  const [[had]] = await connection.execute("SELECT COUNT(*) AS n FROM camp_fav WHERE camp_id=? AND user_id=?", [camp.Cid, req.member.id]);
  if (had.n) await connection.execute("DELETE FROM camp_fav WHERE camp_id=? AND user_id=?", [camp.Cid, req.member.id]);
  else await connection.execute("INSERT INTO camp_fav (camp_id, user_id) VALUES (?, ?)", [camp.Cid, req.member.id]);
  res.json({ isFav: !had.n });
});

// ---------------- 活動
router.get("/acts", async (req, res) => {
  const [rows] = await connection.query(
    `SELECT a.id, a.name, a.price, a.unit, a.pic AS img, a.intro AS \`desc\`, a.when_text AS \`when\`, a.pts_text AS pts, a.eco, a.camp_id, c.camp_name AS place
     FROM add_act_intro a LEFT JOIN camp c ON c.Cid=a.camp_id WHERE a.valid=1 ORDER BY a.eco DESC, a.id`);
  res.json(rows.map((a) => ({ ...a, eco: !!a.eco, place: a.place || "全台合作營地" })));
});

router.get("/acts/:id", async (req, res) => {
  const id = asInt(req.params.id);
  const [rows] = await connection.query(
    `SELECT a.id, a.name, a.price, a.unit, a.pic AS img, a.intro AS \`desc\`, a.when_text AS \`when\`, a.pts_text AS pts, a.eco, a.camp_id, c.camp_name AS place
     FROM add_act_intro a LEFT JOIN camp c ON c.Cid=a.camp_id WHERE a.valid=1 AND a.id=?`, [id || 0]);
  if (!rows.length) throw new HttpError(404, "找不到這個活動", "NOT_FOUND");
  res.json({ ...rows[0], eco: !!rows[0].eco, place: rows[0].place || "全台合作營地" });
});

// ---------------- 訂位
router.post("/camp/:campId/quote", async (req, res) => {
  const camp = await campOr404(req);
  res.json(await quote(connection, camp, req.body || {}, memberId(req)));
});

router.post("/camp/:campId/booking", checkLogin,
  body("name").trim().isLength({ min: 1, max: 30 }).withMessage("請輸入訂購人姓名"),
  body("phone").trim().matches(/^09\d{2}-?\d{3}-?\d{3}$/).withMessage("手機格式不正確"),
  body("email").isEmail().withMessage("Email 格式不正確"),
  body("pay").isIn(["信用卡", "ATM 轉帳", "行動支付"]).withMessage("請選擇付款方式"),
  body("note").optional().isString().isLength({ max: 300 }),
  validate,
  async (req, res) => {
    const camp = await campOr404(req);
    const result = await transaction(async (conn) => {
      // FOR UPDATE 鎖住帳型，避免兩個人同時訂到最後一帳
      const q = await quote(conn, camp, { ...req.body, lock: true }, req.member.id);
      if (req.body.coupon && !q.coupon) throw new HttpError(422, q.couponMsg || "優惠券無法使用", "BAD_COUPON");
      const no = orderNo("CB");
      const [r] = await conn.execute(
        `INSERT INTO camp_order (sandbox_id, order_no, user_id, camp_id, orderstatus_id, orderdate_start, orderdate_end, number_people, coupon, discount, total,
          pay_method, contact_name, contact_phone, contact_email, note) VALUES (?, ?, ?, ?, 6, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [req.sandbox.id, no, req.member.id, camp.Cid, q.start, q.end, q.people, q.coupon, q.disc + q.off, q.total,
          req.body.pay, req.body.name, req.body.phone, req.body.email, req.body.note || ""],
      );
      for (const t of q.tents) await conn.execute("INSERT INTO camp_orderdet (tent_id, camp_id, camporder_id, tent_qty, price) VALUES (?, ?, ?, ?, ?)", [t.tent_id, camp.Cid, r.insertId, t.qty, t.price]);
      for (const a of q.acts) await conn.execute("INSERT INTO add_act_orderdet (activity_order_id, activity_id, quantity, number_people, price) VALUES (?, ?, ?, ?, ?)", [r.insertId, a.activity_id, a.qty, a.qty, a.price]);
      if (q.couponId) await conn.execute("UPDATE coupon SET status=0 WHERE id=?", [q.couponId]);
      await conn.execute("UPDATE user SET acc_total=acc_total+? WHERE id=?", [q.total, req.member.id]);
      return { no, total: q.total };
    });
    res.json(result);
  });

module.exports = router;
