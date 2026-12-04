// 建立資料表並寫入基本資料（營地、帳型、活動、商品、評價、示範營主）
// 用法：npm run db:setup（可重複執行；已有資料就不會重寫）
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const connection = require("../utils/db");

const C = require("./content.json");

async function migrate() {
  const dir = path.join(__dirname, "migrations");
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
    const sql = fs.readFileSync(path.join(dir, f), "utf8")
      .split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
    for (const stmt of sql.split(/;\s*\n/).map((s) => s.trim()).filter(Boolean)) {
      await connection.query(stmt);
    }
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
        c.alt, c.pet ? 1 : 0, c.theme, c.fav, c.rv, c.stars, c.id === 10 ? 0 : 1],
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
      [p.id, pcatId[p.cat], p.name, TAG[p.tag] || 0, p.price, p.old || 0, p.pts, p.desc, JSON.stringify(p.feats), JSON.stringify(p.spec), 50, p.fav, p.rv, p.stars],
    );
    for (const [i, col] of p.colors.entries()) await connection.execute("INSERT INTO product_color (product_id, color, hex, img, sort) VALUES (?, ?, ?, ?, ?)", [p.id, col.n, col.c, col.img, i]);
    for (const [i, s] of p.sizes.entries()) await connection.execute("INSERT INTO product_size (product_id, size, sort) VALUES (?, ?, ?)", [p.id, s, i]);
  }

  // 評價（示範用的其他旅客）
  for (const c of C.CAMPS) {
    for (const r of C.REVIEWS) {
      await connection.execute("INSERT INTO camp_rate (camp_id, reviewer_name, camp_comment, camp_stars, created_time) VALUES (?, ?, ?, ?, ?)",
        [c.id, r.u, r.t, r.s, r.d.replace(/\//g, "-")]);
    }
  }
  const pReviews = [
    ["林**", 5, "2026-11-20", "質感很好，收起來真的很小，露營帶著走很方便。"],
    ["陳**", 4, "2026-11-02", "顏色跟照片一樣，清洗也容易。"],
    ["黃**", 5, "2026-10-18", "用點數兌換的，很划算！"],
    ["張**", 4, "2026-09-30", "出貨很快，包裝也是環保材質。"],
  ];
  for (const p of C.PRODUCTS) for (const [u, s, d, t] of pReviews) {
    await connection.execute("INSERT INTO product_rate (product_id, reviewer_name, product_comment, product_stars, comment_time) VALUES (?, ?, ?, ?, ?)", [p.id, u, t, s, d]);
  }
  return true;
}

async function setup() {
  await migrate();
  return seed();
}

module.exports = { setup, migrate, seed };

if (require.main === module) {
  setup()
    .then((seeded) => { console.log(seeded ? "資料表與基本資料已建立" : "資料表已更新（基本資料已存在）"); return connection.end(); })
    .catch((e) => { console.error(e); process.exit(1); });
}
