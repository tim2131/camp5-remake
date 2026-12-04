// 訪客沙盒：每位訪客第一次進站就建立一份自己的示範資料（示範會員、示範營主、訂單、點數…）
// 大家同時測試也不會互相影響；24 小時沒使用就連同資料一起刪除（資料表都設了 ON DELETE CASCADE）
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const connection = require("../utils/db");
const { transaction } = require("../utils/db");
const config = require("../utils/config");
const { dateAdd, orderNo } = require("../utils/format");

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

async function insertCampOrder(conn, o) {
  const [r] = await conn.execute(
    `INSERT INTO camp_order (sandbox_id, order_no, user_id, camp_id, orderstatus_id, created_time, orderdate_start, orderdate_end, number_people, total,
      pay_method, contact_name, contact_phone, contact_email, recycle_status, recycle_items, recycle_points)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [o.sbx, o.no, o.user ?? null, o.camp, o.status, o.created, o.start, o.end, o.people, o.total, o.pay || "信用卡",
      o.name, o.phone, o.email || "", o.recycle || "", o.items || "", o.points || 0],
  );
  await conn.execute("INSERT INTO camp_orderdet (tent_id, camp_id, camporder_id, tent_qty, price) VALUES (?, ?, ?, ?, ?)",
    [o.tent.id, o.camp, r.insertId, o.qty, o.total]);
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

    // 示範會員
    const [u] = await conn.execute(
      `INSERT INTO user (sandbox_id, user_name, gender, password, name, bday, phone, created_time, address, acc_total, point, level)
       VALUES (?, 'member@example.com', '女', ?, '林小葉', '1995-04-12', '0912-345-678', ?, '台中市西屯區台灣大道三段 99 號', 25120, 90, '森友')`,
      [id, hash, d(-270) + " 10:00:00"],
    );
    const uid = u.insertId;

    const pts = [[-10, "回收審核通過・五峰・樂森營地", 20], [-10, "參加活動・手做聖誕吊飾", 8], [-31, "兌換商品・竹柄牙刷四入組", -10],
      [-49, "回收審核通過・和平・雲海營地", 30], [-74, "撰寫評價獎勵", 2], [-95, "回收審核通過・都蘭・海角營地", 25], [-124, "新會員註冊禮", 15]];
    for (const [n, note, v] of pts) await conn.execute("INSERT INTO point_log (user_id, points, note, created_time) VALUES (?, ?, ?, ?)", [uid, v, note, d(n) + " 12:00:00"]);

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
    await insertCampOrder(conn, { ...me, sbx: id, no: orderNo("CB"), camp: c1.cid, status: 6, created: d(-2) + " 21:10:00", start: d(15), end: d(17), people: 2, tent: tent(0), qty: 2, total: 4300 });
    await insertCampOrder(conn, { ...me, sbx: id, no: orderNo("CB"), camp: c1.cid, status: 8, created: d(-30) + " 09:20:00", start: d(-12), end: d(-10), people: 2, tent: tent(1), qty: 1, total: 2400, recycle: "approved", items: "寶特瓶 × 10、紙類 1 袋", points: 20 });
    await insertCampOrder(conn, { ...me, sbx: id, no: orderNo("CB"), camp: 5, status: 8, created: d(-70) + " 20:00:00", start: d(-51), end: d(-49), people: 2, tent: await baseTent(5, 1), qty: 1, total: 6600, recycle: "approved", items: "鋁罐 × 12、玻璃瓶 × 3", points: 30 });
    await insertCampOrder(conn, { ...me, sbx: id, no: orderNo("CB"), camp: 7, status: 8, created: d(-110) + " 18:30:00", start: d(-97), end: d(-95), people: 4, tent: await baseTent(7, 0), qty: 1, total: 7800, recycle: "approved", items: "寶特瓶 × 8、海廢 1 袋", points: 25 });

    // 營主端：其他旅客的訂位（示範審核回收、辦理入住）
    const guests = [
      ["王小明", "0921-555-321", 7, d(-1), d(1), tent(1), 2, 4800, "pending", "寶特瓶 × 12、鋁罐 × 8、紙類 1 袋"],
      ["李佳穎", "0918-200-552", 7, d(-2), d(0), tent(2), 1, 1900, "pending", "寶特瓶 × 6、玻璃瓶 × 2"],
      ["周子豪", "0933-888-020", 6, d(17), d(18), tent(0), 1, 1600, "", ""],
      ["郭怡君", "0955-123-731", 8, d(-5), d(-3), tent(2), 1, 2800, "approved", "鋁罐 × 10"],
    ];
    for (const [name, phone, status, start, end, t, people, total, recycle, items] of guests) {
      await insertCampOrder(conn, { sbx: id, no: orderNo("CB"), camp: c1.cid, status, created: dateAdd(-20) + " 12:00:00", start, end, people, tent: t, qty: 1, total, name, phone, recycle, items, points: recycle === "approved" ? 15 : 0 });
    }

    // 會員的商品訂單
    const porders = [
      [5, -8, 1460, 0, "7-11 取貨", [[1, "森林綠", "350ml", 1, 680, 0], [3, "米白", "M", 2, 390, 0]]],
      [8, -31, 0, 10, "宅配", [[5, "彩色", "四入", 1, 0, 4]]],
      [8, -76, 2160, 0, "宅配", [[11, "鈦灰", "標準", 1, 1680, 0], [8, "原木", "單人", 1, 480, 0]]],
    ];
    for (const [status, n, total, ptsUsed, ship, items] of porders) {
      const [po] = await conn.execute(
        `INSERT INTO product_order (order_no, orderstatus_id, user_id, created_time, fare, total, points_used, ship_method, pay_method, receiver, receiver_phone, receiver_address, delivery_time)
         VALUES (?, ?, ?, ?, 0, ?, ?, ?, '信用卡', '林小葉', '0912-345-678', '台中市西屯區台灣大道三段 99 號', ?)`,
        [orderNo("PO"), status, uid, d(n) + " 14:00:00", total, ptsUsed, ship, d(n + 3)],
      );
      for (const [pid, color, size, qty, price, rp] of items) {
        await conn.execute("INSERT INTO product_orderdet (product_id, product_orderid, color, size, quantity, price, redeem_points) VALUES (?, ?, ?, ?, ?, ?, ?)",
          [pid, po.insertId, color, size, qty, price, rp]);
      }
    }
  });
  return { id, lastSeenAt: new Date() };
}

module.exports = { findSandbox, touchSandbox, createSandbox, cleanupSandboxes, DEMO_PASSWORD, getDemoHash };
