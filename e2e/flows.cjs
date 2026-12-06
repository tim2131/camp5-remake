// 端對端測試：用真的瀏覽器走一次主要流程（需要先 npm run build、npm start，並安裝 playwright）
// 用法：BASE=http://localhost:3002 node e2e/flows.cjs
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const B = process.env.BASE || "http://localhost:3002";

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const newPage = async (vp = { width: 1280, height: 860 }) => {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    return p;
  };
  const step = async (name, fn) => { process.stdout.write(`・${name} … `); await fn(); console.log("OK"); };

  const p = await newPage();
  await step("訪客沒有購物車：點購物車跳出請先登入", async () => {
    await p.goto(B + "/");
    await p.click(".nav-cart");
    await p.waitForSelector(".modal-in h3:has-text('請先登入')");
    await p.keyboard.press("Escape");
  });
  await step("註冊新會員 → 自動帶入帳號登入 → 有 15 點", async () => {
    await p.goto(B + "/signupuser");
    await p.fill("input[autocomplete=name]", "測試森友");
    await p.fill("input[type=email]", "e2e@example.com");
    const pw = p.locator("input[type=password]");
    await pw.nth(0).fill("Abcd1234"); await pw.nth(1).fill("Abcd1234");
    await p.click("button.ck");
    await p.click("form button[type=submit]");
    await p.waitForURL(/signup\/ok/);
    await p.click("text=前往登入");
    await p.waitForURL(/login/);
    assert.equal(await p.inputValue("input[type=email]"), "e2e@example.com");
    await p.fill("input[type=password]", "Abcd1234");
    await p.click("form button[type=submit]");
    await p.waitForURL(B + "/");
    await p.goto(B + "/member/points");
    await p.waitForSelector(".ptsbig b");
    assert.match(await p.textContent(".ptsbig"), /15/);
  });
  await step("登出", async () => {
    await p.click(".nav-ava"); await p.click(".lo2"); await p.click(".modal-in .btn-p");
    await p.waitForSelector(".nav-login");
  });
  await step("忘記密碼 → 重設 → 用新密碼登入", async () => {
    await p.goto(B + "/Forgotpw");
    await p.fill("input[type=email]", "e2e@example.com");
    await p.click("form button[type=submit]");
    await p.waitForURL(/code/);
    const pw = p.locator("input[type=password]");
    await pw.nth(0).fill("Newpass99"); await pw.nth(1).fill("Newpass99");
    await p.click("form button[type=submit]");
    await p.waitForURL(/login/);
    await p.fill("input[type=email]", "e2e@example.com"); await p.fill("input[type=password]", "Newpass99");
    await p.click("form button[type=submit]");
    await p.waitForURL(B + "/");
  });

  const m = await newPage();
  await step("示範會員一鍵登入（帳號已自動帶入）", async () => {
    await m.goto(B + "/login");
    await m.waitForFunction(() => document.querySelector("input[type=email]")?.value === "member@example.com");
    await m.click("form button[type=submit]");
    await m.waitForURL(B + "/");
  });
  await step("收藏營地 → 出現在我的最愛", async () => {
    await m.goto(B + "/camp/3");
    await m.waitForSelector(".chead h1");
    const name = await m.textContent(".chead h1");
    if ((await m.getAttribute(".chead .heart", "aria-pressed")) === "true") { await m.click(".chead .heart"); await m.waitForSelector(".chead .heart[aria-pressed=false]"); }
    await m.click(".chead .heart");
    await m.waitForSelector(".toast:has-text('已加入我的最愛')");
    await m.goto(B + "/member/fav");
    await m.waitForSelector(".grid .card");
    assert.ok((await m.textContent(".grid")).includes(name.split("・")[1]));
  });
  let bookNo;
  await step("日曆「住幾晚」：改成 3 晚 → 退房日、晚數、預估金額都跟著變", async () => {
    await m.goto(B + "/camp/3");
    await m.waitForSelector(".cal .nsw button.on:has-text('2 晚')");
    const sum2 = await m.textContent("#bookbar .sum b");
    await m.click(".cal .nsw button:has-text('3 晚')");
    await m.waitForSelector(".cal .hd:has-text('共 3 晚')");
    await m.waitForSelector("#bookbar:has-text('3 晚')");
    await m.waitForFunction((s) => document.querySelector("#bookbar .sum b").textContent !== s, sum2);
    await m.click(".cal .nsw button:has-text('2 晚')");
    await m.waitForSelector(".cal .hd:has-text('共 2 晚')");
  });
  await step("訂房：選帳型 → 套用優惠券 → 付款 → 訂位紀錄", async () => {
    await m.goto(B + "/camp/3");
    await m.locator(".trow .qty button[aria-label=增加]").nth(1).click();
    await m.locator(".trow .qty button[aria-label=增加]").nth(1).click();
    await m.waitForFunction(() => !/NT\$0$/.test(document.querySelector("#bookbar .sum b").textContent));
    await m.click("#bookbar .btn-p");
    await m.waitForURL(/booking\/3/);
    await m.click(".chips2 button:has-text('CAMP500')");
    await m.waitForSelector(".okbox:has-text('CAMP500')");
    await m.click("text=下一步：填寫資料");
    await m.click("text=下一步：付款資訊");
    await m.click(".pm button:has-text('ATM 轉帳')"); // 信用卡改走綠界測試付款頁，另見 e2e/ecpay.cjs
    await m.click("text=確認付款");
    await m.waitForURL(/orders\/success/);
    bookNo = (await m.textContent(".okpage .no")).match(/CB\w+/)[0];
    await m.click("text=查看訂位紀錄");
    await m.waitForSelector(".pgrid");
    assert.ok((await m.textContent(".kv")).includes(bookNo));
  });
  await step("取消訂位", async () => {
    await m.click("text=取消訂位");
    await m.click(".modal-in .btn-p");
    await m.waitForURL(/member\/bookings$/);
    await m.waitForSelector(`text=${bookNo}`);
  });
  await step("商城：加入購物車 → 點數兌換 → 下單扣點", async () => {
    await m.goto(B + "/member/points");
    await m.waitForSelector(".ptsbig b[data-count]");
    const before = Number(await m.getAttribute(".ptsbig b[data-count]", "data-count"));
    await m.goto(B + "/products/11");
    await m.click(".pd .acts .btn-p");
    await m.waitForSelector(".sheet .added");
    await m.click(".sheet .sf .btn-p");
    await m.waitForURL(/cart/);
    await m.waitForSelector(".citem");
    const cartPts = Number((await m.textContent("#cpts")).match(/使用集點：\s*(\d+)/)[1]);
    await m.click("button:has-text('結帳')");
    await m.click(".pm button:has-text('ATM 轉帳')"); // 信用卡改走綠界測試付款頁，另見 e2e/ecpay.cjs
    await m.click("text=下一步：運送資訊");
    await m.click("text=確認下單");
    await m.waitForURL(/p_orders\/success/);
    await m.goto(B + "/member/points");
    await m.waitForSelector(".ptsbig b[data-count]");
    assert.equal(Number(await m.getAttribute(".ptsbig b[data-count]", "data-count")), before - cartPts);
  });
  await step("寫商品評價（+2 點）", async () => {
    await m.goto(B + "/member/reviews");
    await m.locator(".lrow .btn-p").first().click();
    await m.fill(".modal-in textarea", "很好用，推薦給大家！");
    await m.click(".modal-in .btn-p");
    await m.waitForSelector(".toast:has-text('2 點')");
  });

  const o = await newPage();
  await step("營主：新增營地（審核中）且前台搜尋不到", async () => {
    await o.goto(B + "/camplogin");
    await o.waitForFunction(() => document.querySelector("input[type=email]")?.value === "owner@example.com");
    await o.click("form button[type=submit]");
    await o.waitForURL(/campboss/);
    await o.goto(B + "/campboss/camps/new");
    await o.waitForSelector(".panel");
    await o.locator(".fld:has-text('營地名稱') input").fill("測試森林營地");
    await o.locator(".fld:has-text('詳細地址') input").fill("新竹縣五峰鄉測試路 1 號");
    await o.locator(".fld:has-text('營地介紹') textarea").fill("這是端對端測試建立的營地，用來確認上架流程。");
    await o.click("button:has-text('送出審核')");
    await o.waitForURL(/camps\/ok/);
    await o.goto(B + "/search?q=" + encodeURIComponent("測試森林"));
    await o.waitForSelector(".ptitle .sub:has-text('共找到 0 筆')");
  });
  await step("營主：審核回收 → 核發點數", async () => {
    await o.goto(B + "/campboss/orders");
    await o.locator("a:has-text('審核回收')").first().click();
    await o.waitForSelector(".recyc");
    await o.click("button:has-text('審核通過')");
    await o.click(".modal-in .btn-p");
    await o.waitForSelector(".toast:has-text('已核發')");
  });

  await step("手機版：選單可開啟、沒有水平捲軸", async () => {
    const s = await newPage({ width: 375, height: 760 });
    await s.goto(B + "/camplist");
    await s.click(".nav-burger");
    await s.waitForSelector(".msheet .mlinks");
    const w = await s.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(w <= 375, "scrollWidth " + w);
  });

  assert.deepEqual(errors, [], "頁面發生 JavaScript 錯誤：" + errors.join("; "));
  console.log("\n全部通過");
  await browser.close();
})().catch((e) => { console.error("\n失敗：", e.message); process.exit(1); });
