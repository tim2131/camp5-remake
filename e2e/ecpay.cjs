// 綠界測試環境付款的端對端測試：瀏覽器實際走訂位／購物的信用卡付款，
// 綠界付款頁用假的頁面代替（測試機連不到綠界），由測試扮演綠界送出「付款結果通知」與「付款後導回」
// 用法：BASE=http://localhost:3002 node e2e/ecpay.cjs
// （可加 ECPAY_SDK=綠界官方 Node.js 套件 helper.js 的路徑，用官方套件再驗算一次檢查碼）
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const ecpay = require("../apps/api/src/services/ecpay");
const B = process.env.BASE || "http://localhost:3002";
const STAGE = /payment-stage\.ecpay\.com\.tw\/Cashier\/AioCheckOut\/V5/;

let sdk = null;
if (process.env.ECPAY_SDK) {
  const H = require(process.env.ECPAY_SDK);
  sdk = new H({ OperationMode: "Test", MercProfile: { MerchantID: "3002607", HashKey: "pwFHCqoQZGmho4w6", HashIV: "EkRm7iFT261dpevs" } });
}
const sdkMac = (p) => { const log = console.log; console.log = () => {}; try { const { CheckMacValue, ...rest } = p; return sdk.gen_chk_mac_value({ ...rest }); } finally { console.log = log; } };

/** 扮演綠界：付款結果的欄位（文件 ?p=16538） */
function result(fields, over = {}) {
  const p = {
    MerchantID: fields.MerchantID, MerchantTradeNo: fields.MerchantTradeNo, StoreID: "", RtnCode: "1", RtnMsg: "交易成功",
    TradeNo: "2612" + String(Date.now()).slice(-12), TradeAmt: fields.TotalAmount, PaymentDate: ecpay.twTime(), PaymentType: "Credit_CreditCard",
    PaymentTypeChargeFee: "0", TradeDate: fields.MerchantTradeDate, SimulatePaid: "0", CustomField1: "", CustomField2: "", CustomField3: "", CustomField4: "", ...over,
  };
  p.CheckMacValue = ecpay.checkMac(p);
  if (over.CheckMacValue) p.CheckMacValue = over.CheckMacValue;
  return p;
}
const notify = (p) => fetch(B + "/api/pay/ecpay/notify", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(p) }).then((r) => r.text());
/** 假的綠界付款頁：自動把付款結果 POST 回 OrderResultURL（跟綠界付款完成後的行為一樣） */
const backPage = (url, p) => `<!doctype html><meta charset="utf-8"><title>綠界測試付款頁（測試用替身）</title><form id="f" method="post" action="${url}">${
  Object.entries(p).map(([k, v]) => `<input type="hidden" name="${k}" value="${String(v).replace(/"/g, "&quot;")}">`).join("")}</form><script>document.getElementById("f").submit()</script>`;

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  const m = await ctx.newPage();
  m.on("pageerror", (e) => errors.push(e.message));
  if (process.env.DBG) m.on("framenavigated", (f) => { if (f === m.mainFrame()) console.log("\n   NAV", f.url()); });
  const step = async (name, fn) => { process.stdout.write(`・${name} … `); await fn(); console.log("OK"); };

  // 攔下送往綠界的付款表單；回應交給各情境決定
  let sent = null, respond = null;
  await ctx.route(STAGE, async (route) => {
    sent = Object.fromEntries(new URLSearchParams(route.request().postData() || ""));
    await route.fulfill({ contentType: "text/html; charset=utf-8", body: await respond(sent) });
  });

  await step("示範會員登入", async () => {
    await m.goto(B + "/login");
    await m.waitForFunction(() => document.querySelector("input[type=email]")?.value === "member@example.com");
    await m.click("form button[type=submit]");
    await m.waitForURL(B + "/");
  });

  let bookNo, total;
  await step("訂位選信用卡：顯示綠界測試環境說明與測試卡號、前往付款前先確認", async () => {
    await m.goto(B + "/camp/3");
    await m.locator(".trow .qty button[aria-label=增加]").nth(1).click();
    await m.waitForFunction(() => !/NT\$0$/.test(document.querySelector("#bookbar .sum b").textContent));
    await m.click("#bookbar .btn-p");
    await m.waitForURL(/booking\/3/);
    await m.click("text=下一步：填寫資料");
    await m.click("text=下一步：付款資訊");
    await m.waitForSelector(".pm button.on:has-text('信用卡')");
    const note = await m.textContent(".testpay");
    assert.ok(note.includes("4311 9522 2222 2222") && note.includes("不會扣款") && note.includes("「信用卡」") && note.includes("222"), note);
    assert.equal(await m.locator(".paybox input").count(), 0, "本站不應再有卡號欄位");
    await m.click("button:has-text('確認付款')");
    await m.waitForSelector(".modal-in:has-text('前往綠界測試付款頁')");
    assert.ok((await m.textContent(".modal-in")).includes("不會扣款"));
  });

  await step("送到綠界的付款表單：欄位、格式、檢查碼都正確", async () => {
    respond = async () => "<!doctype html><meta charset=utf-8><title>綠界測試付款頁（測試用替身）</title><p>stage</p>";
    await m.click(".modal-in .btn-p");
    await m.waitForURL(STAGE);
    const f = sent;
    assert.equal(f.MerchantID, "3002607");
    assert.equal(f.PaymentType, "aio");
    assert.equal(f.ChoosePayment, "Credit");
    assert.equal(f.EncryptType, "1");
    assert.match(f.MerchantTradeNo, /^[0-9A-Za-z]{1,20}$/);
    assert.match(f.MerchantTradeDate, /^\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2}$/);
    assert.match(f.TotalAmount, /^[1-9]\d*$/);
    assert.ok(f.ItemName.length <= 400 && f.TradeDesc.length <= 200 && f.ItemName.length > 0);
    assert.equal(f.ReturnURL, B + "/api/pay/ecpay/notify");
    assert.equal(f.OrderResultURL, B + "/api/pay/ecpay/result");
    assert.notEqual(f.ReturnURL, f.OrderResultURL);
    assert.equal(f.CheckMacValue, ecpay.checkMac(f));
    if (sdk) assert.equal(f.CheckMacValue, sdkMac(f), "跟綠界官方套件算出的檢查碼不同");
    bookNo = f.TradeDesc.match(/CB\w+/)[0];
    total = Number(f.TotalAmount);
  });

  const page2 = await ctx.newPage();
  await step("還沒付款：會員中心顯示「待付款」與「繼續付款」", async () => {
    await page2.goto(B + `/member/bookings/${bookNo}`);
    await page2.waitForSelector(".pgrid");
    assert.ok((await page2.textContent(".mh2")).includes("待付款"));
    await page2.waitForSelector("button:has-text('繼續付款')");
  });

  const tradeFields = sent;
  await step("付款通知：檢查碼錯誤 → 拒絕（0|…），訂單仍待付款", async () => {
    const r = await notify(result(tradeFields, { CheckMacValue: "0".repeat(64) }));
    assert.match(r, /^0\|/);
  });
  await step("付款通知：金額不符 → 不算付款", async () => {
    const r = await notify(result(tradeFields, { TradeAmt: String(total + 1) }));
    assert.equal(r, "1|OK");
    await page2.reload(); await page2.waitForSelector(".pgrid");
    assert.ok((await page2.textContent(".mh2")).includes("待付款"));
  });
  await step("付款通知：綠界後台「模擬付款」→ 依文件不算付款", async () => {
    const r = await notify(result(tradeFields, { SimulatePaid: "1" }));
    assert.equal(r, "1|OK");
    await page2.reload(); await page2.waitForSelector(".pgrid");
    assert.ok((await page2.textContent(".mh2")).includes("待付款"));
  });

  let ok;
  await step("付款通知：正確 → 回 1|OK、訂單變成已付款；重複通知也只處理一次", async () => {
    ok = result(tradeFields);
    if (sdk) assert.equal(ok.CheckMacValue, sdkMac(ok));
    assert.equal(await notify(ok), "1|OK");
    assert.equal(await notify(ok), "1|OK");
    await page2.reload(); await page2.waitForSelector(".pgrid");
    assert.ok((await page2.textContent(".mh2")).includes("已付款"));
    const kv = await page2.textContent(".kv");
    assert.ok(kv.includes(ok.TradeNo) && kv.includes("綠界測試交易"), kv);
    assert.equal(await page2.locator("button:has-text('繼續付款')").count(), 0);
  });

  await step("付款完成導回本站 → 付款結果頁 → 訂房完成頁顯示綠界交易編號", async () => {
    // 綠界付款頁按「回到商店」：瀏覽器把付款結果 POST 回 OrderResultURL
    await m.evaluate(({ url, p }) => { const f = document.createElement("form"); f.method = "post"; f.action = url; for (const [k, v] of Object.entries(p)) { const i = document.createElement("input"); i.type = "hidden"; i.name = k; i.value = v; f.appendChild(i); } document.body.appendChild(f); f.submit(); }, { url: tradeFields.OrderResultURL, p: ok });
    await m.waitForURL(/orders\/success/, { timeout: 20000 });
    await m.waitForSelector(".okpage:has-text('訂房完成')");
    const t = await m.textContent(".okpage");
    assert.ok(t.includes(bookNo) && t.includes("付款成功") && t.includes(ok.TradeNo), t);
  });

  await step("後台操作紀錄有「訂位付款（綠界測試）」且只有一筆", async () => {
    const a = await ctx.newPage();
    await a.goto(B + "/adminlogin");
    await a.waitForFunction(() => document.querySelector("input[type=email]")?.value);
    await a.click(".auth form button[type=submit]");
    await a.waitForURL(/\/admin/);
    await a.goto(B + "/admin/logs?q=" + bookNo);
    await a.waitForSelector(".adm-body table");
    const text = await a.textContent(".adm-body table");
    assert.equal((text.match(/訂位付款（綠界測試）/g) || []).length, 1, text.slice(0, 400));
    await a.close();
  });

  await step("付款失敗（綠界回傳失敗代碼）→ 結果頁顯示尚未完成付款、可重新付款", async () => {
    await m.goto(B + "/camp/3");
    await m.locator(".trow .qty button[aria-label=增加]").nth(1).click();
    await m.waitForFunction(() => !/NT\$0$/.test(document.querySelector("#bookbar .sum b").textContent));
    await m.click("#bookbar .btn-p");
    await m.waitForURL(/booking\/3/);
    await m.click("text=下一步：填寫資料");
    await m.click("text=下一步：付款資訊");
    respond = async (f) => { const p = result(f, { RtnCode: "10100058", RtnMsg: "付款失敗" }); await notify(p); return backPage(f.OrderResultURL, p); };
    await m.click("button:has-text('確認付款')");
    await m.click(".modal-in .btn-p");
    await m.waitForURL(/pay\/result/, { timeout: 20000 });
    await m.waitForSelector(".payres h2:has-text('尚未完成付款')", { timeout: 20000 });
    await m.waitForSelector(".payres button:has-text('重新付款')");
    assert.ok((await m.textContent(".payres")).includes("4311 9522 2222 2222"));
  });

  await step("重新付款成功（只有導回、沒收到通知也能確認）→ 訂房完成", async () => {
    respond = async (f) => backPage(f.OrderResultURL, result(f));
    await m.click(".payres button:has-text('重新付款')");
    await m.waitForURL(/(orders\/success|member\/bookings\/)/, { timeout: 20000 });
    await m.waitForSelector(":is(.okpage:has-text('訂房完成'), .pgrid)");
    assert.ok(/付款成功|已付款/.test(await m.textContent("main")));
  });

  await step("商品訂單用信用卡：付款成功 → 訂購完成頁、會員中心「待出貨」", async () => {
    await m.goto(B + "/products/11");
    await m.click(".pd .acts .btn-p");
    await m.waitForSelector(".sheet .added");
    await m.click(".sheet .sf .btn-p");
    await m.waitForURL(/cart/);
    await m.waitForSelector(".citem");
    await m.click("button:has-text('結帳')");
    await m.waitForSelector(".pm button.on:has-text('信用卡')");
    await m.waitForSelector(".testpay");
    await m.click("text=下一步：運送資訊");
    let no;
    respond = async (f) => { no = f.TradeDesc.match(/PO\w+/)[0]; const p = result(f); assert.equal(await notify(p), "1|OK"); return backPage(f.OrderResultURL, p); };
    await m.click("text=確認下單");
    await m.waitForSelector(".modal-in:has-text('前往綠界測試付款頁')");
    await m.click(".modal-in .btn-p");
    await m.waitForURL(/p_orders\/success/, { timeout: 20000 });
    await m.waitForSelector(".okpage:has-text('訂購完成')");
    assert.ok((await m.textContent(".okpage")).includes("付款成功"));
    await m.goto(B + `/member/orders/${no}`);
    await m.waitForSelector(".mh2");
    assert.ok((await m.textContent(".mh2")).includes("待出貨"));
  });

  await step("未付款的訂位可以取消", async () => {
    await m.goto(B + "/camp/3");
    await m.locator(".trow .qty button[aria-label=增加]").nth(1).click();
    await m.waitForFunction(() => !/NT\$0$/.test(document.querySelector("#bookbar .sum b").textContent));
    await m.click("#bookbar .btn-p");
    await m.waitForURL(/booking\/3/);
    await m.click("text=下一步：填寫資料");
    await m.click("text=下一步：付款資訊");
    let no;
    respond = async (f) => { no = f.TradeDesc.match(/CB\w+/)[0]; return "<!doctype html><title>stage</title>"; };
    await m.click("button:has-text('確認付款')");
    await m.click(".modal-in .btn-p");
    await m.waitForURL(STAGE);
    await m.goto(B + `/member/bookings/${no}`);
    await m.waitForSelector("button:has-text('取消訂位')");
    await m.click("text=取消訂位");
    assert.ok((await m.textContent(".modal-in")).includes("還沒有付款"));
    await m.click(".modal-in .btn-p");
    await m.waitForURL(/member\/bookings$/);
  });

  assert.deepEqual(errors, [], "頁面錯誤：" + errors.join("\n"));
  console.log("\n全部通過");
  await browser.close();
})().catch((e) => { console.error("\n✗", e.message); process.exit(1); });
