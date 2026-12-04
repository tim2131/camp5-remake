// API 整合測試：npm test（需要 camp5_test 資料庫，預設 mysql://camp5:camp5@127.0.0.1:3306/camp5_test）
process.env.NODE_ENV = "test";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const connection = require("../src/utils/db");
const { setup } = require("../src/db/setup");
const { createApp } = require("../src/app");
const { dateAdd } = require("../src/utils/format");

let app;
/** 模擬一個瀏覽器：保留 cookie，非 GET 請求自動帶 CSRF token */
function browser() {
  const agent = request.agent(app);
  let csrf = "";
  const b = {
    async start() { const r = await agent.get("/api/session").expect(200); csrf = r.body.csrf; return r.body; },
    get: (u) => agent.get(u),
    send: (method, u, body) => agent[method](u).set("x-csrf-token", csrf).send(body || {}),
    post: (u, body) => b.send("post", u, body),
    put: (u, body) => b.send("put", u, body),
    patch: (u, body) => b.send("patch", u, body),
    del: (u) => b.send("delete", u),
    raw: agent,
    csrf: () => csrf,
  };
  return b;
}

before(async () => {
  for (const t of ["sessions", "contact_message", "upload", "product_rate", "product_orderdet", "product_order", "cart", "product_fav", "product_size", "product_color", "product",
    "camp_rate", "add_act_orderdet", "camp_orderdet", "camp_order", "camp_fav", "coupon", "point_log", "user", "add_act_intro", "tent", "camp_facility", "camp_pic", "camp",
    "camp_owner", "product_cate_big", "order_status", "tent_cate1", "camp_cate1", "camp_county", "camp_region", "sandbox"]) {
    await connection.query("DROP TABLE IF EXISTS `" + t + "`");
  }
  await setup();
  app = createApp();
});
after(() => connection.end());

test("沒有 CSRF token 的寫入請求會被擋", async () => {
  const b = browser();
  await b.start();
  await b.raw.post("/api/login").send({ user_name: "member@example.com", password: "Demo1234!" }).expect(403);
});

test("會員：登入、錯誤密碼、看營地、訂位、優惠券、取消", async () => {
  const b = browser();
  await b.start();
  await b.post("/api/login", { user_name: "member@example.com", password: "wrong-pass1" }).expect(400);
  const login = await b.post("/api/login", { user_name: "member@example.com", password: "Demo1234!" }).expect(200);
  assert.equal(login.body.data.name, "林小葉");

  const list = await b.get("/api/camplist").expect(200);
  assert.ok(list.body.total >= 10);
  const c = (await b.get("/api/camplist?q=" + encodeURIComponent("五峰")).expect(200)).body.data[0];
  const detail = await b.get(`/api/camp/${c.id}`).expect(200);
  assert.ok(detail.body.tents.length >= 3);

  const start = dateAdd(30), end = dateAdd(32);
  const t = detail.body.tents[0];
  const q = await b.post(`/api/camp/${c.id}/quote`, { start, end, tents: { [t.id]: 1 }, coupon: "CAMP500" }).expect(200);
  assert.ok(q.body.total > 0);
  // 未達低消的優惠券不會折抵
  if (q.body.sum - q.body.disc < 2000) assert.equal(q.body.off, 0);

  const bk = await b.post(`/api/camp/${c.id}/booking`, { start, end, tents: { [t.id]: 2 }, name: "林小葉", phone: "0912-345-678", email: "member@example.com", pay: "信用卡" }).expect(200);
  assert.match(bk.body.no, /^CB/);
  const mine = await b.get("/api/member/bookings").expect(200);
  assert.ok(mine.body.some((x) => x.no === bk.body.no && x.st === "已付款"));
  await b.post(`/api/member/bookings/${bk.body.no}/cancel`).expect(200);
  const after = await b.get(`/api/member/bookings/${bk.body.no}`).expect(200);
  assert.equal(after.body.st, "已取消");
});

test("超訂會被擋（同時段帳數不足）", async () => {
  const b = browser();
  await b.start();
  await b.post("/api/login", { user_name: "member@example.com", password: "Demo1234!" }).expect(200);
  const list = await b.get("/api/camplist").expect(200);
  const c = list.body.data[0];
  const d = await b.get(`/api/camp/${c.id}`).expect(200);
  const t = d.body.tents[0];
  await b.post(`/api/camp/${c.id}/quote`, { start: dateAdd(40), end: dateAdd(41), tents: { [t.id]: t.qty + 1 } }).expect(409);
});

test("商城：購物車、點數兌換、下單扣點、訪客沒有購物車", async () => {
  const guest = browser();
  await guest.start();
  await guest.get("/api/cart").expect(401);

  const b = browser();
  await b.start();
  await b.post("/api/login", { user_name: "member@example.com", password: "Demo1234!" }).expect(200);
  const before = (await b.get("/api/member/points").expect(200)).body.points;
  const cart = await b.get("/api/cart").expect(200);
  assert.equal(cart.body.items.length, 3);
  const redeemPts = cart.body.pts;
  await b.post("/api/cart", { pid: 11, qty: 1 }).expect(200);
  const order = await b.post("/api/orders", { ship: "宅配", pay: "信用卡", receiver: "林小葉", phone: "0912-345-678", address: "台中市西屯區台灣大道三段 99 號" }).expect(200);
  assert.match(order.body.no, /^PO/);
  const afterPts = (await b.get("/api/member/points").expect(200)).body.points;
  assert.equal(afterPts, before - redeemPts);
  assert.equal((await b.get("/api/cart").expect(200)).body.items.length, 0);
});

test("營主：只看得到自己的訂單；入住 → 審核回收 → 會員點數增加", async () => {
  const b = browser();
  await b.start();
  await b.post("/api/login", { user_name: "member@example.com", password: "Demo1234!" }).expect(200);
  // 會員訂一筆今天入住的
  const camps = (await b.get("/api/campboss/camps").expect(401));
  assert.ok(camps);
  await b.post("/api/camplogin", { email: "owner@example.com", password: "Demo1234!" }).expect(200);
  const own = await b.get("/api/campboss/camps").expect(200);
  const c = own.body.find((x) => x.valid === 1);
  const d = await b.get(`/api/camp/${c.id}`).expect(200);
  const bk = await b.post(`/api/camp/${c.id}/booking`, { start: dateAdd(0), end: dateAdd(1), tents: { [d.body.tents[1].id]: 1 }, name: "林小葉", phone: "0912-345-678", email: "member@example.com", pay: "信用卡" }).expect(200);
  const before = (await b.get("/api/member/points").expect(200)).body.points;

  await b.post(`/api/campboss/orders/${bk.body.no}/checkin`, {}).expect(200);
  await b.post(`/api/campboss/orders/${bk.body.no}/approve`, { points: 20 }).expect(200);
  const afterPts = (await b.get("/api/member/points").expect(200)).body.points;
  assert.equal(afterPts, before + 20);

  // 另一位訪客的營主看不到這筆訂單
  const other = browser();
  await other.start();
  await other.post("/api/camplogin", { email: "owner@example.com", password: "Demo1234!" }).expect(200);
  await other.get(`/api/campboss/orders/${bk.body.no}`).expect(404);
});

test("營主新增營地：審核中，不會出現在前台", async () => {
  const b = browser();
  await b.start();
  await b.post("/api/camplogin", { email: "owner@example.com", password: "Demo1234!" }).expect(200);
  const r = await b.post("/api/campboss/camps", {
    name: "測試・新營地", county: 1, env: 1, addr: "新竹縣五峰鄉測試路 1 號", price: 2500, intro: "這是一個測試用的新營地介紹文字。",
    tents: [{ name: "鐘型帳 A", type: 5, holiday: 1200, weekday: 1000, qty: 3, cap: "4 人" }],
  }).expect(200);
  assert.equal(r.body.st, "審核中");
  const list = await b.get("/api/camplist?q=" + encodeURIComponent("測試")).expect(200);
  assert.equal(list.body.total, 0);
  await b.get(`/api/camp/${r.body.id}`).expect(200); // 營主自己可以預覽
});

test("註冊：送 15 點與新會員優惠券；SQL 注入字串不會出事", async () => {
  const b = browser();
  await b.start();
  await b.post("/api/signup", { name: "新會員", user_name: "new@example.com", password: "Abcd1234", repassword: "Abcd1234" }).expect(200);
  await b.post("/api/signup", { name: "新會員", user_name: "new@example.com", password: "Abcd1234", repassword: "Abcd1234" }).expect(400);
  await b.post("/api/login", { user_name: "new@example.com", password: "Abcd1234" }).expect(200);
  const pts = await b.get("/api/member/points").expect(200);
  assert.equal(pts.body.points, 15);
  const cps = await b.get("/api/member/coupons").expect(200);
  assert.ok(cps.body.some((c) => c.code === "WELCOME100"));
  await b.get("/api/camplist?q=" + encodeURIComponent("' OR 1=1 --")).expect(200);
  await b.post("/api/login", { user_name: "x@x.com' OR '1'='1", password: "x" }).expect(422);
});

test("連續輸錯密碼 5 次會鎖定", async () => {
  const b = browser();
  await b.start();
  for (let i = 0; i < 5; i++) await b.post("/api/login", { user_name: "member@example.com", password: "bad-pass-" + i }).expect(400);
  await b.post("/api/login", { user_name: "member@example.com", password: "Demo1234!" }).expect(423);
});
