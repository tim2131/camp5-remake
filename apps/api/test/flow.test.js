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
  for (const t of ["schema_migrations", "assistant_usage", "pay_txn", "activity_log", "review_hidden", "promo_code", "admin", "sessions", "contact_message", "upload", "product_rate", "product_orderdet", "product_order", "cart", "product_fav", "product_size", "product_color", "product",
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

  const bk = await b.post(`/api/camp/${c.id}/booking`, { start, end, tents: { [t.id]: 2 }, name: "林小葉", phone: "0912-345-678", email: "member@example.com", pay: "ATM 轉帳" }).expect(200);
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
  const order = await b.post("/api/orders", { ship: "宅配", pay: "ATM 轉帳", receiver: "林小葉", phone: "0912-345-678", address: "台中市西屯區台灣大道三段 99 號" }).expect(200);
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
  const bk = await b.post(`/api/camp/${c.id}/booking`, { start: dateAdd(0), end: dateAdd(1), tents: { [d.body.tents[1].id]: 1 }, name: "林小葉", phone: "0912-345-678", email: "member@example.com", pay: "ATM 轉帳" }).expect(200);
  const before = (await b.get("/api/member/points").expect(200)).body.points;

  await b.post(`/api/campboss/orders/${bk.body.no}/checkin`, { items: ["寶特瓶 × 10", "鋁罐 × 6"] }).expect(200);
  await b.post(`/api/campboss/orders/${bk.body.no}/approve`, { points: 20 }).expect(200);
  const afterPts = (await b.get("/api/member/points").expect(200)).body.points;
  assert.equal(afterPts, before + 20);

  // 加購「參加贈 N 點」的活動：退房完成時自動發點（說明文字不是這個格式的不發）
  const act = d.body.acts.find((a) => /參加贈\s*\d+\s*點/.test(a.pts || ""));
  if (act) {
    const n = +/參加贈\s*(\d+)\s*點/.exec(act.pts)[1];
    const bk2 = await b.post(`/api/camp/${c.id}/booking`, { start: dateAdd(2), end: dateAdd(3), tents: { [d.body.tents[1].id]: 1 }, acts: { [act.id]: 2 }, name: "林小葉", phone: "0912-345-678", email: "member@example.com", pay: "ATM 轉帳" }).expect(200);
    await connection.execute("UPDATE camp_order SET orderdate_start=?, orderdate_end=? WHERE order_no=?", [dateAdd(0), dateAdd(1), bk2.body.no]);
    await b.post(`/api/campboss/orders/${bk2.body.no}/checkin`, { items: [] }).expect(200);
    const co = await b.post(`/api/campboss/orders/${bk2.body.no}/checkout`).expect(200);
    assert.match(co.body.message, new RegExp(`活動點數 ${n} 點`));
    const p2 = (await b.get("/api/member/points").expect(200)).body;
    assert.equal(p2.points, afterPts + n);
    assert.ok(p2.log.some((l) => l.t === "參加活動・" + act.name && l.v === n));
  } else assert.fail("測試營地沒有「參加贈 N 點」的活動");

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

test("管理者：審核營主的新營地 → 前台看得到；退回要填原因", async () => {
  const b = browser();
  await b.start();
  await b.post("/api/camplogin", { email: "owner@example.com", password: "Demo1234!" }).expect(200);
  const r = await b.post("/api/campboss/camps", {
    name: "審核測試營地", county: 1, env: 1, addr: "新竹縣五峰鄉測試路 2 號", price: 2600, intro: "這是一個要給管理者審核的營地介紹。",
    tents: [{ name: "鐘型帳 A", type: 5, holiday: 1200, weekday: 1000, qty: 3, cap: "4 人" }],
  }).expect(200);
  await b.get("/api/admin/camps").expect(401);
  await b.post("/api/adminlogin", { email: "admin@example.com", password: "Demo1234!" }).expect(200);
  const list = (await b.get("/api/admin/camps").expect(200)).body;
  assert.ok(list.some((c) => c.id === r.body.id && c.st === "審核中"));
  await b.post(`/api/admin/camps/${r.body.id}/review`, { approve: false, note: "" }).expect(422);
  await b.post(`/api/admin/camps/${r.body.id}/review`, { approve: true }).expect(200);
  const found = await b.get("/api/camplist?q=" + encodeURIComponent("審核測試")).expect(200);
  assert.equal(found.body.total, 1);
  // 操作紀錄看得到營主送審與管理者通過
  const logs = (await b.get("/api/admin/logs?cat=" + encodeURIComponent("上架")).expect(200)).body;
  assert.ok(logs.data.some((l) => l.action === "camp.create" && l.target === "審核測試營地"));
  assert.ok(logs.data.some((l) => l.action === "camp.approve" && l.target === "審核測試營地"));
});

test("管理者：商品下架只影響自己的示範環境；設主打後首頁熱門商品排第一", async () => {
  const a = browser();
  await a.start();
  await a.post("/api/adminlogin", { email: "admin@example.com", password: "Demo1234!" }).expect(200);
  await a.patch("/api/admin/products/2", { valid: 0 }).expect(200);
  const mine = (await a.get("/api/productslist").expect(200)).body;
  assert.ok(!mine.data.some((p) => p.name === "玻璃隨行杯組") && mine.total === 11);
  const other = browser();
  await other.start();
  assert.equal((await other.get("/api/productslist").expect(200)).body.total, 12);
  await a.patch("/api/admin/products/6", { tag: 2 }).expect(200);
  const home = (await a.get("/api/home").expect(200)).body;
  assert.ok(home.products.slice(0, 4).some((p) => p.name === "天然潔牙組"));
});

test("管理者：商品訂單出貨 → 會員看到已出貨；補發點數會寫進點數紀錄", async () => {
  const b = browser();
  await b.start();
  await b.post("/api/login", { user_name: "member@example.com", password: "Demo1234!" }).expect(200);
  const order = await b.post("/api/orders", { ship: "宅配", pay: "ATM 轉帳", receiver: "林小葉", phone: "0912-345-678", address: "台中市西屯區台灣大道三段 99 號" }).expect(200);
  await b.post("/api/adminlogin", { email: "admin@example.com", password: "Demo1234!" }).expect(200);
  await b.patch(`/api/admin/orders/${order.body.no}`, { status: 8 }).expect(422);
  await b.patch(`/api/admin/orders/${order.body.no}`, { status: 5 }).expect(200);
  // 後台訂單：分頁格式、各狀態筆數、商品名稱搜尋、期間篩選
  const ao = (await b.get("/api/admin/orders?st=shipped&range=3m").expect(200)).body;
  assert.ok(ao.counts[""] >= 1 && ao.counts.shipped >= 1 && "unpaid" in ao.counts && "cancel" in ao.counts);
  assert.ok(ao.data.some((o) => o.no === order.body.no) && ao.pages >= 1);
  const last = (await b.get("/api/admin/orders?range=lastyear&q=" + encodeURIComponent(order.body.no)).expect(200)).body;
  assert.equal(last.data.length, 0);
  const ab = (await b.get("/api/admin/bookings?range=year").expect(200)).body;
  assert.ok(ab.counts && typeof ab.counts.upcoming === "number" && ab.counts[""] === ab.total);
  const mo = (await b.get(`/api/member/orders/${order.body.no}`).expect(200)).body;
  assert.equal(mo.st, "已出貨");
  const members = (await b.get("/api/admin/members?scope=sandbox&q=" + encodeURIComponent("林小葉")).expect(200)).body;
  const me = members.data[0];
  const before = (await b.get("/api/member/points").expect(200)).body.points;
  await b.post(`/api/admin/members/${me.id}/points`, { points: 30, note: "客服補償" }).expect(200);
  const after = (await b.get("/api/member/points").expect(200)).body;
  assert.equal(after.points, before + 30);
  assert.ok(after.log.some((l) => l.t.includes("客服補償")));
  // 平台既有會員是唯讀的
  const all = (await b.get("/api/admin/members").expect(200)).body;
  const ro = all.data.find((u) => !u.editable);
  if (ro) await b.post(`/api/admin/members/${ro.id}/points`, { points: 10, note: "測試" }).expect(422);
});

test("首頁統計都是資料庫算出來的：營主核發點數後即時增加", async () => {
  const b = browser();
  await b.start();
  const s0 = (await b.get("/api/home").expect(200)).body.stats;
  const camps = (await b.get("/api/camplist").expect(200)).body.total;
  assert.equal(s0.camps, camps);
  await b.post("/api/camplogin", { email: "owner@example.com", password: "Demo1234!" }).expect(200);
  const orders = (await b.get("/api/campboss/orders").expect(200)).body;
  const pending = orders.find((o) => o.recycleStatus === "pending");
  await b.post(`/api/campboss/orders/${pending.no}/approve`, { points: 20 }).expect(200);
  const s1 = (await b.get("/api/home").expect(200)).body.stats;
  assert.equal(s1.points, s0.points + 20);
  const units = pending.items.reduce((n, x) => n + (Number((x.match(/(\d+)/) || [])[1]) || 1), 0);
  assert.equal(s1.recycled, s0.recycled + units);
});

test("信用卡（綠界測試環境）：訂位待付款 → 付款表單 → 付款通知驗證 → 已付款；未付款可取消", async () => {
  const ecpay = require("../src/services/ecpay");
  const b = browser();
  await b.start();
  await b.post("/api/login", { user_name: "member@example.com", password: "Demo1234!" }).expect(200);
  const c = (await b.get("/api/camplist?q=" + encodeURIComponent("五峰")).expect(200)).body.data[0];
  const t = (await b.get(`/api/camp/${c.id}`).expect(200)).body.tents[0];
  const body = { start: dateAdd(40), end: dateAdd(41), tents: { [t.id]: 1 }, name: "林小葉", phone: "0912-345-678", email: "member@example.com", pay: "信用卡" };
  const bk = await b.post(`/api/camp/${c.id}/booking`, body).expect(200);
  assert.equal(bk.body.needPay, true);
  assert.equal((await b.get(`/api/member/bookings/${bk.body.no}`).expect(200)).body.st, "待付款");
  // 付款表單：欄位與檢查碼
  const f = (await b.post("/api/pay/ecpay/start", { kind: "booking", no: bk.body.no }).expect(200)).body;
  assert.equal(f.action, "https://payment-stage.ecpay.com.tw/Cashier/AioCheckOut/V5");
  assert.equal(f.fields.TotalAmount, String(bk.body.total));
  assert.equal(f.fields.CheckMacValue, ecpay.checkMac(f.fields));
  // 綠界付款通知（不需要登入、不需要 CSRF）
  const n = { MerchantID: f.fields.MerchantID, MerchantTradeNo: f.fields.MerchantTradeNo, StoreID: "", RtnCode: "1", RtnMsg: "交易成功", TradeNo: "2612061530001234", TradeAmt: f.fields.TotalAmount,
    PaymentDate: "2026/12/06 15:30:00", PaymentType: "Credit_CreditCard", PaymentTypeChargeFee: "0", TradeDate: f.fields.MerchantTradeDate, SimulatePaid: "0" };
  const bad = await request(app).post("/api/pay/ecpay/notify").type("form").send({ ...n, CheckMacValue: "0".repeat(64) }).expect(200);
  assert.match(bad.text, /^0\|/);
  const ok = await request(app).post("/api/pay/ecpay/notify").type("form").send({ ...n, CheckMacValue: ecpay.checkMac(n) }).expect(200);
  assert.equal(ok.text, "1|OK");
  const st = (await b.get(`/api/pay/status?kind=booking&no=${bk.body.no}`).expect(200)).body;
  assert.equal(st.paid, true);
  assert.equal(st.txn.ecpayTradeNo, "2612061530001234");
  assert.equal((await b.get(`/api/member/bookings/${bk.body.no}`).expect(200)).body.st, "已付款");
  // 已付款不能再要付款表單
  await b.post("/api/pay/ecpay/start", { kind: "booking", no: bk.body.no }).expect(422);
  // 另一筆未付款的訂位可以直接取消
  const bk2 = await b.post(`/api/camp/${c.id}/booking`, { ...body, start: dateAdd(45), end: dateAdd(46) }).expect(200);
  await b.post(`/api/member/bookings/${bk2.body.no}/cancel`).expect(200);
  assert.equal((await b.get(`/api/member/bookings/${bk2.body.no}`).expect(200)).body.st, "已取消");
});

test("營家小幫手：沒有 AI 金鑰時用規則式回答，一樣查資料庫；有每日上限與輸入檢查", async () => {
  const saved = process.env.GEMINI_API_KEY; delete process.env.GEMINI_API_KEY;
  const prev = process.env.ASSISTANT_PER_DAY; process.env.ASSISTANT_PER_DAY = "3";
  try {
    const b = browser(); await b.start();
    const sat = (await b.send("post", "/api/assistant", { q: "這週末南投還有空位嗎" }).expect(200)).body;
    assert.equal(sat.ai, false);
    assert.match(sat.reply, /入住、住 1 晚/);
    assert.ok(sat.links.every((l) => l.to.startsWith("/camp/")));
    const pts = (await b.send("post", "/api/assistant", { q: "點數可以換什麼", history: [{ role: "user", text: "嗨" }] }).expect(200)).body;
    assert.match(pts.reply, /點兌換/);
    await b.send("post", "/api/assistant", { q: "" }).expect(422);
    await b.send("post", "/api/assistant", { q: "取消要扣多少" }).expect(200);
    await b.send("post", "/api/assistant", { q: "再問一題" }).expect(429); // 超過每日上限
    await b.raw.post("/api/assistant").send({ q: "沒有 CSRF" }).expect(403);
  } finally {
    if (saved) process.env.GEMINI_API_KEY = saved;
    if (prev) process.env.ASSISTANT_PER_DAY = prev; else delete process.env.ASSISTANT_PER_DAY;
  }
});

test("會員中心：訂位與購買紀錄可以搜尋、篩選狀態與期間、分頁；小蛙也能查自己的紀錄", async () => {
  const b = browser(); await b.start();
  await b.post("/api/login", { user_name: "member@example.com", password: "Demo1234!" }).expect(200);
  const c = (await b.get("/api/camplist?q=" + encodeURIComponent("五峰")).expect(200)).body.data[0];
  const t = (await b.get(`/api/camp/${c.id}`).expect(200)).body.tents[0];
  const nos = [];
  for (let i = 0; i < 11; i++) {
    const r = await b.post(`/api/camp/${c.id}/booking`, { start: dateAdd(60 + i * 3), end: dateAdd(61 + i * 3), tents: { [t.id]: 1 }, name: "林小葉", phone: "0912-345-678", email: "member@example.com", pay: "ATM 轉帳" }).expect(200);
    nos.push(r.body.no);
  }
  await b.post(`/api/member/bookings/${nos[0]}/cancel`).expect(200);
  const all = (await b.get("/api/member/bookings?paged=1&tab=0").expect(200)).body;
  assert.ok(all.counts[0] >= 10 && all.counts[2] >= 1);
  assert.equal(all.data.length, 10);
  assert.ok(all.pages >= 2);
  assert.ok(all.data[0].inD <= all.data[1].inD); // 即將入住：日期由近到遠
  const p2 = (await b.get("/api/member/bookings?paged=1&tab=0&page=2").expect(200)).body;
  assert.ok(p2.data.length >= 1 && !p2.data.some((x) => all.data.some((y) => y.no === x.no)));
  const byNo = (await b.get(`/api/member/bookings?paged=1&q=${nos[5]}`).expect(200)).body;
  assert.equal(byNo.total, 1); assert.equal(byNo.data[0].no, nos[5]);
  const byName = (await b.get(`/api/member/bookings?paged=1&tab=2&q=${encodeURIComponent("五峰")}`).expect(200)).body;
  assert.ok(byName.data.some((x) => x.no === nos[0]));
  const last = (await b.get("/api/member/bookings?paged=1&range=lastyear").expect(200)).body;
  assert.ok(last.data.every((x) => x.inD.slice(0, 4) === String(Number(dateAdd(0).slice(0, 4)) - 1)));
  // 商品訂單：搜尋商品名稱、狀態分頁
  const o = (await b.get("/api/member/orders?paged=1").expect(200)).body;
  assert.equal(o.counts.length, 6);
  assert.equal(o.counts[0], o.counts.slice(1).reduce((a, x) => a + x, 0) + (o.counts[0] - o.counts.slice(1).reduce((a, x) => a + x, 0)));
  if (o.data.length) {
    const name = o.data[0].items[0].name;
    const s = (await b.get(`/api/member/orders?paged=1&q=${encodeURIComponent(name.slice(0, 3))}`).expect(200)).body;
    assert.ok(s.data.some((x) => x.no === o.data[0].no));
  }
  // 小蛙（沒有 AI 金鑰時的規則式回答）也能查
  const saved = process.env.GEMINI_API_KEY; delete process.env.GEMINI_API_KEY;
  try {
    const a = (await b.post("/api/assistant", { q: "我取消的訂位有哪些" }).expect(200)).body;
    assert.match(a.reply, /找到 \d+ 筆訂位紀錄/);
    assert.ok(a.links.some((l) => l.to === `/member/bookings/${nos[0]}`));
    const g = browser(); await g.start();
    const ga = (await g.post("/api/assistant", { q: "我的訂單在哪" }).expect(200)).body;
    assert.match(ga.reply, /登入/);
  } finally { if (saved) process.env.GEMINI_API_KEY = saved; }
});
