// 端對端測試：管理者後台 × 營主 × 會員 串在一起的流程（同一個示範環境）
// 用法：BASE=http://localhost:3002 node e2e/admin-flows.cjs
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const B = process.env.BASE || "http://localhost:3002";

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  global.__p = p;
  const api = async (path) => (await p.request.get(B + "/api" + path)).json();
  const step = async (name, fn) => { process.stdout.write(`・${name} … `); await fn(); console.log("OK"); };
  const ready = () => p.waitForFunction(() => !document.querySelector(".adm-body .loading, main .loading"), null, { timeout: 10000 });
  const login = async (path, url) => {
    await p.goto(B + path);
    await p.waitForFunction(() => document.querySelector("input[type=email]")?.value, null, { timeout: 10000 });
    await p.click(".auth form button[type=submit]");
    await p.waitForURL(url);
  };

  await step("登入頁有三個頁籤，管理者頁籤自動帶入示範帳號", async () => {
    await p.goto(B + "/login");
    await p.click(".toggle button:has-text('管理者')");
    await p.waitForURL(/adminlogin/);
    await p.waitForFunction(() => document.querySelector("input[type=email]")?.value === "admin@example.com");
  });
  await step("管理者登入 → 營運總覽：待審核營地 1、待出貨 1", async () => {
    await login("/adminlogin", /\/admin$/);
    await ready();
    const k = (await api("/admin/dashboard")).kpi;
    assert.equal(k.pendingCamps, 1); assert.equal(k.toShip, 1);
    await p.waitForSelector(".adm-nav a:has-text('營地管理') .cnt:has-text('1')");
    await p.waitForSelector(".alog li:has-text('關西・楓香營地')");
  });
  await step("營地審核：沒填退回原因不能退回 → 填寫後退回", async () => {
    await p.goto(B + "/admin/camps?tab=review"); await ready();
    await p.click(".atable tr:has-text('關西・楓香營地') button:has-text('審核')");
    await p.waitForSelector(".adm-modal h3:has-text('關西・楓香營地')");
    await p.click(".adm-modal .abtn.d");
    await p.waitForSelector(".adm-modal .err:has-text('退回原因')");
    await p.fill(".adm-modal textarea", "請補上衛浴與營位照片");
    await p.click(".adm-modal .abtn.d");
    await p.waitForSelector(".toast:has-text('已退回')");
    const c = (await api("/admin/camps")).find((x) => x.name === "關西・楓香營地");
    assert.equal(c.valid, 3); assert.equal(c.note, "請補上衛浴與營位照片");
  });
  await step("營主看到「已退回」與原因 → 修改後重新送審", async () => {
    await login("/camplogin", /campboss/);
    await p.goto(B + "/campboss/camps"); await ready();
    await p.waitForSelector(".panel:has-text('關西・楓香營地') .ohint:has-text('請補上衛浴與營位照片')");
    await p.click(".panel:has-text('關西・楓香營地') button:has-text('修改並送審')");
    await p.waitForSelector(".ohint.bad"); await ready();
    await p.waitForSelector(".oprev .tg:has-text('新竹')");
    await p.waitForSelector(".oprev .tg:has-text('鐘型帳')");
    await p.click("button:has-text('修改並重新送審')");
    await p.waitForURL(/campboss\/camps$/);
    const list = await api("/campboss/camps");
    assert.equal(list.find((x) => x.name === "關西・楓香營地").valid, 2);
  });
  await step("營主新增加購活動 → 訂位頁可以加購", async () => {
    const wu = (await api("/campboss/camps")).find((x) => x.name === "五峰・樂森營地");
    await p.goto(B + `/campboss/camps/${wu.id}/edit`); await ready();
    await p.click(".panel:has-text('加購活動') button:has-text('新增活動')");
    await p.fill(".modal-in input[placeholder='例如：手做聖誕吊飾']", "淨溪撿拾體驗");
    await p.fill(".modal-in input[placeholder='例如：12 月每週六']", "每週日上午");
    await p.locator(".modal-in input[type=number]").fill("150");
    await p.fill(".modal-in textarea", "跟著營主沿溪撿拾垃圾並分類，完成後可獲得額外點數。");
    await p.click(".modal-in button:has-text('新增並上架')");
    await p.waitForSelector(".oact:has-text('淨溪撿拾體驗')");
    const d = await api(`/camp/${wu.id}`);
    const acts = (d.acts || []).map((a) => a.name);
    assert.ok(acts.includes("淨溪撿拾體驗"), "前台營地頁沒有新活動：" + acts.join(","));
  });
  await step("管理者審核通過 → 營地出現在前台營地列表", async () => {
    await p.goto(B + "/admin/camps?tab=review"); await ready();
    await p.click(".atable tr:has-text('關西・楓香營地') button:has-text('審核')");
    await p.click(".adm-modal button:has-text('審核通過')");
    await p.waitForSelector(".toast:has-text('審核通過')");
    const r = await api("/search?q=" + encodeURIComponent("楓香"));
    assert.ok(r.camps.some((c) => c.name === "關西・楓香營地"), "前台沒有新營地");
  });
  await step("設定主打標籤 → 前台營地卡片出現主打緞帶", async () => {
    await p.goto(B + "/admin/camps?tab=on"); await ready();
    await p.selectOption(".atable tr:has-text('關西・楓香營地') select", "2");
    await p.waitForSelector(".toast:has-text('標籤已更新')");
    await p.goto(B + "/camplist"); await p.waitForSelector(".card");
    await p.waitForSelector(".card:has-text('關西') .ribbon:has-text('主打')", { timeout: 8000 });
  });
  await step("商品訂單出貨 → 會員訂單顯示已出貨", async () => {
    await p.goto(B + "/admin/orders?st=ship"); await ready();
    const no = (await api("/admin/orders?st=ship"))[0].no;
    await p.click(`.atable tr:has-text('${no}') button:has-text('出貨')`);
    await p.click(".modal-in .btn-p");
    await p.waitForSelector(".toast:has-text('已標記出貨')");
    await login("/login", (u) => !/login/.test(u.pathname));
    const o = await api("/member/orders");
    const mine = (o.data || o).find((x) => x.no === no);
    assert.ok(mine && /出貨/.test(mine.st || mine.status), "會員訂單狀態沒更新：" + JSON.stringify(mine));
  });
  await step("補發點數 → 會員點數同步增加，點數紀錄有原因", async () => {
    const before = (await api("/member/points")).points;
    await p.goto(B + "/admin/members?scope=sandbox&q=林小葉"); await ready();
    await p.click(".atable tr:has-text('林小葉') button:has-text('查看')");
    await p.fill(".adm-modal input[type=number]", "20");
    await p.fill(".adm-modal input[placeholder='例如：客服補償']", "客服補償");
    await p.click(".adm-modal button:has-text('確認調整')");
    await p.waitForSelector(".toast:has-text('已補發 20 點')");
    const after = (await api("/member/points")).points;
    assert.equal(after, before + 20);
  });
  await step("建立優惠代碼 → 會員輸入代碼領取", async () => {
    await p.goto(B + "/admin/promos"); await ready();
    await p.click("button:has-text('建立代碼')");
    await p.fill(".adm-modal input[placeholder='例如 SUMMER300']", "summer300");
    await p.fill(".adm-modal input[placeholder='例如 夏季露營禮']", "夏季露營禮");
    await p.locator(".adm-modal input[type=number]").nth(0).fill("300");
    await p.locator(".adm-modal input[type=number]").nth(1).fill("2000");
    await p.click(".adm-modal button:has-text('建立')");
    await p.waitForSelector(".atable tr:has-text('SUMMER300')");
    const csrf = (await ctx.cookies()).find((c) => c.name === "csrf")?.value;
    const r = await p.request.post(B + "/api/member/coupons", { data: { code: "SUMMER300" }, headers: { "x-csrf-token": csrf, origin: B } });
    assert.ok(r.ok(), "領取失敗：" + (await r.text()));
    await p.goto(B + "/admin/promos"); await ready();
    await p.waitForSelector(".atable tr:has-text('SUMMER300') td:has-text('1／0')");
  });
  await step("隱藏評價 → 前台評價則數即時減少", async () => {
    const before = await api("/camp/7");
    const n0 = before.rv;
    await p.goto(B + "/admin/reviews?q=都蘭"); await ready();
    await p.locator(".atable tr button:has-text('隱藏')").first().click();
    await p.waitForSelector(".toast:has-text('已隱藏')");
    const after = await api("/camp/7");
    assert.equal(after.rv, n0 - 1);
  });
  await step("新增商品 → 前台商城看得到；下架後消失", async () => {
    await p.goto(B + "/admin/products/new"); await ready();
    await p.locator(".afld:has-text('商品名稱') input").fill("蜂蠟保鮮布三入");
    await p.locator(".afld:has-text('售價') input").fill("450");
    await p.locator(".afld:has-text('商品介紹') textarea").fill("可重複使用的蜂蠟保鮮布，取代一次性保鮮膜。");
    await p.click("button:has-text('新增並上架')");
    await p.waitForURL(/admin\/products$/);
    const find = async () => (await api("/search?q=" + encodeURIComponent("蜂蠟"))).products.some((x) => x.name === "蜂蠟保鮮布三入");
    assert.ok(await find(), "前台找不到新商品");
    await p.click(".atable tr:has-text('蜂蠟保鮮布三入') .aswitch");
    await p.waitForSelector(".toast:has-text('已下架')");
    assert.ok(!(await find()), "下架後前台還看得到");
  });
  await step("操作紀錄：篩選角色、分類、日期都正確", async () => {
    const all = await api("/admin/logs?cat=上架");
    assert.ok(all.data.every((l) => l.cat === "上架") && all.total > 0);
    const adm = await api("/admin/logs?role=admin&cat=上架");
    assert.ok(adm.data.some((l) => l.action === "camp.approve" && l.target === "關西・楓香營地"));
    assert.ok(adm.data.every((l) => l.role === "admin"));
    const own = await api("/admin/logs?role=owner&cat=上架");
    assert.ok(own.data.some((l) => l.action === "act.create" && l.target === "淨溪撿拾體驗"));
    const t = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
    const today = await api(`/admin/logs?from=${t}&to=${t}`);
    assert.ok(today.data.every((l) => l.at.slice(0, 10) === t));
    const orders = await api("/admin/logs?cat=下單");
    assert.ok(orders.data.some((l) => l.action === "order.ship"));
    await p.goto(B + "/admin/logs?role=admin&cat=上架"); await ready();
    await p.waitForSelector(".atable td:has-text('關西・楓香營地')");
  });
  await step("登出管理後台 → 回到 /admin 會被導到管理者登入", async () => {
    await p.goto(B + "/admin"); await ready();
    await p.click(".adm-who button:has-text('登出')");
    await p.click(".modal-in .btn-p");
    await p.waitForURL(B + "/");
    await p.goto(B + "/admin");
    await p.waitForURL(/adminlogin/);
  });

  assert.deepEqual(errors, [], "頁面錯誤：" + errors.join("\n"));
  console.log("全部通過");
  await browser.close();
})().catch(async (e) => { console.error("\n失敗：", e.message); try { const pg = global.__p; if (pg) { await pg.screenshot({ path: process.env.SHOT || "/tmp/e2e-fail.png" }); console.error("URL", pg.url()); } } catch {} process.exit(1); });
