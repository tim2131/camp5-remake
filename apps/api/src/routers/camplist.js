// 營地列表、篩選條件、熱門、搜尋（沿用原本 routers/camplist.js 的路徑：/camplist、/county、/cate、/tent）
const express = require("express");
const router = express.Router();
const connection = require("../utils/db");
const { VISIBLE, CAMP_FIELDS, CAMP_JOINS, fieldParams, shapeCamp } = require("../services/camps");
const { shapeProduct, PRODUCT_FIELDS, productParams, PVIS } = require("../services/products");

/** 回收物「寶特瓶 × 10、紙類 1 袋」→ 11 件 */
const recycleUnits = (text) => String(text || "").split("、").reduce((s, x) => s + (Number((x.match(/(\d+)/) || [])[1]) || 1), 0);

const memberId = (req) => (req.session?.member?.sandbox === req.sandbox?.id ? req.session.member.id : 0);
const list = (v) => (Array.isArray(v) ? v : v ? String(v).split(",") : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 20);

// 營地列表：?region=1,2&tent=1&env=1,3&theme=寵物友善&sort=price_asc&page=1
router.get("/camplist", async (req, res) => {
  const sbx = req.sandbox.id;
  const where = [`c.valid=1`, VISIBLE];
  const params = [...fieldParams(sbx, memberId(req)), sbx, sbx];
  const regions = list(req.query.region), envs = list(req.query.env), tents = list(req.query.tent);
  if (regions.length) { where.push(`c.campregion_id IN (${regions.map(() => "?").join(",")})`); params.push(...regions); }
  if (envs.length) { where.push(`c.campcate1_id IN (${envs.map(() => "?").join(",")})`); params.push(...envs); }
  if (tents.length) { where.push(`EXISTS (SELECT 1 FROM tent t WHERE t.camp_id=c.Cid AND t.valid=1 AND t.tentcate_id IN (${tents.map(() => "?").join(",")}))`); params.push(...tents); }
  const themes = (Array.isArray(req.query.theme) ? req.query.theme : req.query.theme ? String(req.query.theme).split(",") : [])
    .filter((t) => ["寵物友善", "手作體驗", "主題活動"].includes(t));
  if (themes.length) {
    const ors = themes.map((t) => (t === "寵物友善" ? "c.pet=1" : "c.theme=?"));
    where.push(`(${ors.join(" OR ")})`);
    params.push(...themes.filter((t) => t !== "寵物友善"));
  }
  const q = String(req.query.q || "").trim().slice(0, 30);
  if (q) { where.push("(c.camp_name LIKE ? OR c.camp_add LIKE ? OR cc.camp_county LIKE ?)"); params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  const SORTS = { price_asc: "c.camp_price ASC", price_desc: "c.camp_price DESC", stars: "stars DESC", hot: "fav_count DESC" };
  const order = SORTS[req.query.sort] || "c.camp_tag=2 DESC, COALESCE(c.base_cid, c.Cid) ASC";
  const [rows] = await connection.query(`SELECT ${CAMP_FIELDS} ${CAMP_JOINS} WHERE ${where.join(" AND ")} ORDER BY ${order}`, params);
  const per = 9, page = Math.max(1, Math.min(99, Number(req.query.page) || 1));
  res.json({ total: rows.length, page, pages: Math.max(1, Math.ceil(rows.length / per)), data: rows.slice((page - 1) * per, page * per).map(shapeCamp) });
});

// 篩選條件
router.get("/filters", async (req, res) => {
  const [regions] = await connection.query("SELECT id, CONCAT(camp_region, '部') AS name FROM camp_region ORDER BY id");
  const [county] = await connection.query("SELECT Yid AS id, campregion_id AS region, camp_county AS name FROM camp_county ORDER BY Yid");
  const [cate] = await connection.query("SELECT id, camp_item AS name FROM camp_cate1 ORDER BY id");
  const [tent] = await connection.query("SELECT id, tent_item AS name FROM tent_cate1 ORDER BY id");
  const [pcate] = await connection.query("SELECT id, name FROM product_cate_big WHERE valid=1 ORDER BY id");
  res.json({ regions, county, cate, tent, themes: ["寵物友善", "手作體驗", "主題活動"], pcate });
});

// 首頁：熱門營地、熱門商品、統計數字
router.get("/home", async (req, res) => {
  const sbx = req.sandbox.id, mid = memberId(req);
  const [camps] = await connection.query(
    `SELECT ${CAMP_FIELDS} ${CAMP_JOINS} WHERE c.valid=1 AND ${VISIBLE} ORDER BY c.camp_tag=2 DESC, stars DESC, COALESCE(c.base_cid, c.Cid) LIMIT 3`,
    [...fieldParams(sbx, mid), sbx, sbx],
  );
  const [products] = await connection.query(
    `SELECT ${PRODUCT_FIELDS} WHERE p.valid=1 AND ${PVIS} ORDER BY p.product_tag=2 DESC, stars DESC, COALESCE(p.base_pid, p.Pid) LIMIT 4`, [...productParams(sbx, mid), sbx, sbx]);
  // 首頁統計：全部由資料庫計算（平台歷史訂位＋這個沙盒的訂位），營主審核回收、會員訂位後會即時增加
  const [[campCount]] = await connection.query(`SELECT COUNT(*) AS n FROM camp c WHERE c.valid=1 AND ${VISIBLE}`, [sbx, sbx]);
  const [approved] = await connection.query("SELECT recycle_items FROM camp_order WHERE (sandbox_id IS NULL OR sandbox_id=?) AND recycle_status='approved'", [sbx]);
  const [[agg]] = await connection.query(
    `SELECT (SELECT COUNT(*) FROM user WHERE sandbox_id IS NULL OR sandbox_id=?) AS people,
            COALESCE(SUM(CASE WHEN recycle_status='approved' THEN recycle_points END), 0) AS points
     FROM camp_order WHERE sandbox_id IS NULL OR sandbox_id=?`, [sbx, sbx]);
  res.json({
    camps: camps.map(shapeCamp),
    products: products.map(shapeProduct),
    stats: { recycled: approved.reduce((n, o) => n + recycleUnits(o.recycle_items), 0), members: Number(agg.people), camps: Number(campCount.n), points: Number(agg.points) },
  });
});

// 搜尋：營地（名稱、地址、縣市、環境、主題、帳型、寵物友善）＋商品；熱門搜尋的每個關鍵字都要有結果
router.get("/search", async (req, res) => {
  const sbx = req.sandbox.id, mid = memberId(req);
  const q = String(req.query.q || "").trim().slice(0, 30);
  if (!q) return res.json({ q, camps: [], products: [] });
  const like = `%${q}%`;
  const [camps] = await connection.query(
    `SELECT ${CAMP_FIELDS} ${CAMP_JOINS} WHERE c.valid=1 AND ${VISIBLE} AND (c.camp_name LIKE ? OR c.camp_add LIKE ? OR cc.camp_county LIKE ? OR ce.camp_item LIKE ? OR c.camp_intro LIKE ? OR c.theme LIKE ? OR (c.pet=1 AND '寵物友善' LIKE ?)
       OR EXISTS (SELECT 1 FROM tent st JOIN tent_cate1 sc ON sc.id=st.tentcate_id WHERE st.camp_id=c.Cid AND st.valid=1 AND sc.tent_item LIKE ?))
     ORDER BY c.camp_tag=2 DESC, COALESCE(c.base_cid, c.Cid) LIMIT 12`,
    [...fieldParams(sbx, mid), sbx, sbx, like, like, like, like, like, like, like, like],
  );
  const [products] = await connection.query(
    `SELECT ${PRODUCT_FIELDS} WHERE p.valid=1 AND ${PVIS} AND (p.product_name LIKE ? OR pc.name LIKE ? OR p.product_intro LIKE ?) ORDER BY p.product_tag=2 DESC, COALESCE(p.base_pid, p.Pid) LIMIT 12`,
    [...productParams(sbx, mid), sbx, sbx, like, like, like],
  );
  res.json({ q, camps: camps.map(shapeCamp), products: products.map(shapeProduct) });
});

module.exports = router;
