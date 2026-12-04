// 建立資料表並寫入基本資料（營地、帳型、活動、商品、評價、示範營主）
// 用法：npm run db:setup（可重複執行；已有資料就不會重寫）
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const connection = require("../utils/db");

const C = require("./content.json");
const { dateAdd, nights } = require("../utils/format");

/** 依序執行 migrations/*.sql；做過的記在 schema_migrations，不會重複執行 */
async function migrate() {
  await connection.query("CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(100) NOT NULL PRIMARY KEY, run_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)");
  const [done] = await connection.query("SELECT name FROM schema_migrations");
  const ran = new Set(done.map((r) => r.name));
  // 舊版資料庫（還沒有 schema_migrations 就已經建好 001）
  if (!ran.size) {
    const [[t]] = await connection.query("SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='camp'");
    if (t.n) { await connection.query("INSERT INTO schema_migrations (name) VALUES ('001_schema.sql')"); ran.add("001_schema.sql"); }
  }
  const dir = path.join(__dirname, "migrations");
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
    if (ran.has(f)) continue;
    const sql = fs.readFileSync(path.join(dir, f), "utf8")
      .split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
    for (const stmt of sql.split(/;\s*\n/).map((s) => s.trim()).filter(Boolean)) {
      await connection.query(stmt);
    }
    await connection.query("INSERT INTO schema_migrations (name) VALUES (?)", [f]);
  }
}

const REGION_IDS = { 北部: 1, 中部: 2, 南部: 3, 東部: 4 };
const TAG = { 促銷: 1, 主打: 2 };

async function seed() {
  const [[{ n }]] = await connection.query("SELECT COUNT(*) AS n FROM camp WHERE sandbox_id IS NULL");
  if (n > 0) return false;

  // 分類
  for (const [name, id] of Object.entries(REGION_IDS)) await connection.execute("INSERT INTO camp_region (id, camp_region) VALUES (?, ?)", [id, name.slice(0, 1)]);
  const countyId = {};
  let yid = 1;
  for (const [region, counties] of Object.entries(C.REGIONS)) {
    for (const c of counties) {
      countyId[c] = yid;
      await connection.execute("INSERT INTO camp_county (Yid, campregion_id, camp_county) VALUES (?, ?, ?)", [yid++, REGION_IDS[region], c]);
    }
  }
  const envId = {};
  for (const [i, e] of C.ENVS.entries()) { envId[e] = i + 1; await connection.execute("INSERT INTO camp_cate1 (id, camp_item) VALUES (?, ?)", [i + 1, e]); }
  const tentTypeId = {};
  for (const [i, t] of C.TENT_TYPES.entries()) { tentTypeId[t] = i + 1; await connection.execute("INSERT INTO tent_cate1 (id, tent_item) VALUES (?, ?)", [i + 1, t]); }
  // 原本的 6 種狀態＋入住中、已完成
  const statuses = ["未付款", "待出發", "已取消", "已出發", "已出貨", "已付款", "入住中", "已完成"];
  for (const [i, s] of statuses.entries()) await connection.execute("INSERT INTO order_status (id, status) VALUES (?, ?)", [i + 1, s]);
  const pcatId = {};
  for (const [i, c] of C.PCATS.entries()) { pcatId[c] = i + 1; await connection.execute("INSERT INTO product_cate_big (id, name) VALUES (?, ?)", [i + 1, c]); }

  // 示範營主（每位訪客會複製一份到自己的沙盒）
  const hash = await bcrypt.hash("Demo1234!", 10);
  await connection.execute(
    "INSERT INTO camp_owner (id, company_name, name, email, password, address, phone, tax_id, bank) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)",
    [C.OWNER.company, C.OWNER.name, C.OWNER.email, hash, "新竹縣竹北市光明六路 1 號", C.OWNER.phone, C.OWNER.tax, C.OWNER.bank],
  );

  // 營地
  const F = C.FACILITY;
  for (const c of C.CAMPS) {
    await connection.execute(
      `INSERT INTO camp (Cid, campowner_id, campcate1_id, campregion_id, campcounty_id, camp_name, camp_tag, camp_price, camp_price_old,
        camp_add, map_x, map_y, camp_note, camp_intro, camp_intro2, altitude, pet, theme, fav_base, rate_base_count, rate_base_avg, valid)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [c.id, c.id === 1 || c.id === 10 ? 1 : null, envId[c.env], REGION_IDS[c.region], countyId[c.county], c.name, TAG[c.tag] || 0, c.price, c.old || 0,
        c.addr, c.lng, c.lat, "入住 15:00 後、退房 11:00 前。營區 22:00 後請降低音量。退房時請將回收物分類後交給營主。", c.intro, c.intro2,
        c.alt, c.pet ? 1 : 0, c.theme, 0, 0, 0, c.id === 10 ? 0 : 1],
    );
    const imgs = c.imgs.concat(Array(8).fill("")).slice(0, 8);
    await connection.execute("INSERT INTO camp_pic (camp_id, img1, img2, img3, img4, img5, img6, img7, img8) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", [c.id, ...imgs]);
    await connection.execute("INSERT INTO camp_facility (camp_id, food, car, ac, wifi, tel, people) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [c.id, F[0].d, F[1].d, F[2].d, F[3].d, F[4].d, F[5].d]);
    // 每個營地 3 種帳型：營地的主打帳型排第一，另外兩種輪流搭配；價格依營地定價調整
    const k = c.price / 3000;
    const byType = Object.fromEntries(C.TENTS.map((t) => [t.type, t]));
    byType["蒙古包"] = { name: "蒙古包 E", type: "蒙古包", img: "tent2", holiday: 1500, weekday: 1250, cap: 4, left: 2 };
    const others = C.TENT_TYPES.filter((t) => t !== c.tent);
    const types = [c.tent, others[c.id % others.length], others[(c.id + 2) % others.length]];
    for (const type of types) {
      const t = byType[type];
      await connection.execute(
        "INSERT INTO tent (camp_id, tentcate_id, name, price, price_weekday, quantity, number, img, intro) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [c.id, tentTypeId[t.type], t.name, Math.round((t.holiday * k) / 50) * 50, Math.round((t.weekday * k) / 50) * 50, t.left + 2, `${t.cap} 人`, t.img,
          `${t.type}，最多可住 ${t.cap} 人，附床墊與睡袋。`],
      );
    }
  }

  // 加購活動
  for (const a of C.ACTS) {
    const campId = (C.CAMPS.find((c) => c.name === a.place) || {}).id || null;
    await connection.execute(
      "INSERT INTO add_act_intro (price, intro, name, pic, unit, when_text, camp_id, pts_text, eco) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [a.price, a.desc, a.name, a.img, a.unit, a.when, campId, a.pts, a.eco ? 1 : 0],
    );
  }

  // 商品
  for (const p of C.PRODUCTS) {
    await connection.execute(
      `INSERT INTO product (Pid, category_id, product_name, product_tag, product_price, product_price_old, product_point, product_intro,
        product_feats, product_spec, product_stock, fav_base, rate_base_count, rate_base_avg) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [p.id, pcatId[p.cat], p.name, TAG[p.tag] || 0, p.price, p.old || 0, p.pts, p.desc, JSON.stringify(p.feats), JSON.stringify(p.spec), 50, 0, 0, 0],
    );
    for (const [i, col] of p.colors.entries()) await connection.execute("INSERT INTO product_color (product_id, color, hex, img, sort) VALUES (?, ?, ?, ?, ?)", [p.id, col.n, col.c, col.img, i]);
    for (const [i, s] of p.sizes.entries()) await connection.execute("INSERT INTO product_size (product_id, size, sort) VALUES (?, ?, ?)", [p.id, s, i]);
  }

  // 評價（示範用的其他旅客）：每個營地、商品產生跟顯示則數一樣多的評價，星等平均＝卡片上的分數
  await seedReviews(C);
  // 平台過去兩年的訂位紀錄（其他旅客；首頁統計、管理者報表都從這裡算）
  await seedHistory(C);
  return true;
}

// ---------------- 示範評價產生器（固定亂數種子，每次產生的內容都一樣）
function rng(seed) { let x = seed >>> 0 || 1; return () => ((x = (x * 1103515245 + 12345) >>> 0) / 4294967296); }
const SURNAMES = "林陳黃張李王吳劉蔡楊許鄭謝郭洪曾邱廖賴周徐蘇葉莊呂江何蕭羅高潘簡朱鍾游彭詹胡施沈余盧梁趙顏柯翁魏孫戴".split("");
const CAMP_TEXT = {
  5: ["營地非常乾淨，營主很親切，晚上星星超多！", "帳篷寬敞，床墊好睡，一覺到天亮。", "早餐用在地食材，很好吃。", "回收站分類清楚，退房時交回收物就拿到點數。", "營主會教大家怎麼分類回收，很有意義。", "小朋友超喜歡這裡的手作課。", "衛浴乾淨、熱水很穩定。", "環境安靜，很適合放空。", "第一次帶狗狗來，有寵物淋浴間很貼心。", "{env}景色太美了，下次還要再來。", "營位之間距離夠，不會互相打擾。", "設備都很新，連插座都很夠用。"],
  4: ["整體很推薦，只是假日人比較多。", "環境很棒，上山的路有點窄，晚上開車要小心。", "{env}很漂亮，可惜這次遇到下雨。", "服務很好，停車位稍微少一點。", "晚上有點冷，記得多帶一件外套。", "帳篷舒服，衛浴尖峰時間要排隊。", "很乾淨，餐點選擇可以再多一點。"],
  3: ["環境不錯，但隔壁營位有點吵。", "設備普通，價格偏高一點。", "{env}很美，但蚊子比較多。"],
  2: ["當天熱水不太穩定，希望改善。", "跟照片有些落差。"],
  1: ["遇到大雨淹水，體驗不太好。"],
};
const PROD_TEXT = {
  5: ["質感很好，露營帶著走很方便。", "用點數兌換的，很划算！", "出貨很快，包裝也是環保材質。", "顏色跟照片一樣，很喜歡。", "用了一陣子還是很耐用。", "送朋友也很適合。", "清洗很容易，不會留味道。"],
  4: ["整體不錯，價格稍微高一點。", "好用，但比想像中重一點。", "品質好，希望多一點顏色。", "到貨速度普通，東西沒問題。"],
  3: ["還可以，尺寸比想像中小。", "功能正常，但做工普通。"],
  2: ["收到時外盒有點壓到。"],
  1: ["跟描述不太一樣。"],
};
/** 產生 n 則星等，平均四捨五入後剛好等於 avg */
function starList(n, avg, rand) {
  const list = Array(n).fill(5);
  let sum = 5 * n;
  const target = Math.round(avg * n);
  while (sum > target) {
    const i = Math.floor(rand() * n);
    const r = rand();
    const step = list[i] === 5 ? 1 : r < 0.5 ? 1 : 0; // 多數是 4 星，少數更低
    if (step && list[i] > 1) { list[i]--; sum--; }
  }
  return list;
}
function reviewRows(n, avg, seed, pool, ctx) {
  const rand = rng(seed);
  const stars = starList(n, avg, rand);
  const end = Date.UTC(2026, 10, 28), span = 720 * 86400e3;
  return stars.map((s, i) => {
    const lines = pool[s];
    let t = lines[Math.floor(rand() * lines.length)];
    if (s >= 4 && rand() < 0.5) { const t2 = pool[5][Math.floor(rand() * pool[5].length)]; if (t2 !== t) t += t2; }
    const d = new Date(end - Math.floor(span * (i / n) + rand() * 86400e3 * 3)).toISOString().slice(0, 10);
    return [SURNAMES[Math.floor(rand() * SURNAMES.length)] + "**", t.replace("{env}", ctx.env || ""), s, d];
  });
}
async function bulk(sql, rows, per = 200) {
  for (let i = 0; i < rows.length; i += per) {
    const part = rows.slice(i, i + per);
    await connection.query(sql + " VALUES " + part.map((r) => "(" + r.map(() => "?").join(", ") + ")").join(", "), part.flat());
  }
}
async function seedReviews(C) {
  const camp = [];
  for (const c of C.CAMPS) for (const [u, t, st, d] of reviewRows(c.rv, c.stars, c.id * 97, CAMP_TEXT, { env: c.env })) camp.push([c.id, u, t, st, d]);
  await bulk("INSERT INTO camp_rate (camp_id, reviewer_name, camp_comment, camp_stars, created_time)", camp);
  const prod = [];
  for (const p of C.PRODUCTS) for (const [u, t, st, d] of reviewRows(p.rv, p.stars, 5000 + p.id * 31, PROD_TEXT, {})) prod.push([p.id, u, t, st, d]);
  await bulk("INSERT INTO product_rate (product_id, reviewer_name, product_comment, product_stars, comment_time)", prod);
}

// ---------------- 平台歷史訂位（其他旅客，已完成）：首頁「件回收物、位森友、點已核發」與後台報表都由這些資料計算
const GIVEN = "怡君 雅婷 家豪 志明 淑芬 冠宇 佳穎 承恩 詩涵 宗翰 婉婷 俊傑 品妤 柏翰 子晴 建宏 欣怡 彥廷 思妤 偉倫 宜蓁 家瑋 心怡 育誠".split(" ");
const RECYCLE = [["寶特瓶", 6, 16], ["鋁罐", 4, 12], ["玻璃瓶", 2, 6], ["紙類", 1, 2, "袋"], ["海廢", 1, 2, "袋"]];
async function seedHistory(C) {
  const rand = rng(20220308);
  const [tents] = await connection.query("SELECT id, camp_id, price, price_weekday FROM tent ORDER BY id");
  const guests = [];
  const orders = [];
  let seq = 0;
  for (const c of C.CAMPS) {
    const ts = tents.filter((t) => t.camp_id === c.id);
    const n = Math.round(c.rv * 1.6);
    for (let i = 0; i < n; i++) {
      const back = 8 + Math.floor(rand() * 715); // 8～722 天前入住
      const start = dateAdd(-back), len = rand() < 0.7 ? 1 : 2, end = dateAdd(-back + len);
      const t = ts[Math.floor(rand() * ts.length)], qty = rand() < 0.8 ? 1 : 2;
      const total = nights(start, end).reduce((s2, x) => s2 + (x.holiday ? t.price : t.price_weekday), 0) * qty;
      // 約三成是回頭客；每位旅客都是平台會員（訂位一定要登入）
      let g;
      if (guests.length > 20 && rand() < 0.3) g = guests[Math.floor(rand() * guests.length)];
      else {
        g = { k: guests.length, name: SURNAMES[Math.floor(rand() * SURNAMES.length)] + GIVEN[Math.floor(rand() * GIVEN.length)], email: `member${guests.length + 1}@example.com`,
          phone: "09" + String(10000000 + Math.floor(rand() * 89999999)).slice(0, 8), first: back, pts: 0, total: 0, logs: [] };
        guests.push(g);
      }
      g.first = Math.max(g.first, back + 30);
      const ok = rand() < 0.86;
      const picks = RECYCLE.filter(() => rand() < 0.5).slice(0, 3);
      if (!picks.length) picks.push(RECYCLE[0]);
      const items = picks.map(([k, a, b, u]) => { const q = a + Math.floor(rand() * (b - a + 1)); return u ? `${k} ${q} ${u}` : `${k} × ${q}`; });
      const units = items.reduce((s2, x) => s2 + Number(x.match(/\d+/)[0]), 0);
      const pts = ok ? Math.min(30, Math.max(5, Math.round(units / 2 / 5) * 5)) : 0;
      g.total += total;
      if (pts) { g.pts += pts; g.logs.push([pts, "回收審核通過・" + c.name, dateAdd(-back + len) + " 12:00:00"]); }
      seq++;
      orders.push({ g, row: ["HB" + start.replace(/-/g, "").slice(2) + String(seq).padStart(5, "0"), c.id, 8,
        `${dateAdd(-back - 3 - Math.floor(rand() * 20))} ${String(8 + Math.floor(rand() * 13)).padStart(2, "0")}:${String(Math.floor(rand() * 60)).padStart(2, "0")}:00`,
        start, end, qty * 2, total, rand() < 0.75 ? "信用卡" : rand() < 0.5 ? "ATM 轉帳" : "行動支付", g.name, g.phone, g.email, ok ? "approved" : "rejected", items.join("、"), pts, ok ? "" : "回收物未清洗或分類"], det: [t.id, c.id, qty, total] });
    }
  }
  // 平台會員（sandbox_id 為 NULL：所有訪客共用、唯讀；密碼是亂數，不能登入）
  const pw = await bcrypt.hash(require("crypto").randomBytes(18).toString("hex"), 10);
  const lvl = (t) => (t >= 30000 ? "森林守護者" : t >= 5000 ? "森友" : "新森友");
  await bulk("INSERT INTO user (user_name, password, name, phone, created_time, acc_total, point, level)",
    guests.map((g) => [g.email, pw, g.name, g.phone.replace(/^(\d{4})(\d{3})(\d{3})$/, "$1-$2-$3"), dateAdd(-g.first) + " 10:00:00", g.total, g.pts + 15, lvl(g.total)]));
  const [users] = await connection.query("SELECT id, user_name FROM user WHERE sandbox_id IS NULL");
  const uidOf = Object.fromEntries(users.map((u) => [u.user_name, u.id]));
  await bulk("INSERT INTO point_log (user_id, points, note, created_time)", guests.flatMap((g) => [[uidOf[g.email], 15, "新會員註冊禮", dateAdd(-g.first) + " 10:00:00"], ...g.logs.map((l) => [uidOf[g.email], ...l])]));
  await bulk(`INSERT INTO camp_order (order_no, camp_id, orderstatus_id, created_time, orderdate_start, orderdate_end, number_people, total, pay_method,
    contact_name, contact_phone, contact_email, recycle_status, recycle_items, recycle_points, recycle_note, user_id)`, orders.map((o) => [...o.row, uidOf[o.g.email]]));
  const [ids] = await connection.query("SELECT id, order_no FROM camp_order WHERE sandbox_id IS NULL");
  const idOf = Object.fromEntries(ids.map((r) => [r.order_no, r.id]));
  await bulk("INSERT INTO camp_orderdet (camporder_id, tent_id, camp_id, tent_qty, price)", orders.map((o) => [idOf[o.row[0]], ...o.det]));
}

/** 管理者帳號與可領取的優惠代碼（舊資料庫升級時也會補上） */
async function seedAdmin() {
  const [[a]] = await connection.query("SELECT COUNT(*) AS n FROM admin WHERE sandbox_id IS NULL");
  if (!a.n) await connection.execute("INSERT INTO admin (id, name, email, password) VALUES (1, '森活小編', 'admin@example.com', ?)", [await bcrypt.hash("Demo1234!", 10)]);
  const [[p]] = await connection.query("SELECT COUNT(*) AS n FROM promo_code WHERE sandbox_id IS NULL");
  if (!p.n) {
    for (const r of [["ECO50", "回收達人獎勵", 50, 0, "全站", 60], ["GREENCAMP", "森活露營禮", 300, 2000, "訂營", 60], ["SHOP80", "商城小禮", 80, 600, "商城", 60]]) {
      await connection.execute("INSERT INTO promo_code (code, name, discount, min_spend, scope, days_valid) VALUES (?, ?, ?, ?, ?, ?)", r);
    }
  }
}

async function setup() {
  await migrate();
  const seeded = await seed();
  await seedAdmin();
  return seeded;
}

module.exports = { setup, migrate, seed };

if (require.main === module) {
  setup()
    .then((seeded) => { console.log(seeded ? "資料表與基本資料已建立" : "資料表已更新（基本資料已存在）"); return connection.end(); })
    .catch((e) => { console.error(e); process.exit(1); });
}
