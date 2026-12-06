// 訪客沙盒：每位訪客第一次進站就建立一份自己的示範資料（示範會員、示範營主、訂單、點數…）
// 大家同時測試也不會互相影響；24 小時沒使用就連同資料一起刪除（資料表都設了 ON DELETE CASCADE）
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const connection = require("../utils/db");
const { transaction } = require("../utils/db");
const config = require("../utils/config");
const { dateAdd, orderNo } = require("../utils/format");
const { HttpError } = require("../utils/errors");
const { logAct } = require("./log");

const DEMO_PASSWORD = "Demo1234!";
let demoHash = null;
const getDemoHash = async () => (demoHash ||= await bcrypt.hash(DEMO_PASSWORD, 10));

/** 示範營主管理的原始營地：每個沙盒複製一份，營主改資料、上下架只影響自己的沙盒 */
const OWNER_CAMPS = [1, 10];

async function findSandbox(id) {
  const [rows] = await connection.execute("SELECT id, last_seen_at FROM sandbox WHERE id=?", [id]);
  if (!rows.length) return null;
  const last = new Date(rows[0].last_seen_at.replace(" ", "T"));
  if (Date.now() - last.getTime() > config.sandboxTtlHours * 3600e3) return null;
  return { id: rows[0].id, lastSeenAt: last };
}

async function touchSandbox(id) {
  await connection.execute("UPDATE sandbox SET last_seen_at=NOW() WHERE id=?", [id]);
}

async function cleanupSandboxes() {
  await connection.execute("DELETE FROM sandbox WHERE last_seen_at < NOW() - INTERVAL ? HOUR", [config.sandboxTtlHours]);
  // 數量上限：超過就刪最久沒用的
  const [[{ n }]] = await connection.query("SELECT COUNT(*) AS n FROM sandbox");
  if (n >= config.maxSandboxes) {
    const [old] = await connection.query("SELECT id FROM sandbox ORDER BY last_seen_at LIMIT ?", [n - config.maxSandboxes + 1]);
    for (const r of old) await connection.execute("DELETE FROM sandbox WHERE id=?", [r.id]);
  }
}

/** 複製一個營地（含照片、設施、帳型）到沙盒，回傳 { cid, tents: {舊帳型id: 新帳型id} } */
async function cloneCamp(conn, sbx, baseCid, ownerId) {
  const [r] = await conn.execute(
    `INSERT INTO camp (sandbox_id, base_cid, campowner_id, campcate1_id, campregion_id, campcounty_id, camp_name, camp_tag, camp_price, camp_price_old,
      camp_add, camp_long, camp_lat, map_x, map_y, camp_note, camp_intro, camp_intro2, altitude, pet, theme, fav_base, rate_base_count, rate_base_avg, valid, created_time)
     SELECT ?, Cid, ?, campcate1_id, campregion_id, campcounty_id, camp_name, camp_tag, camp_price, camp_price_old,
      camp_add, camp_long, camp_lat, map_x, map_y, camp_note, camp_intro, camp_intro2, altitude, pet, theme, fav_base, rate_base_count, rate_base_avg, valid, created_time
     FROM camp WHERE Cid=?`,
    [sbx, ownerId, baseCid],
  );
  const cid = r.insertId;
  await conn.execute("INSERT INTO camp_pic (camp_id, img1, img2, img3, img4, img5, img6, img7, img8) SELECT ?, img1, img2, img3, img4, img5, img6, img7, img8 FROM camp_pic WHERE camp_id=?", [cid, baseCid]);
  await conn.execute("INSERT INTO camp_facility (camp_id, food, car, ac, wifi, tel, people) SELECT ?, food, car, ac, wifi, tel, people FROM camp_facility WHERE camp_id=?", [cid, baseCid]);
  const [tents] = await conn.execute("SELECT * FROM tent WHERE camp_id=? ORDER BY id", [baseCid]);
  const map = {};
  for (const t of tents) {
    const [tr] = await conn.execute(
      "INSERT INTO tent (camp_id, tentcate_id, name, price, price_weekday, quantity, number, img, intro, valid) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [cid, t.tentcate_id, t.name, t.price, t.price_weekday, t.quantity, t.number, t.img, t.intro, t.valid],
    );
    map[t.id] = tr.insertId;
  }
  return { cid, tents: map, tentList: tents.map((t) => ({ ...t, id: map[t.id] })) };
}

// ---------------- 沙盒裡修改共用資料：先複製一份，再把這個沙盒裡指向原資料的紀錄改指向複製版本

/** 營地：回傳這個沙盒可以修改的營地編號 */
async function ensureCampCopy(conn, sbx, cid) {
  const [[c]] = await conn.execute("SELECT Cid, sandbox_id, campowner_id FROM camp WHERE Cid=?", [cid]);
  if (!c) throw new HttpError(404, "找不到這個營地", "NOT_FOUND");
  if (c.sandbox_id === sbx) return c.Cid;
  if (c.sandbox_id) throw new HttpError(404, "找不到這個營地", "NOT_FOUND");
  const [[had]] = await conn.execute("SELECT Cid FROM camp WHERE sandbox_id=? AND base_cid=?", [sbx, cid]);
  if (had) return had.Cid;
  const copy = await cloneCamp(conn, sbx, cid, c.campowner_id);
  await conn.execute("UPDATE camp_order SET camp_id=? WHERE sandbox_id=? AND camp_id=?", [copy.cid, sbx, cid]);
  for (const [oldT, newT] of Object.entries(copy.tents)) {
    await conn.execute("UPDATE camp_orderdet d JOIN camp_order o ON o.id=d.camporder_id SET d.tent_id=?, d.camp_id=? WHERE o.sandbox_id=? AND d.tent_id=?", [newT, copy.cid, sbx, oldT]);
  }
  await conn.execute("UPDATE camp_fav f JOIN user u ON u.id=f.user_id SET f.camp_id=? WHERE u.sandbox_id=? AND f.camp_id=?", [copy.cid, sbx, cid]);
  return copy.cid;
}

/** 商品：回傳這個沙盒可以修改的商品編號（購物車、收藏一起改指向複製版本；歷史訂單保留原商品） */
async function ensureProductCopy(conn, sbx, pid) {
  const [[p]] = await conn.execute("SELECT Pid, sandbox_id FROM product WHERE Pid=?", [pid]);
  if (!p) throw new HttpError(404, "找不到這個商品", "NOT_FOUND");
  if (p.sandbox_id === sbx) return p.Pid;
  if (p.sandbox_id) throw new HttpError(404, "找不到這個商品", "NOT_FOUND");
  const [[had]] = await conn.execute("SELECT Pid FROM product WHERE sandbox_id=? AND base_pid=?", [sbx, pid]);
  if (had) return had.Pid;
  const [r] = await conn.execute(
    `INSERT INTO product (sandbox_id, base_pid, category_id, product_name, product_tag, product_price, product_price_old, product_point, product_intro, product_feats, product_spec, product_stock, fav_base, rate_base_count, rate_base_avg, valid, created_time)
     SELECT ?, Pid, category_id, product_name, product_tag, product_price, product_price_old, product_point, product_intro, product_feats, product_spec, product_stock, 0, 0, 0, valid, created_time FROM product WHERE Pid=?`, [sbx, pid]);
  const np = r.insertId;
  await conn.execute("INSERT INTO product_color (product_id, color, hex, img, sort) SELECT ?, color, hex, img, sort FROM product_color WHERE product_id=?", [np, pid]);
  await conn.execute("INSERT INTO product_size (product_id, size, sort) SELECT ?, size, sort FROM product_size WHERE product_id=?", [np, pid]);
  await conn.execute("UPDATE cart c JOIN user u ON u.id=c.user_id SET c.product_id=? WHERE u.sandbox_id=? AND c.product_id=?", [np, sbx, pid]);
  await conn.execute("UPDATE product_fav f JOIN user u ON u.id=f.user_id SET f.product_id=? WHERE u.sandbox_id=? AND f.product_id=?", [np, sbx, pid]);
  return np;
}

/** 活動：回傳這個沙盒可以修改的活動編號 */
async function ensureActCopy(conn, sbx, aid) {
  const [[a]] = await conn.execute("SELECT id, sandbox_id FROM add_act_intro WHERE id=?", [aid]);
  if (!a) throw new HttpError(404, "找不到這個活動", "NOT_FOUND");
  if (a.sandbox_id === sbx) return a.id;
  if (a.sandbox_id) throw new HttpError(404, "找不到這個活動", "NOT_FOUND");
  const [[had]] = await conn.execute("SELECT id FROM add_act_intro WHERE sandbox_id=? AND base_aid=?", [sbx, aid]);
  if (had) return had.id;
  const [r] = await conn.execute(
    `INSERT INTO add_act_intro (sandbox_id, base_aid, price, intro, name, pic, unit, when_text, camp_id, pts_text, eco, valid)
     SELECT ?, id, price, intro, name, pic, unit, when_text, camp_id, pts_text, eco, valid FROM add_act_intro WHERE id=?`, [sbx, aid]);
  await conn.execute("UPDATE add_act_orderdet d JOIN camp_order o ON o.id=d.activity_order_id SET d.activity_id=? WHERE o.sandbox_id=? AND d.activity_id=?", [r.insertId, sbx, aid]);
  return r.insertId;
}

/** 示範資料的綠界測試交易（已付款）：付款時間＝下單後 3 分鐘，綠界交易編號格式 yyMMddHHmm＋6 碼 */
async function seedPaidTxn(conn, sbx, kind, no, amount, created) {
  const t = new Date(Date.parse(created.replace(" ", "T") + "Z") + 3 * 60e3).toISOString();
  const paidAt = t.slice(0, 10) + " " + t.slice(11, 19);
  const tradeNo = t.slice(2, 4) + t.slice(5, 7) + t.slice(8, 10) + t.slice(11, 13) + t.slice(14, 16) + String(crypto.randomInt(0, 1e6)).padStart(6, "0");
  await conn.execute("INSERT INTO pay_txn (sandbox_id, kind, order_no, trade_no, amount, status, ecpay_trade_no, pay_type, rtn_code, rtn_msg, paid_at, created_time) VALUES (?, ?, ?, ?, ?, 'paid', ?, 'Credit_CreditCard', 1, '交易成功', ?, ?)",
    [sbx, kind, no, ("C5" + (kind === "booking" ? "B" : "P") + crypto.randomBytes(8).toString("hex").toUpperCase()).slice(0, 20), amount, tradeNo, paidAt, created]);
}

async function insertCampOrder(conn, o) {
  const [r] = await conn.execute(
    `INSERT INTO camp_order (sandbox_id, order_no, user_id, camp_id, orderstatus_id, created_time, orderdate_start, orderdate_end, number_people, total,
      pay_method, contact_name, contact_phone, contact_email, recycle_status, recycle_items, recycle_points, coupon, discount)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [o.sbx, o.no, o.user ?? null, o.camp, o.status, o.created, o.start, o.end, o.people, o.total, o.pay || "信用卡",
      o.name, o.phone, o.email || "", o.recycle || "", o.items || "", o.points || 0, o.coupon || "", o.discount || 0],
  );
  const actTotal = (o.acts || []).reduce((n, a) => n + a.price * a.qty, 0);
  await conn.execute("INSERT INTO camp_orderdet (tent_id, camp_id, camporder_id, tent_qty, price) VALUES (?, ?, ?, ?, ?)",
    [o.tent.id, o.camp, r.insertId, o.qty, o.total + (o.discount || 0) - actTotal]);
  for (const a of o.acts || []) {
    await conn.execute("INSERT INTO add_act_orderdet (activity_order_id, activity_id, quantity, number_people, price) VALUES (?, ?, ?, ?, ?)", [r.insertId, a.id, a.qty, a.qty, a.price * a.qty]);
  }
  return r.insertId;
}

/** 建立沙盒與示範資料 */
async function createSandbox(ip) {
  await cleanupSandboxes();
  const id = crypto.randomBytes(16).toString("base64url");
  const hash = await getDemoHash();
  const d = (n) => dateAdd(n); // 以今天為基準的日期（示範訂單永遠是「最近」）

  await transaction(async (conn) => {
    await conn.execute("INSERT INTO sandbox (id, ip) VALUES (?, ?)", [id, String(ip).slice(0, 64)]);

    // 示範營主
    const [ow] = await conn.execute(
      `INSERT INTO camp_owner (sandbox_id, base_id, company_name, name, email, password, address, phone, tax_id, bank)
       SELECT ?, id, company_name, name, email, ?, address, phone, tax_id, bank FROM camp_owner WHERE id=1`,
      [id, hash],
    );
    const ownerId = ow.insertId;
    const camps = {};
    for (const cid of OWNER_CAMPS) camps[cid] = await cloneCamp(conn, id, cid, ownerId);
    const c1 = camps[1];
    const tent = (i) => c1.tentList[i];

    // 營主管理的營地的加購活動也複製一份（營主可以在沙盒裡修改）
    const actMap = {};
    for (const [base, copy] of Object.entries(camps)) {
      const [acts] = await conn.execute("SELECT * FROM add_act_intro WHERE camp_id=? AND sandbox_id IS NULL", [base]);
      for (const a of acts) {
        const [ar] = await conn.execute(
          "INSERT INTO add_act_intro (sandbox_id, base_aid, price, intro, name, pic, unit, when_text, camp_id, pts_text, eco, valid) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          [id, a.id, a.price, a.intro, a.name, a.pic, a.unit, a.when_text, copy.cid, a.pts_text, a.eco, a.valid]);
        actMap[a.name] = { id: ar.insertId, price: a.price };
      }
    }

    // 營主剛送出、等待平台審核的新營地（管理者後台「待審核」可以實際審核）
    const pendingAt = d(-1) + " 16:20:00";
    const [pc] = await conn.execute(
      `INSERT INTO camp (sandbox_id, campowner_id, campcate1_id, campregion_id, campcounty_id, camp_name, camp_price, camp_add, camp_intro, camp_intro2, camp_note, altitude, pet, theme, map_x, map_y, valid, created_time)
       VALUES (?, ?, 2, 1, 1, '關西・楓香營地', 1800, '新竹縣關西鎮金山里 12 鄰 68 號', ?, ?, '入住 15:00 後、退房 11:00 前。營區 22:00 後請降低音量。退房時請將回收物分類後交給營主。', 420, 1, '手作體驗', 0.42, 0.3, 2, ?)`,
      [id, ownerId, "被楓香林包圍的森林營地，秋冬整片轉紅。營區提供分類回收站與洗滌區，鼓勵自備餐具。", "退房時交回分類好的寶特瓶、鋁罐，可獲得森活點數。", pendingAt]);
    await conn.execute("INSERT INTO camp_pic (camp_id, img1, img2, img3, img4, img5, img6, img7, img8) VALUES (?, 'camp18', 'camp24', 'camp22b', '', '', '', '', '')", [pc.insertId]);
    for (const [type, name, holiday, weekday, qty, cap] of [[5, "鐘型帳 A", 2200, 1800, 6, "4 人"], [4, "蒙古包", 3200, 2600, 3, "6 人"]]) {
      await conn.execute("INSERT INTO tent (camp_id, tentcate_id, name, price, price_weekday, quantity, number, img, intro) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [pc.insertId, type, name, holiday, weekday, qty, cap, ["tent1", "tent2", "tent3", "tent4"][type % 4], `${name}，最多可住 ${cap}。`]);
    }
    await conn.execute("INSERT INTO camp_facility (camp_id, food, car, ac, wifi, tel, people) VALUES (?, '', '營位旁停車', '', '服務中心 Wi-Fi', '4G 可', '')", [pc.insertId]);

    // 示範管理者
    const [ad] = await conn.execute("INSERT INTO admin (sandbox_id, base_id, name, email, password) SELECT ?, id, name, email, ? FROM admin WHERE id=1", [id, hash]);
    const adminId = ad.insertId;

    // 示範會員：所有數字都對得起來（點數＝點數紀錄加總、累積消費＝訂位 21,700＋購物 4,510）
    const [u] = await conn.execute(
      `INSERT INTO user (sandbox_id, user_name, gender, password, name, bday, phone, created_time, address, acc_total, point, level)
       VALUES (?, 'member@example.com', '女', ?, '林小葉', '1995-04-12', '0912-345-678', ?, '台中市西屯區台灣大道三段 99 號', 26210, 96, '森友')`,
      [id, hash, d(-124) + " 10:00:00"],
    );
    const uid = u.insertId;

    const pts = [[-10, "回收審核通過・五峰・樂森營地", 20], [-10, "參加活動・手做聖誕吊飾", 8], [-31, "兌換商品・竹柄牙刷四入組", -4],
      [-49, "回收審核通過・和平・雲海營地", 30], [-74, "撰寫評價獎勵", 2], [-95, "回收審核通過・都蘭・海角營地", 25], [-124, "新會員註冊禮", 15]];
    for (const [n, note, v] of pts) await conn.execute("INSERT INTO point_log (user_id, points, note, created_time) VALUES (?, ?, ?, ?)", [uid, v, note, d(n) + (n === -124 ? " 10:00:00" : " 12:00:00")]);

    const coupons = [["GREEN100", "新會員見面禮", 100, 1000, "商城", 28, 1], ["CAMP500", "冬季露營折價券", 500, 2000, "訂營", 59, 1],
      ["ECO50", "回收達人獎勵", 50, 0, "全站", 87, 1], ["SPRING200", "春季早鳥", 200, 2000, "訂營", -33, 0]];
    for (const [code, name, off, min, scope, exp, st] of coupons) {
      await conn.execute("INSERT INTO coupon (user_id, name, discount, min_spend, scope, promo_code, pastdue_date, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [uid, name, off, min, scope, code, d(exp), st]);
    }
    for (const cid of [c1.cid, 3, 5]) await conn.execute("INSERT INTO camp_fav (camp_id, user_id) VALUES (?, ?)", [cid, uid]);
    for (const pid of [1, 8]) await conn.execute("INSERT INTO product_fav (product_id, user_id) VALUES (?, ?)", [pid, uid]);
    // 購物車：一件用點數兌換、兩件一般購買
    for (const [pid, color, size, qty, redeem] of [[1, "森林綠", "350ml", 1, 1], [3, "米白", "L", 2, 0], [8, "原木", "單人", 1, 0]]) {
      await conn.execute("INSERT INTO cart (user_id, product_id, color, size, quantity, redeem) VALUES (?, ?, ?, ?, ?, ?)", [uid, pid, color, size, qty, redeem]);
    }

    // 會員的訂位紀錄
    const me = { user: uid, name: "林小葉", phone: "0912-345-678", email: "member@example.com" };
    const baseTent = async (cid, i) => (await conn.execute("SELECT * FROM tent WHERE camp_id=? ORDER BY id LIMIT 1 OFFSET " + Number(i), [cid]))[0][0];
    const xmas = actMap["手做聖誕吊飾"];
    const mb = [
      { no: orderNo("CB"), camp: c1.cid, name0: "五峰・樂森營地", status: 6, created: d(-2) + " 21:10:00", start: d(15), end: d(17), people: 2, tent: tent(0), qty: 2, total: 4300 },
      { no: orderNo("CB"), camp: c1.cid, name0: "五峰・樂森營地", status: 8, created: d(-30) + " 09:20:00", start: d(-12), end: d(-10), people: 2, tent: tent(1), qty: 1, total: 3200, recycle: "approved", items: "寶特瓶 × 10、紙類 1 袋", points: 20, acts: xmas ? [{ id: xmas.id, price: xmas.price, qty: 2 }] : [] },
      { no: orderNo("CB"), camp: 5, name0: "和平・雲海營地", status: 8, created: d(-70) + " 20:00:00", start: d(-51), end: d(-49), people: 2, tent: await baseTent(5, 1), qty: 1, total: 6400, coupon: "SPRING200", discount: 200, recycle: "approved", items: "鋁罐 × 12、玻璃瓶 × 3", points: 30 },
      { no: orderNo("CB"), camp: 7, name0: "都蘭・海角營地", status: 8, created: d(-110) + " 18:30:00", start: d(-97), end: d(-95), people: 4, tent: await baseTent(7, 0), qty: 1, total: 7800, recycle: "approved", items: "寶特瓶 × 8、海廢 1 袋", points: 25 },
    ];
    for (const b of mb) b.id = await insertCampOrder(conn, { ...me, ...b, sbx: id });
    // 信用卡付款都經過綠界測試環境：示範會員的訂位也有對應的交易紀錄（會員明細顯示「綠界測試交易・交易編號」）
    for (const b of mb) await seedPaidTxn(conn, id, "booking", b.no, b.total, b.created);
    // 都蘭那次住完寫了評價（點數紀錄的「撰寫評價獎勵」）
    await conn.execute("INSERT INTO camp_rate (camp_id, user_id, order_id, camp_comment, camp_stars, created_time) VALUES (7, ?, ?, ?, 5, ?)",
      [uid, mb[3].id, "海景營位很棒，營主會教大家分類回收，退房拿到 25 點！", d(-74) + " 21:00:00"]);

    // 營主端：其他會員的訂位（示範審核回收、辦理入住）；訂位一定要登入，所以他們也是這個示範環境的會員
    const guests = [
      ["王小明", "0921-555-321", "wang@example.com", 7, d(-1), d(1), tent(1), 2, 4800, "pending", "寶特瓶 × 12、鋁罐 × 8、紙類 1 袋", -40],
      ["李佳穎", "0918-200-552", "lee@example.com", 7, d(-2), d(0), tent(2), 1, 1900, "pending", "寶特瓶 × 6、玻璃瓶 × 2", -55],
      ["周子豪", "0933-888-020", "chou@example.com", 6, d(17), d(18), tent(0), 1, 1600, "", "", -9],
      ["郭怡君", "0955-123-731", "kuo@example.com", 8, d(-5), d(-3), tent(2), 1, 2800, "approved", "鋁罐 × 10", -60],
      // 今天入住：營主可以示範「辦理入住 → 退房／審核回收」
      ["陳品妤", "0928-660-415", "chenpy@example.com", 6, d(0), d(2), tent(2), 2, null, "", "", -30],
    ];
    // 金額跟訂房頁算法一樣：週五、週六晚上是假日價
    const stay = (t, start, nights) => { let s = 0; for (let i = 0; i < nights; i++) { const w = new Date(Date.parse(start + "T00:00:00Z") + i * 864e5).getUTCDay(); s += w === 5 || w === 6 ? t.price : t.price_weekday; } return s; };
    const lockedHash = await bcrypt.hash(crypto.randomBytes(18).toString("hex"), 8);
    const extra = [];
    for (const [name, phone, email, status, start, end, t, people, total0, recycle, items, joined] of guests) {
      const total = total0 ?? stay(t, start, 2);
      const pts = recycle === "approved" ? 15 : 0;
      const [gu] = await conn.execute("INSERT INTO user (sandbox_id, user_name, password, name, phone, created_time, acc_total, point, level) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '新森友')",
        [id, email, lockedHash, name, phone, d(joined) + " 09:00:00", total, 15 + pts]);
      await conn.execute("INSERT INTO point_log (user_id, points, note, created_time) VALUES (?, 15, '新會員註冊禮', ?)", [gu.insertId, d(joined) + " 09:00:00"]);
      if (pts) await conn.execute("INSERT INTO point_log (user_id, points, note, created_time) VALUES (?, ?, ?, ?)", [gu.insertId, pts, "回收審核通過・五峰・樂森營地", end + " 11:30:00"]);
      const created = d(-20) + " 12:00:00", no = orderNo("CB");
      await insertCampOrder(conn, { sbx: id, no, user: gu.insertId, camp: c1.cid, status, created, start, end, people, tent: t, qty: 1, total, name, phone, email, recycle, items, points: pts });
      extra.push({ uid: gu.insertId, name, no, created, total, joined, recycle, end, pts });
    }

    // 會員的商品訂單
    const porders = [
      [6, -1, 890, 0, "宅配", [[4, "原色", "標準", 1, 890, 0]]],
      [5, -8, 1460, 0, "7-11 取貨", [[1, "森林綠", "350ml", 1, 680, 0], [3, "米白", "M", 2, 390, 0]]],
      [8, -31, 0, 4, "宅配", [[5, "彩色", "四入", 1, 0, 4]]],
      [8, -76, 2160, 0, "宅配", [[11, "鈦灰", "標準", 1, 1680, 0], [8, "原木", "單人", 1, 480, 0]]],
    ];
    const pnos = [];
    for (const [status, n, total, ptsUsed, ship, items] of porders) {
      const pno = orderNo("PO");
      pnos.push(pno);
      const [po] = await conn.execute(
        `INSERT INTO product_order (order_no, orderstatus_id, user_id, created_time, fare, total, points_used, ship_method, pay_method, receiver, receiver_phone, receiver_address, delivery_time)
         VALUES (?, ?, ?, ?, 0, ?, ?, ?, '信用卡', '林小葉', '0912-345-678', ?, ?)`,
        [pno, status, uid, d(n) + " 14:00:00", total, ptsUsed, ship, ship === "宅配" ? "台中市西屯區台灣大道三段 99 號" : "7-ELEVEN 台中港門市", d(n + 3)],
      );
      if (total > 0) await seedPaidTxn(conn, id, "order", pno, total, d(n) + " 14:00:00");
      for (const [pid, color, size, qty, price, rp] of items) {
        await conn.execute("INSERT INTO product_orderdet (product_id, product_orderid, color, size, quantity, price, redeem_points) VALUES (?, ?, ?, ?, ?, ?, ?)",
          [pid, po.insertId, color, size, qty, price, rp]);
      }
    }

    // 前台「聯絡我們」送來的訊息：一則待處理、一則已處理（管理者後台「客服訊息」）
    for (const [type, name, email, message, at, handled] of [
      ["訂位問題", "周子豪", "chou@example.com", "【可以帶狗狗嗎】12 月訂了五峰・樂森營地，想帶家裡的柴犬一起去，請問營位可以帶寵物嗎？需要另外付清潔費嗎？", d(-1) + " 21:40:00", 0],
      ["營地合作", "陳先生", "chen.camp@example.com", "【營地合作】我們在苗栗有一塊草地營區，有分類回收站，想了解成為合作營地需要準備哪些資料？", d(-6) + " 10:15:00", 1],
    ]) await conn.execute("INSERT INTO contact_message (sandbox_id, type, name, email, message, handled, created_time) VALUES (?, ?, ?, ?, ?, ?, ?)", [id, type, name, email, message, handled, at]);

    // 操作紀錄：跟上面的示範資料一一對應（時間也一致）
    const [[own]] = await conn.execute("SELECT name FROM camp_owner WHERE id=?", [ownerId]);
    const [[adm]] = await conn.execute("SELECT name FROM admin WHERE id=?", [adminId]);
    const O = { role: "owner", id: ownerId, name: own.name }, A = { role: "admin", id: adminId, name: adm.name }, M = { role: "member", id: uid, name: "林小葉" };
    const logs = [
      [O, "camp.create", "五峰・樂森營地", "送出營地資料，等待審核", d(-420) + " 10:12:00"],
      [A, "camp.approve", "五峰・樂森營地", "資料齊全，審核通過上架", d(-418) + " 15:40:00"],
      [O, "camp.create", "尖石・霧林營地", "送出營地資料，等待審核", d(-300) + " 11:05:00"],
      [A, "camp.approve", "尖石・霧林營地", "審核通過上架", d(-299) + " 09:30:00"],
      [O, "act.create", "手做聖誕吊飾", "五峰・樂森營地・NT$400／人", d(-60) + " 14:20:00"],
      [O, "camp.unlist", "尖石・霧林營地", "冬季整修暫停營業", d(-30) + " 18:00:00"],
      [M, "member.signup", "member@example.com", "註冊禮 15 點", d(-124) + " 10:00:00"],
      [M, "booking.create", mb[3].no, "都蘭・海角營地・NT$7,800", mb[3].created],
      [M, "order.create", pnos[3], "輕量露營爐 等 2 件・NT$2,160", d(-76) + " 14:00:00"],
      [A, "order.ship", pnos[3], "宅配出貨", d(-75) + " 10:00:00"],
      [M, "review.create", "都蘭・海角營地", "5 星評價，獲得 2 點", d(-74) + " 21:00:00"],
      [A, "order.complete", pnos[3], "會員已收貨", d(-72) + " 18:00:00"],
      [M, "booking.create", mb[2].no, "和平・雲海營地・NT$6,400（SPRING200 折 200）", mb[2].created],
      [M, "order.create", pnos[2], "竹柄牙刷四入組・使用 4 點兌換", d(-31) + " 14:00:00"],
      [A, "order.ship", pnos[2], "宅配出貨", d(-30) + " 11:00:00"],
      [M, "booking.create", mb[1].no, "五峰・樂森營地・NT$3,200（含手做聖誕吊飾 × 2）", mb[1].created],
      [A, "order.complete", pnos[2], "會員已收貨", d(-28) + " 18:00:00"],
      [O, "recycle.checkin", mb[1].no, "林** 入住，登記回收物：寶特瓶 × 10、紙類 1 袋", d(-12) + " 15:10:00"],
      [O, "recycle.approve", mb[1].no, "核發 20 點給林**", d(-10) + " 11:20:00"],
      [M, "order.create", pnos[1], "摺疊矽膠隨行杯 等 2 件・NT$1,460", d(-8) + " 14:00:00"],
      [A, "order.ship", pnos[1], "7-11 取貨出貨", d(-6) + " 10:30:00"],
      [M, "booking.create", mb[0].no, "五峰・樂森營地・NT$4,300", mb[0].created],
      [M, "order.create", pnos[0], "再生帆布托特包・NT$890", d(-1) + " 14:00:00"],
      [O, "camp.create", "關西・楓香營地", "送出營地資料，等待審核（2 種帳型）", pendingAt],
      [A, "message.handle", "營地合作・陳先生", "已回信說明合作流程，標記已處理", d(-5) + " 11:00:00"],
    ];
    for (const g of extra) {
      const G = { role: "member", id: g.uid, name: g.name };
      logs.push([G, "member.signup", g.name, "註冊禮 15 點", d(g.joined) + " 09:00:00"]);
      logs.push([G, "booking.create", g.no, `五峰・樂森營地・NT$${g.total.toLocaleString("en-US")}`, g.created]);
      if (g.recycle) logs.push([O, "recycle.checkin", g.no, `${g.name.slice(0, 1)}** 入住，登記回收物`, g.end === d(0) ? d(-2) + " 15:00:00" : (g.recycle === "approved" ? d(-5) : d(-1)) + " 15:30:00"]);
      if (g.recycle === "approved") logs.push([O, "recycle.approve", g.no, `核發 ${g.pts} 點給${g.name.slice(0, 1)}**`, g.end + " 11:30:00"]);
    }
    const req0 = { sbx: id };
    for (const [who, action, target, detail, at] of logs) await logAct(req0, who, action, target, detail, conn, at);
  });
  return { id, lastSeenAt: new Date() };
}

module.exports = { findSandbox, touchSandbox, createSandbox, cleanupSandboxes, DEMO_PASSWORD, getDemoHash, ensureCampCopy, ensureProductCopy, ensureActCopy, cloneCamp };
