// 訂位金額試算（前端顯示用的金額只是參考，最後一律以這裡算的為準）
const { HttpError } = require("../utils/errors");
const { nights, today } = require("../utils/format");
const { AVIS } = require("./camps");

const ACTIVE = "o.orderstatus_id NOT IN (3)"; // 已取消的不佔名額

/** 每個帳型在這段期間每晚還剩幾帳 */
async function remaining(conn, campId, start, end, lock = false) {
  const [tents] = await conn.execute(`SELECT id, name, price, price_weekday, quantity FROM tent WHERE camp_id=? AND valid=1 ORDER BY id${lock ? " FOR UPDATE" : ""}`, [campId]);
  const [used] = await conn.execute(
    `SELECT d.tent_id, o.orderdate_start, o.orderdate_end, d.tent_qty FROM camp_orderdet d JOIN camp_order o ON o.id=d.camporder_id
     WHERE o.camp_id=? AND ${ACTIVE} AND o.orderdate_start < ? AND o.orderdate_end > ?`,
    [campId, end, start],
  );
  const ns = nights(start, end);
  return tents.map((t) => {
    const left = Math.min(...ns.map((n) => t.quantity - used.filter((u) => u.tent_id === t.id && u.orderdate_start <= n.date && u.orderdate_end > n.date).reduce((s, u) => s + u.tent_qty, 0)));
    return { ...t, left: Math.max(0, left) };
  });
}

/**
 * 試算：{ campId, start, end, tents: {tentId: 數量}, acts: {actId: 數量}, coupon }
 * camp 需含 Cid / base_cid / camp_price / camp_price_old
 */
async function quote(conn, camp, input, memberId) {
  const start = String(input.start || ""), end = String(input.end || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || end <= start) throw new HttpError(422, "請選擇入住與退房日期", "BAD_DATE");
  if (start < today()) throw new HttpError(422, "入住日期不能早於今天", "BAD_DATE");
  const ns = nights(start, end);
  if (ns.length > 14) throw new HttpError(422, "一次最多預訂 14 晚", "BAD_DATE");
  const wk = ns.filter((n) => !n.holiday).length, hd = ns.length - wk;

  const tents = await remaining(conn, camp.Cid, start, end, input.lock);
  const lines = [];
  let sum = 0, tentCount = 0;
  const picked = [];
  for (const [id, qty0] of Object.entries(input.tents || {})) {
    const qty = Number(qty0);
    if (!qty) continue;
    if (!Number.isInteger(qty) || qty < 0 || qty > 10) throw new HttpError(422, "帳數不正確", "BAD_QTY");
    const t = tents.find((x) => x.id === Number(id));
    if (!t) throw new HttpError(422, "帳型不存在", "BAD_TENT");
    if (qty > t.left) throw new HttpError(409, `${t.name}在這段期間只剩 ${t.left} 帳`, "SOLD_OUT");
    const sub = t.price_weekday * wk * qty + t.price * hd * qty;
    if (wk) lines.push([`${t.name} 平日 ${wk} 晚 × ${qty}`, t.price_weekday * wk * qty]);
    if (hd) lines.push([`${t.name} 假日 ${hd} 晚 × ${qty}`, t.price * hd * qty]);
    sum += sub;
    tentCount += qty;
    picked.push({ tent_id: t.id, qty, price: sub });
  }
  if (!tentCount) throw new HttpError(422, "請至少選擇一個帳型", "NO_TENT");

  const actsPicked = [];
  const actEntries = Object.entries(input.acts || {}).filter(([, q]) => Number(q) > 0);
  if (actEntries.length) {
    const [acts] = await conn.query(
      `SELECT a.id, a.name, a.price, a.unit FROM add_act_intro a WHERE a.valid=1 AND a.id IN (?) AND (a.camp_id IS NULL OR a.camp_id IN (?, ?)) AND ${AVIS}`,
      [actEntries.map(([id]) => Number(id) || 0), camp.Cid, camp.base_cid || camp.Cid, input.sbx || "", input.sbx || ""],
    );
    for (const [id, qty0] of actEntries) {
      const qty = Number(qty0), a = acts.find((x) => x.id === Number(id));
      if (!a) throw new HttpError(422, "此營地沒有這個活動", "BAD_ACT");
      if (!Number.isInteger(qty) || qty < 1 || qty > 20) throw new HttpError(422, "活動數量不正確", "BAD_QTY");
      if (a.price) lines.push([`${a.name} × ${qty} ${a.unit}`, a.price * qty]);
      sum += a.price * qty;
      actsPicked.push({ activity_id: a.id, qty, price: a.price * qty });
    }
  }

  // 營地促銷價：依原價與優惠價的比例打折
  const disc = camp.camp_price_old > camp.camp_price ? Math.round((sum * (1 - camp.camp_price / camp.camp_price_old)) / 10) * 10 : 0;
  let off = 0, coupon = null, couponMsg = "";
  const code = String(input.coupon || "").trim().toUpperCase().slice(0, 30);
  if (code && memberId) {
    const [cps] = await conn.execute(
      "SELECT * FROM coupon WHERE user_id=? AND promo_code=? AND status=1 AND pastdue_date >= ? AND scope IN ('訂營', '全站')", [memberId, code, today()]);
    if (!cps.length) couponMsg = "優惠券無效或已使用";
    else if (sum - disc < cps[0].min_spend) couponMsg = `未達最低消費 NT$${cps[0].min_spend}`;
    else { coupon = cps[0]; off = cps[0].discount; }
  }
  const people = Math.max(1, Math.min(40, Number(input.people) || tentCount * 2));
  return { start, end, nights: ns.length, wk, hd, lines, sum, disc, off, coupon: coupon ? coupon.promo_code : "", couponId: coupon?.id, couponMsg,
    total: Math.max(0, sum - disc - off), tents: picked, acts: actsPicked, people };
}

module.exports = { quote, remaining, ACTIVE };
