// 商品列表、商品詳細、購物車、結帳（原本 routers/productslist.js、routers/product.js；
// 購物車原本存在瀏覽器 localStorage，改成存在會員底下，換裝置也看得到，訪客沒有購物車）
const express = require("express");
const router = express.Router();
const connection = require("../utils/db");
const { transaction } = require("../utils/db");
const { body } = require("express-validator");
const validate = require("../middlewares/validate");
const { checkLogin } = require("../middlewares/auth");
const { HttpError, asInt } = require("../utils/errors");
const { PRODUCT_FIELDS, productParams, shapeProduct, PVIS } = require("../services/products");
const { RVIS } = require("../services/camps");
const { logAct, asMember } = require("../services/log");
const { orderNo, today, dateAdd, maskName } = require("../utils/format");

const memberId = (req) => (req.session?.member?.sandbox === req.sandbox?.id ? req.session.member.id : 0);

// 商品列表：?cate=1&pts=1&sale=1&price=low|mid|high&sort=price_asc&page=1
router.get("/productslist", async (req, res) => {
  const where = ["p.valid=1", PVIS], params = [...productParams(req.sandbox.id, memberId(req)), req.sandbox.id, req.sandbox.id];
  const cate = asInt(req.query.cate);
  if (cate) { where.push("p.category_id=?"); params.push(cate); }
  if (req.query.pts === "1") where.push("p.product_point>0");
  if (req.query.sale === "1") where.push("p.product_price_old>p.product_price");
  const prices = String(req.query.price || "").split(",");
  const pc = [];
  if (prices.includes("low")) pc.push("p.product_price<500");
  if (prices.includes("mid")) pc.push("p.product_price BETWEEN 500 AND 1000");
  if (prices.includes("high")) pc.push("p.product_price>1000");
  if (pc.length) where.push(`(${pc.join(" OR ")})`);
  const SORTS = { price_asc: "p.product_price ASC", price_desc: "p.product_price DESC", hot: "fav_count DESC" };
  const [rows] = await connection.query(`SELECT ${PRODUCT_FIELDS} WHERE ${where.join(" AND ")} ORDER BY ${SORTS[req.query.sort] || "p.product_tag=2 DESC, COALESCE(p.base_pid, p.Pid)"}`, params);
  const per = 9, page = Math.max(1, Math.min(99, Number(req.query.page) || 1));
  res.json({ total: rows.length, page, pages: Math.max(1, Math.ceil(rows.length / per)), data: rows.slice((page - 1) * per, page * per).map(shapeProduct) });
});

async function productOr404(req, id = req.params.pid) {
  const pid = asInt(id);
  // 網址可能是共用商品的編號，這個沙盒改過的話換成複製版本
  const sbx = req.sandbox.id;
  const [rows] = await connection.query(`SELECT ${PRODUCT_FIELDS} WHERE p.valid=1 AND (p.Pid=? OR (p.sandbox_id=? AND p.base_pid=?)) AND ${PVIS} ORDER BY p.sandbox_id IS NULL LIMIT 1`,
    [...productParams(sbx, memberId(req)), pid || 0, sbx, pid || 0, sbx, sbx]);
  if (!rows.length) throw new HttpError(404, "找不到這個商品", "NOT_FOUND");
  return rows[0];
}

async function productReviews(p, sbx, page = 1) {
  const [rows] = await connection.query(
    `SELECT r.id, r.product_stars AS s, r.product_comment AS t, DATE_FORMAT(r.comment_time, '%Y/%m/%d') AS d, COALESCE(u.name, r.reviewer_name) AS u
     FROM product_rate r LEFT JOIN user u ON u.id=r.user_id WHERE r.product_id IN (?) AND r.valid=1 AND ${RVIS("product")}
     ORDER BY r.comment_time DESC, r.id DESC`, [[p.Pid, p.base_pid || 0], sbx, sbx]);
  const per = 3, pages = Math.max(1, Math.ceil(rows.length / per));
  page = Math.max(1, Math.min(pages, page));
  const dist = [5, 4, 3, 2, 1].map((n) => rows.filter((r) => r.s === n).length);
  return { dist, page, pages, total: rows.length, data: rows.slice((page - 1) * per, page * per).map((r) => ({ ...r, u: r.u.includes("*") ? r.u : maskName(r.u) })) };
}

router.get("/products/:pid", async (req, res) => {
  const p = await productOr404(req);
  const [colors] = await connection.execute("SELECT color AS n, hex AS c, img FROM product_color WHERE product_id=? ORDER BY sort", [p.Pid]);
  const [sizes] = await connection.execute("SELECT size FROM product_size WHERE product_id=? ORDER BY sort", [p.Pid]);
  const [similar] = await connection.query(`SELECT ${PRODUCT_FIELDS} WHERE p.valid=1 AND p.Pid<>? AND ${PVIS} ORDER BY p.category_id=? DESC, COALESCE(p.base_pid, p.Pid) LIMIT 6`,
    [...productParams(req.sandbox.id, memberId(req)), p.Pid, req.sandbox.id, req.sandbox.id, p.cate_id]);
  res.json({
    ...shapeProduct(p),
    desc: p.product_intro,
    feats: JSON.parse(p.product_feats || "[]"),
    spec: JSON.parse(p.product_spec || "{}"),
    colors,
    sizes: sizes.map((s) => s.size),
    reviews: await productReviews(p, req.sandbox.id),
    similar: similar.map(shapeProduct),
  });
});

router.get("/products/:pid/reviews", async (req, res) => {
  const p = await productOr404(req);
  res.json(await productReviews(p, req.sandbox.id, Number(req.query.page) || 1));
});

router.post("/products/:pid/fav", checkLogin, async (req, res) => {
  const p = await productOr404(req);
  const [[had]] = await connection.execute("SELECT COUNT(*) AS n FROM product_fav WHERE product_id=? AND user_id=?", [p.Pid, req.member.id]);
  if (had.n) await connection.execute("DELETE FROM product_fav WHERE product_id=? AND user_id=?", [p.Pid, req.member.id]);
  else await connection.execute("INSERT INTO product_fav (product_id, user_id) VALUES (?, ?)", [p.Pid, req.member.id]);
  res.json({ isFav: !had.n });
});

// ---------------- 購物車
async function cartItems(uid) {
  const [rows] = await connection.execute(
    `SELECT c.id, c.product_id AS pid, c.color, c.size, c.quantity AS qty, c.redeem, p.product_name AS name, p.product_price AS price,
            p.product_price_old AS old, p.product_point AS pts, p.product_stock AS stock,
            COALESCE((SELECT img FROM product_color WHERE product_id=p.Pid AND color=c.color LIMIT 1), (SELECT img FROM product_color WHERE product_id=p.Pid ORDER BY sort LIMIT 1)) AS img,
            EXISTS (SELECT 1 FROM product_fav f WHERE f.product_id=c.product_id AND f.user_id=c.user_id) AS isFav
     FROM cart c JOIN product p ON p.Pid=c.product_id WHERE c.user_id=? AND p.valid=1 ORDER BY c.id`, [uid]);
  return rows.map((r) => ({ ...r, redeem: !!r.redeem, isFav: !!Number(r.isFav) }));
}

/** 購物車金額：每一列勾選「用點數兌換」時，其中一件改用點數；滿 NT$1,000 免運 */
async function cartCalc(conn, uid, couponCode) {
  const items = await cartItems(uid);
  const [[u]] = await conn.execute("SELECT point FROM user WHERE id=?", [uid]);
  let sum = 0, red = 0, pts = 0;
  for (const it of items) { sum += it.price * it.qty; if (it.redeem) { red += it.price; pts += it.pts; } }
  let off = 0, coupon = null, couponMsg = "";
  const code = String(couponCode || "").trim().toUpperCase().slice(0, 30);
  if (code) {
    const [cps] = await conn.execute("SELECT * FROM coupon WHERE user_id=? AND promo_code=? AND status=1 AND pastdue_date >= ? AND scope IN ('商城', '全站')", [uid, code, today()]);
    if (!cps.length) couponMsg = "優惠券無效或已使用";
    else if (sum - red < cps[0].min_spend) couponMsg = `未達最低消費 NT$${cps[0].min_spend}`;
    else { coupon = cps[0]; off = cps[0].discount; }
  }
  const ship = !items.length || sum - red - off >= 1000 || sum - red === 0 ? 0 : 80;
  return { items, sum, red, pts, myPoints: u.point, off, coupon: coupon?.promo_code || "", couponId: coupon?.id, couponMsg, ship, total: Math.max(0, sum - red - off + ship) };
}

router.get("/cart", checkLogin, async (req, res) => {
  res.json(await cartCalc(connection, req.member.id, req.query.coupon));
});

router.post("/cart", checkLogin,
  body("pid").isInt({ min: 1 }), body("qty").isInt({ min: 1, max: 99 }).withMessage("數量不正確"),
  body("color").optional().isString().isLength({ max: 20 }), body("size").optional().isString().isLength({ max: 20 }),
  validate,
  async (req, res) => {
    const p = await productOr404(req, req.body.pid);
    const [colors] = await connection.execute("SELECT color FROM product_color WHERE product_id=? ORDER BY sort", [p.Pid]);
    const [sizes] = await connection.execute("SELECT size FROM product_size WHERE product_id=? ORDER BY sort", [p.Pid]);
    const color = colors.find((c) => c.color === req.body.color)?.color || colors[0]?.color || "";
    const size = sizes.find((s) => s.size === req.body.size)?.size || sizes[0]?.size || "";
    await connection.execute(
      "INSERT INTO cart (user_id, product_id, color, size, quantity) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE quantity=LEAST(quantity+VALUES(quantity), 99)",
      [req.member.id, p.Pid, color, size, req.body.qty]);
    res.json(await cartCalc(connection, req.member.id));
  });

router.patch("/cart/:id", checkLogin,
  body("qty").optional().isInt({ min: 1, max: 99 }), body("redeem").optional().isBoolean(), validate,
  async (req, res) => {
    const id = asInt(req.params.id);
    const [[it]] = await connection.execute("SELECT c.*, p.product_point FROM cart c JOIN product p ON p.Pid=c.product_id WHERE c.id=? AND c.user_id=?", [id || 0, req.member.id]);
    if (!it) throw new HttpError(404, "購物車沒有這個商品", "NOT_FOUND");
    if (req.body.redeem === true) {
      if (!it.product_point) throw new HttpError(422, "這個商品不能用點數兌換", "NO_REDEEM");
      const calc = await cartCalc(connection, req.member.id);
      const need = calc.pts + (it.redeem ? 0 : it.product_point);
      if (need > calc.myPoints) throw new HttpError(422, `點數不足（需要 ${need} 點，目前 ${calc.myPoints} 點）`, "NO_POINTS");
    }
    await connection.execute("UPDATE cart SET quantity=COALESCE(?, quantity), redeem=COALESCE(?, redeem) WHERE id=?",
      [req.body.qty ?? null, req.body.redeem === undefined ? null : req.body.redeem ? 1 : 0, it.id]);
    res.json(await cartCalc(connection, req.member.id, req.query.coupon));
  });

router.delete("/cart/:id", checkLogin, async (req, res) => {
  await connection.execute("DELETE FROM cart WHERE id=? AND user_id=?", [asInt(req.params.id) || 0, req.member.id]);
  res.json(await cartCalc(connection, req.member.id));
});

router.delete("/cart", checkLogin, async (req, res) => {
  await connection.execute("DELETE FROM cart WHERE user_id=?", [req.member.id]);
  res.json(await cartCalc(connection, req.member.id));
});

// 結帳：建立訂單、扣點數、優惠券改成已使用、清空購物車
router.post("/orders", checkLogin,
  body("ship").isIn(["7-11 取貨", "宅配"]).withMessage("請選擇運送方式"),
  body("pay").isIn(["信用卡", "ATM 轉帳", "行動支付", "貨到付款"]).withMessage("請選擇付款方式"),
  body("receiver").trim().isLength({ min: 1, max: 30 }).withMessage("請輸入收件人"),
  body("phone").trim().matches(/^09\d{2}-?\d{3}-?\d{3}$/).withMessage("手機格式不正確"),
  body("address").trim().isLength({ min: 3, max: 200 }).withMessage("請輸入地址或門市"),
  validate,
  async (req, res) => {
    const result = await transaction(async (conn) => {
      await conn.execute("SELECT id FROM user WHERE id=? FOR UPDATE", [req.member.id]); // 鎖住會員，避免同時下單重複扣點
      const k = await cartCalc(conn, req.member.id, req.body.coupon);
      if (!k.items.length) throw new HttpError(422, "購物車是空的", "EMPTY_CART");
      if (req.body.coupon && !k.coupon) throw new HttpError(422, k.couponMsg || "優惠券無法使用", "BAD_COUPON");
      if (k.pts > k.myPoints) throw new HttpError(422, "點數不足，請取消部分兌換", "NO_POINTS");
      const no = orderNo("PO");
      const [r] = await conn.execute(
        `INSERT INTO product_order (order_no, orderstatus_id, user_id, fare, total, coupon, discount, points_used, ship_method, pay_method, receiver, receiver_phone, receiver_address, delivery_time)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [no, req.body.pay === "信用卡" && k.total > 0 ? 1 : 6, req.member.id, k.ship, k.total, k.coupon, k.off, k.pts, req.body.ship, req.body.pay, req.body.receiver, req.body.phone, req.body.address, dateAdd(3)]);
      for (const it of k.items) {
        // 兌換的那一件單獨記一列（單價 0、記錄點數）
        if (it.redeem) {
          await conn.execute("INSERT INTO product_orderdet (product_id, product_orderid, color, size, quantity, price, redeem_points) VALUES (?, ?, ?, ?, 1, 0, ?)", [it.pid, r.insertId, it.color, it.size, it.pts]);
          if (it.qty > 1) await conn.execute("INSERT INTO product_orderdet (product_id, product_orderid, color, size, quantity, price) VALUES (?, ?, ?, ?, ?, ?)", [it.pid, r.insertId, it.color, it.size, it.qty - 1, it.price]);
        } else {
          await conn.execute("INSERT INTO product_orderdet (product_id, product_orderid, color, size, quantity, price) VALUES (?, ?, ?, ?, ?, ?)", [it.pid, r.insertId, it.color, it.size, it.qty, it.price]);
        }
        await conn.execute("UPDATE product SET product_stock=GREATEST(product_stock-?, 0) WHERE Pid=?", [it.qty, it.pid]);
      }
      if (k.pts) {
        await conn.execute("UPDATE user SET point=point-? WHERE id=?", [k.pts, req.member.id]);
        await conn.execute("INSERT INTO point_log (user_id, points, note) VALUES (?, ?, ?)",
          [req.member.id, -k.pts, ("兌換商品・" + k.items.filter((i) => i.redeem).map((i) => i.name).join("、")).slice(0, 100)]);
      }
      if (k.couponId) await conn.execute("UPDATE coupon SET status=0 WHERE id=?", [k.couponId]);
      await conn.execute("UPDATE user SET acc_total=acc_total+? WHERE id=?", [k.total, req.member.id]);
      await conn.execute("DELETE FROM cart WHERE user_id=?", [req.member.id]);
      return { no, total: k.total, pts: k.pts, ship: k.ship, off: k.off, sum: k.sum, red: k.red, items: k.items, needPay: req.body.pay === "信用卡" && k.total > 0 };
    });
    const first = result.items[0]?.name || "";
    await logAct(req, asMember(req), "order.create", result.no, `${first}${result.items.length > 1 ? ` 等 ${result.items.length} 項` : ""}・NT$${result.total.toLocaleString("en-US")}` + (result.pts ? `・使用 ${result.pts} 點` : ""));
    res.json(result);
  });

module.exports = router;
