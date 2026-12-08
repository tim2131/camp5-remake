// 營家小幫手：回答網站使用問題、推薦營地／商品、查即時空位
// 有設定 GEMINI_API_KEY 時用 Google Gemini（免費額度）＋工具呼叫查資料庫；沒有金鑰、額度用完或連不上時，改用規則式回答（一樣會查資料庫）
const connection = require("../utils/db");
const { VISIBLE, CAMP_FIELDS, CAMP_JOINS, fieldParams, shapeCamp } = require("./camps");
const { PRODUCT_FIELDS, productParams, shapeProduct, PVIS } = require("./products");
const { remaining } = require("./booking");
const { dateAdd, today, nights } = require("../utils/format");

const COUNTIES = ["新竹", "桃園", "宜蘭", "苗栗", "台中", "南投", "嘉義", "屏東", "花蓮", "台東"];
const REGIONS = ["北部", "中部", "南部", "東部"];
const ENVS = ["草皮", "森林", "溫泉", "海邊", "湖邊", "河邊", "山景"];
const TENTS = ["TEEPEE", "狩獵帳", "露營車", "蒙古包", "鐘型帳"];
const PCATS = ["環保餐具", "環保家居", "環保袋", "露營裝備"];
const WEEK = "日一二三四五六";

/* ---------------------------------------------------------------- 資料查詢（AI 與規則式共用） */
async function loadCamps(ctx) {
  const [rows] = await connection.query(`SELECT ${CAMP_FIELDS} ${CAMP_JOINS} WHERE c.valid=1 AND ${VISIBLE} ORDER BY c.camp_tag=2 DESC, stars DESC`,
    [...fieldParams(ctx.sbx, ctx.mid), ctx.sbx, ctx.sbx]);
  return rows.map((r) => ({ ...shapeCamp(r), intro: String(r.camp_intro || "").slice(0, 60) }));
}
async function loadProducts(ctx) {
  const [rows] = await connection.query(`SELECT ${PRODUCT_FIELDS} WHERE p.valid=1 AND ${PVIS} ORDER BY p.product_tag=2 DESC, stars DESC`,
    [...productParams(ctx.sbx, ctx.mid), ctx.sbx, ctx.sbx]);
  return rows.map((r) => ({ ...shapeProduct(r), intro: String(r.product_intro || "").slice(0, 60) }));
}
const has = (s, k) => !!k && String(s || "").toLowerCase().includes(String(k).toLowerCase());
const campOut = (c) => ({ id: c.id, name: c.name, county: c.county, region: c.region, env: c.env, tents: c.tentNames, price_from: c.price, stars: c.stars, reviews: c.rv, pet: c.pet, theme: c.theme || "" });

async function searchCamps(ctx, a = {}) {
  const all = await loadCamps(ctx);
  let list = all.filter((c) =>
    (!a.county || has(c.county, a.county) || has(c.addr, a.county)) &&
    (!a.region || c.region === a.region) &&
    (!a.env || c.env === a.env) &&
    (!a.tent || c.tentNames.some((t) => has(t, a.tent))) &&
    (!a.pet || c.pet) &&
    (!a.max_price || c.price <= Number(a.max_price)) &&
    (!a.keyword || [c.name, c.addr, c.county, c.env, c.intro, c.theme, ...c.tentNames].some((x) => has(x, a.keyword))));
  const exact = list.length > 0;
  let relaxed = "";
  if (!exact && a.max_price) { // 預算內沒有：先放寬預算，其他條件不變
    const r = await searchCamps({ ...ctx, camps: [] }, { ...a, max_price: undefined });
    if (r.matched) { list = all.filter((c) => r.camps.some((x) => x.id === c.id)); relaxed = `沒有每晚 NT$${Number(a.max_price).toLocaleString("en-US")} 以下的，以下是其他符合條件的`; }
  }
  if (!list.length) list = all; // 條件太嚴格找不到：給熱門營地，並告訴模型沒有完全符合的
  ctx.camps.push(...list.slice(0, 5));
  return { matched: exact, relaxed, count: exact ? list.length : 0, camps: list.slice(0, 5).map(campOut) };
}

function normDate(s) {
  const m = String(s || "").match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : "";
}
async function checkAvailability(ctx, a = {}) {
  const start = normDate(a.start);
  let end = normDate(a.end);
  if (!start) return { error: "請提供入住日期（YYYY-MM-DD）" };
  if (!end || end <= start) end = dateAdd(1, new Date(start + "T00:00:00+08:00"));
  if (start < today()) return { error: `入住日期 ${start} 已經過了，今天是 ${today()}` };
  const ns = nights(start, end);
  if (ns.length > 14) return { error: "一次最多查 14 晚" };
  const all = await loadCamps(ctx);
  let list = all.filter((c) => (!a.camp || has(c.name, a.camp)) && (!a.county || has(c.county, a.county) || has(c.addr, a.county)) && (!a.region || c.region === a.region));
  if (!list.length) list = all;
  list = list.slice(0, 6);
  const wk = ns.filter((n) => !n.holiday).length, hd = ns.length - wk;
  const camps = [];
  for (const c of list) {
    const ts = await remaining(connection, c.id, start, end);
    const tents = ts.map((t) => ({ name: t.name, left: t.left, total_per_tent: t.price_weekday * wk + t.price * hd }));
    camps.push({ id: c.id, name: c.name, county: c.county, available: tents.some((t) => t.left > 0), tents });
  }
  ctx.camps.push(...list.filter((c) => camps.find((x) => x.id === c.id && x.available)));
  return { start, end, nights: ns.length, weekday_nights: wk, holiday_nights: hd, camps };
}

async function searchProducts(ctx, a = {}) {
  const all = await loadProducts(ctx);
  let list = all.filter((p) =>
    (!a.category || p.cat === a.category) &&
    (!a.points_only || p.pts > 0) &&
    (!a.max_price || p.price <= Number(a.max_price)) &&
    (!a.keyword || [p.name, p.cat, p.intro].some((x) => has(x, a.keyword))));
  const exact = list.length > 0;
  if (!exact) list = all;
  ctx.products.push(...list.slice(0, 5));
  return { matched: exact, products: list.slice(0, 5).map((p) => ({ id: p.id, name: p.name, category: p.cat, price: p.price, points_to_redeem: p.pts || 0, in_stock: p.stock > 0 })) };
}

const BTABS = { 即將入住: 0, 已完成: 1, 已取消: 2 };
const OTABS = { 待付款: 1, 待出貨: 2, 已出貨: 3, 已完成: 4, 已取消: 5 };
/** 會員自己的訂位／商品訂單（要登入；跟會員中心用同一套搜尋） */
async function findMyRecords(ctx, a = {}) {
  if (!ctx.mid) return { error: "需要先登入會員才能查自己的紀錄" };
  const { findBookings, findOrders } = require("../routers/member");
  const range = ["3m", "6m", "year", "lastyear"].includes(a.range) ? a.range : "";
  if (a.kind === "order") {
    const r = await findOrders(ctx.mid, { q: a.keyword, tab: OTABS[a.status] || 0, range });
    ctx.records.push(...r.data.slice(0, 5).map((o) => ({ to: `/member/orders/${o.no}`, label: `訂單 ${o.no}`, no: o.no })));
    return { total: r.total, orders: r.data.slice(0, 5).map((o) => ({ no: o.no, date: o.d, items: o.items.map((i) => `${i.name}×${i.qty}`).join("、"), total: o.total, points_used: o.pts, status: o.st })) };
  }
  const r = await findBookings(ctx.mid, { q: a.keyword, tab: a.status in BTABS ? BTABS[a.status] : "", range });
  ctx.records.push(...r.data.slice(0, 5).map((b) => ({ to: `/member/bookings/${b.no}`, label: `${b.campName} ${b.inD.slice(5).replace("-", "/")}`, no: b.no })));
  return { total: r.total, bookings: r.data.slice(0, 5).map((b) => ({ no: b.no, camp: b.campName, check_in: b.inD, check_out: b.outD, tents: b.tents, total: b.total, status: b.st, recycle: b.recycle })) };
}

const RUN = { search_camps: searchCamps, check_availability: checkAvailability, search_products: searchProducts, find_my_records: findMyRecords };

/* ---------------------------------------------------------------- 網站知識 */
const SITE = `森活營家：環保露營訂位平台（作品集示範網站）。流程：預訂營位 → 退房時把回收物交給營主 → 營主審核後核發點數 → 在商城用點數兌換露營用品。
- 訂位：營地介紹頁看日曆、帳型和剩餘帳數，選日期與帳型後送出，付款用綠界測試環境（不會真的扣款）。週五、週六晚上算假日價。
- 取消：住宿日前 1 天取消扣訂金 80%；當日取消或未到沒收 100%。
- 點數：回收審核通過 5～30 點、撰寫評價每則 2 點、新會員註冊 15 點、參加標示「參加贈○點」的活動退房時發放。點數只能在商城兌換標示所需點數的商品，不能折抵營地費用；有效期限 2 年，不得轉讓或兌換現金。點數在「會員中心 › 我的點數」查看。
- 回收物整理：寶特瓶、鋁罐沖洗後壓扁，紙類綁好，退房時交給營主。
- 商品：7 天鑑賞期；用點數兌換的商品退貨時點數退回。
- 帳號：會員、營主、管理者三種身分，登入頁已填好示範帳號，按「登入」即可。營主可以上架營地、看訂位、審核回收；管理者可以審核營地、管理商品與點數。
- 每位訪客有自己的一份示範資料，24 小時後自動清除。
網站頁面（回答時可以提到）：營地一覽 /camplist、商城 /products、活動 /acts、購物車 /p_orders/cart、會員中心 /member、我的點數 /member/points、我的訂位 /member/bookings、優惠券 /member/coupons、登入 /login、營主登入 /camplogin、聯絡我們 /contact、服務條款 /terms。`;

function systemPrompt(loggedIn = false) {
  const t = new Date(Date.now() + 8 * 3600e3);
  const dow = t.getUTCDay();
  const sat = dateAdd((6 - dow + 7) % 7 || (dow === 6 ? 0 : 7));
  return `你是「森活營家」網站右下角的小幫手「小蛙」（一隻綠色 Q 版樹蛙）。用繁體中文、親切簡短地回答（最多 4 句或 5 個條列），不要使用 Markdown 標題或表格。
今天是 ${today()}（星期${WEEK[dow]}，台灣時間）；這週六是 ${sat}。「這週末」指這週六入住一晚，「下週末」再加 7 天。日期都換算成 YYYY-MM-DD 再查。
規則：
1. 提到營地、商品、價格、剩餘帳數時，一定要先呼叫工具查資料庫，只能用工具回傳的內容，不可以自己編營地或數字。
2. 推薦時列出 1～3 個，附上縣市、特色或價格；查空位時說明剩幾帳、一帳多少錢（total_per_tent 是整段住宿一帳的總價）。
3. 工具回傳 matched=false 代表沒有完全符合的，要老實說，再推薦其他選項。
4. 只回答跟這個網站、露營、回收點數有關的問題；其他問題禮貌地帶回網站功能。不要詢問或記錄姓名、電話、Email 等個人資料。
5. 價格寫成 NT$1,200。提到網站頁面時寫頁面名稱（例如「營地一覽」「我的點數」），不要寫網址。
6. ${loggedIn ? "使用者已登入：問到自己的訂位、訂單、消費紀錄時用 find_my_records 查，回答訂單編號、日期、狀態；找到很多筆時說共幾筆、列最近 3 筆。" : "使用者還沒登入：問到自己的訂位或訂單時，請他先登入（登入頁已填好示範帳號），登入後就能幫忙找。"}
網站資訊：
${SITE}`;
}

const TOOLS = [{
  functionDeclarations: [
    {
      name: "search_camps", description: "搜尋森活營家上架的營地（推薦營地時使用）",
      parameters: {
        type: "object", properties: {
          county: { type: "string", description: "縣市：" + COUNTIES.join("、") },
          region: { type: "string", enum: REGIONS },
          env: { type: "string", enum: ENVS, description: "營地環境" },
          tent: { type: "string", enum: TENTS, description: "帳型" },
          pet: { type: "boolean", description: "要可以帶寵物" },
          max_price: { type: "integer", description: "每晚預算上限（新台幣）" },
          keyword: { type: "string", description: "其他關鍵字，例如營地名稱、親子、星空" },
        },
      },
    },
    {
      name: "check_availability", description: "查詢某段日期各營地每種帳型還剩幾帳與總價（即時資料）",
      parameters: {
        type: "object", properties: {
          start: { type: "string", description: "入住日期 YYYY-MM-DD" },
          end: { type: "string", description: "退房日期 YYYY-MM-DD，沒說就是入住隔天" },
          camp: { type: "string", description: "營地名稱（可以只寫一部分）" },
          county: { type: "string", description: "縣市" },
          region: { type: "string", enum: REGIONS },
        }, required: ["start"],
      },
    },
    {
      name: "search_products", description: "搜尋商城商品，可以只找能用點數兌換的",
      parameters: {
        type: "object", properties: {
          keyword: { type: "string" },
          category: { type: "string", enum: PCATS },
          points_only: { type: "boolean", description: "只要可以用點數兌換的商品" },
          max_price: { type: "integer" },
        },
      },
    },
  ],
}];

const MY_TOOL = {
  name: "find_my_records", description: "查詢目前登入會員自己的訂位紀錄或商品訂單（例如：上個月訂的營地、還沒付款的訂單、買過的露營爐）",
  parameters: {
    type: "object", properties: {
      kind: { type: "string", enum: ["booking", "order"], description: "booking＝營地訂位、order＝商城訂單" },
      keyword: { type: "string", description: "營地或商品名稱、訂單編號（可以只寫一部分）" },
      status: { type: "string", enum: ["即將入住", "已完成", "已取消", "待付款", "待出貨", "已出貨"], description: "訂位：即將入住／已完成／已取消；訂單：待付款／待出貨／已出貨／已完成／已取消" },
      range: { type: "string", enum: ["3m", "6m", "year", "lastyear"], description: "期間：近 3 個月、近 6 個月、今年、去年（訂位看入住日，訂單看訂購日）" },
    }, required: ["kind"],
  },
};

/* ---------------------------------------------------------------- Gemini */
const MODELS = () => (process.env.GEMINI_MODEL || "gemini-flash-lite-latest,gemini-flash-latest,gemini-2.5-flash-lite").split(",").map((s) => s.trim()).filter(Boolean);

async function callGemini(model, body) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) { const e = new Error("gemini " + r.status); e.status = r.status; throw e; }
  return r.json();
}

async function askGemini(ctx, q, history) {
  const contents = [];
  for (const h of history) contents.push({ role: h.role === "user" ? "user" : "model", parts: [{ text: h.text }] });
  contents.push({ role: "user", parts: [{ text: q }] });
  const tools = ctx.mid ? [{ functionDeclarations: [...TOOLS[0].functionDeclarations, MY_TOOL] }] : TOOLS
  const base = { systemInstruction: { parts: [{ text: systemPrompt(!!ctx.mid) }] }, tools, generationConfig: { temperature: 0.4, maxOutputTokens: 700 } };
  let lastErr;
  for (const model of MODELS()) {
    try {
      const conv = contents.slice();
      for (let round = 0; round < 4; round++) {
        const data = await callGemini(model, { ...base, contents: conv });
        const cand = data.candidates && data.candidates[0];
        const parts = (cand && cand.content && cand.content.parts) || [];
        const calls = parts.filter((p) => p.functionCall);
        if (!calls.length) {
          const text = parts.map((p) => p.text || "").join("").trim();
          if (!text) throw new Error("empty");
          return { text, model };
        }
        conv.push({ role: "model", parts }); // 原樣送回（含 thought signature）
        const responses = [];
        for (const c of calls) {
          const fn = RUN[c.functionCall.name];
          let out;
          try { out = fn ? await fn(ctx, c.functionCall.args || {}) : { error: "沒有這個工具" }; } catch (e) { out = { error: "查詢失敗" }; }
          responses.push({ functionResponse: { name: c.functionCall.name, response: out } });
        }
        conv.push({ role: "user", parts: responses });
      }
      throw new Error("too many rounds");
    } catch (e) {
      lastErr = e;
      // 模型名稱不存在（404）、額度用完（429）、伺服器錯誤或逾時：換下一個模型
      if (e.status && ![404, 429, 500, 502, 503, 504].includes(e.status)) break;
    }
  }
  throw lastErr || new Error("no model");
}

/* ---------------------------------------------------------------- 規則式回答（沒有金鑰或 AI 暫時不能用） */
function parseDates(q) {
  const t = new Date(Date.now() + 8 * 3600e3), dow = t.getUTCDay(), td = today();
  const ymd = (m, d) => { let y = Number(td.slice(0, 4)); const s = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`; return s < td ? `${y + 1}${s.slice(4)}` : s; };
  let m = q.match(/(\d{1,2})\s*[\/月]\s*(\d{1,2})\s*[日號]?(?:\s*(?:-|~|～|到|至)\s*(?:(\d{1,2})\s*[\/月]\s*)?(\d{1,2})\s*[日號]?)?/);
  if (m) {
    const start = ymd(m[1], m[2]);
    const end = m[4] ? ymd(m[3] || m[1], m[4]) : "";
    return { start, end: end > start ? end : "" };
  }
  const sat = (6 - dow + 7) % 7 || (dow === 6 ? 0 : 7);
  if (/下週末|下周末|下週六|下周六/.test(q)) return { start: dateAdd(sat + 7) };
  if (/週末|周末|週六|周六|星期六|禮拜六/.test(q)) return { start: dateAdd(sat) };
  if (/後天/.test(q)) return { start: dateAdd(2) };
  if (/明天|明晚/.test(q)) return { start: dateAdd(1) };
  if (/今天|今晚/.test(q)) return { start: dateAdd(0) };
  return null;
}
const pick = (q, list) => list.find((x) => q.toLowerCase().includes(x.toLowerCase()));
const nt = (n) => "NT$" + Number(n).toLocaleString("en-US");

const FAQ = [
  [/取消|退訂|退款|改期/, "住宿日前 1 天取消，扣訂金 80%；當日取消或未到，沒收 100%。可以在「會員中心 › 我的訂位」查看訂單。", [["/member/bookings", "我的訂位"], ["/terms", "服務條款"]]],
  [/怎麼(賺|拿|得到)|點數.*(來|賺)|賺點/, "點數怎麼來：退房交回收物，營主審核後給 5～30 點；寫評價每則 2 點；新會員註冊送 15 點；參加標示「參加贈○點」的活動也會送。", [["/member/points", "我的點數"]]],
  [/回收|寶特瓶|鋁罐|紙類/, "寶特瓶、鋁罐沖洗後壓扁，紙類綁好，退房時交給營主就可以。營主審核後會直接把 5～30 點記進你的點數紀錄。", [["/member/points", "我的點數"]]],
  [/付款|刷卡|信用卡|綠界|扣款/, "付款用綠界的測試環境，頁面上有測試卡號，不會真的扣款。送出訂單後會先是「待付款」，付款成功才會變成已付款。", []],
  [/登入|帳號|密碼|註冊/, "登入頁已經填好示範帳號，直接按「登入」就可以。上方可以切換會員、營主、管理者三種身分。", [["/login", "會員登入"], ["/camplogin", "營主登入"]]],
  [/營主|上架|後台/, "營主可以上架營地、看訂位行事曆、審核回收物並發點數。登入頁切換成營主身分就能試用。", [["/camplogin", "營主登入"]]],
  [/優惠券|折價|折扣碼|代碼/, "優惠券在「會員中心 › 優惠券」，結帳時輸入代碼就能折抵。", [["/member/coupons", "我的優惠券"]]],
  [/活動|體驗|手作/, "活動頁有各營地的加購活動，有些活動參加就送點數，可以在訂位時一起加購。", [["/acts", "看活動"]]],
  [/寵物|狗|貓|毛孩/, null, []], // 交給營地搜尋
];

async function ruleAnswer(ctx, q) {
  const dates = parseDates(q);
  const county = pick(q, COUNTIES), region = REGIONS.find((r) => q.includes(r) || q.includes(r[0] + "台灣")), env = pick(q, ENVS), tent = pick(q, TENTS);
  const pet = /寵物|狗|貓|毛孩/.test(q);
  const priceM = q.match(/(\d{3,5})\s*(?:元|塊)?\s*(?:以下|以內|內)|預算\s*(\d{3,5})/);
  const max_price = priceM ? Number(priceM[1] || priceM[2]) : undefined;
  const campName = (await loadCamps(ctx)).map((c) => c.name).find((n) => q.includes(n) || q.includes(n.split("・").pop()));
  const links = [];

  if (dates || /空位|還有位|有位子|訂得到|剩幾/.test(q)) {
    if (!dates) return { text: "想查哪一天呢？例如「12/20 南投還有空位嗎」或「這週末有空位嗎」，我幫你查即時剩餘帳數。", links };
    const r = await checkAvailability(ctx, { start: dates.start, end: dates.end, camp: campName && campName.split("・").pop(), county, region });
    if (r.error) return { text: r.error, links };
    const ok = r.camps.filter((c) => c.available);
    if (!ok.length) return { text: `${r.start} 起 ${r.nights} 晚，${county || "這些"}營地都訂滿了，換個日期試試看？`, links: [{ to: "/camplist", label: "營地一覽" }] };
    const lines = ok.slice(0, 3).map((c) => {
      const t = c.tents.filter((x) => x.left > 0).sort((a, b) => a.total_per_tent - b.total_per_tent)[0];
      return `・${c.name}（${c.county}）：${t.name} 剩 ${t.left} 帳，一帳 ${nt(t.total_per_tent)}`;
    });
    return { text: `${r.start} 入住、住 ${r.nights} 晚，還有空位的營地：\n${lines.join("\n")}`, links };
  }
  if (/我(的|訂|買|取消|去過|住過|付)|訂過|買過|上次|上個月|去年|今年|紀錄|訂單|還沒付|未付款|待付款|消費/.test(q) && !/怎麼|如何|取消要/.test(q)) {
    if (!ctx.mid) return { text: "登入會員後，我就能幫你找訂位和購買紀錄喔！登入頁已經填好示範帳號，直接按「登入」就可以。", links: [{ to: "/login", label: "會員登入" }] };
    const kind = /商品|買|購|訂單|出貨|商城/.test(q) && !/營地|露營|訂位|入住/.test(q) ? "order" : "booking";
    const status = /還沒付|未付款|待付款/.test(q) ? (kind === "order" ? "待付款" : "即將入住") : /取消/.test(q) ? "已取消" : /出貨/.test(q) ? (/已出貨/.test(q) ? "已出貨" : "待出貨") : /完成|去過|住過/.test(q) ? "已完成" : /即將|下次|快到/.test(q) ? "即將入住" : undefined;
    const range = /去年/.test(q) ? "lastyear" : /今年/.test(q) ? "year" : /上個月|最近|近期/.test(q) ? "3m" : undefined;
    const kw = campName ? campName.split("・").pop() : (await loadProducts(ctx)).map((p) => p.name).find((n) => q.includes(n));
    const r = await findMyRecords(ctx, { kind, keyword: kw, status, range });
    const list = r.bookings || r.orders || [];
    if (!list.length) return { text: `沒有找到符合的${kind === "order" ? "購買" : "訂位"}紀錄，可以到會員中心用搜尋和篩選再找找看。`, links: [{ to: kind === "order" ? "/member/orders" : "/member/bookings", label: kind === "order" ? "購買紀錄" : "訂位紀錄" }] };
    const lines = kind === "order"
      ? list.slice(0, 3).map((o) => `・${o.date} ${o.items}（${o.status}）`)
      : list.slice(0, 3).map((b) => `・${b.check_in.slice(5).replace("-", "/")} ${b.camp}（${b.status}）`);
    return { text: `找到 ${r.total} 筆${kind === "order" ? "購買" : "訂位"}紀錄${r.total > 3 ? "，最近 3 筆" : ""}：\n${lines.join("\n")}`, links: [] };
  }
  for (const [re, ans, nav] of FAQ) if (re.test(q) && ans && !/推薦|哪裡|營地/.test(q)) return { text: ans, links: nav.map(([to, label]) => ({ to, label })) };
  if (/商品|用品|商城|買|兌換|換什麼|點數/.test(q) && !county && !env) {
    const cat = pick(q, PCATS);
    const r = await searchProducts(ctx, { category: cat, points_only: /點數|兌換|換/.test(q), max_price });
    const lines = r.products.slice(0, 3).map((p) => `・${p.name}：${nt(p.price)}${p.points_to_redeem ? `，或 ${p.points_to_redeem} 點兌換` : ""}`);
    return { text: `${/點數|兌換|換/.test(q) ? "可以用點數兌換的商品" : "推薦這幾樣"}：\n${lines.join("\n")}`, links: [{ to: "/products", label: "逛商城" }] };
  }
  if (county || region || env || tent || pet || max_price || campName || /營地|露營|推薦|哪裡|哪裏|好玩/.test(q)) {
    const r = await searchCamps(ctx, { county, region, env, tent, pet, max_price, keyword: campName });
    const lines = r.camps.slice(0, 3).map((c) => `・${c.name}（${c.county}・${c.env}）${nt(c.price_from)} 起${c.pet ? "，可帶寵物" : ""}`);
    return { text: (r.matched ? "推薦你這幾個營地：\n" : r.relaxed ? r.relaxed + "：\n" : "沒有完全符合的營地，這幾個也很受歡迎：\n") + lines.join("\n"), links };
  }
  return {
    text: "我可以幫你找營地、查某天還有沒有空位、推薦用點數換的商品，或說明訂位、回收和點數怎麼用。試試看問我「這週末南投還有空位嗎」！",
    links: [{ to: "/camplist", label: "營地一覽" }, { to: "/products", label: "逛商城" }],
  };
}

/* ---------------------------------------------------------------- 對外 */
const LABEL = { "/camplist": "營地一覽", "/products": "商城", "/acts": "活動頁", "/member": "會員中心", "/member/points": "我的點數", "/member/bookings": "我的訂位", "/member/coupons": "我的優惠券", "/member/orders": "我的訂單", "/member/fav": "我的收藏", "/login": "會員登入", "/camplogin": "營主登入", "/contact": "聯絡我們", "/terms": "服務條款", "/p_orders/cart": "購物車" };
function linksFrom(ctx, text, extra = []) {
  const out = [...extra];
  const seen = new Set(out.map((l) => l.to));
  const add = (to, label) => { if (!seen.has(to) && out.length < 4) { seen.add(to); out.push({ to, label }); } };
  // 自己的訂位／訂單：回答裡有提到編號的優先，沒有就放最前面 3 筆
  const recs = [...new Map((ctx.records || []).map((r) => [r.to, r])).values()];
  const hit = recs.filter((r) => text.includes(r.no));
  for (const r of (hit.length ? hit : recs.slice(0, 3))) add(r.to, r.label);
  const camps = [...new Map(ctx.camps.map((c) => [c.id, c])).values()];
  const prods = [...new Map(ctx.products.map((p) => [p.id, p])).values()];
  // 回答裡有提到的營地／商品才放連結
  for (const c of camps) if (text.includes(c.name) || text.includes(c.name.split("・").pop())) add(`/camp/${c.id}`, c.name);
  for (const p of prods) if (text.includes(p.name)) add(`/products/${p.id}`, p.name);
  for (const m of text.matchAll(/\/(?:camplist|products|acts|member(?:\/(?:points|bookings|coupons|orders|fav))?|login|camplogin|contact|terms|p_orders\/cart)\b/g)) {
    add(m[0], LABEL[m[0]] || m[0]);
  }
  // 回答裡寫了頁面名稱（例如「營地一覽」），也附上那一頁的按鈕
  for (const [to, label] of Object.entries(LABEL)) if (text.includes(`「${label}」`)) add(to, label);
  return out;
}
// 回答裡的網址路徑改成文字（連結另外用按鈕顯示）
const tidy = (s) => s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#+\s*/gm, "")
  .replace(/[（(]?\s*(\/(?:[a-z_]+)(?:\/[a-z_:0-9]+)*)\s*[）)]?/g, (m, p) => (LABEL[p] ? `「${LABEL[p]}」` : "")).trim();

async function answer({ sbx, mid, q, history = [] }) {
  const ctx = { sbx, mid, camps: [], products: [], records: [] };
  if (process.env.GEMINI_API_KEY) {
    try {
      const { text, model } = await askGemini(ctx, q, history);
      return { reply: tidy(text), links: linksFrom(ctx, text), ai: true, model };
    } catch (e) { ctx.camps.length = 0; ctx.products.length = 0; ctx.records.length = 0; /* 改用規則式回答 */ }
  }
  const r = await ruleAnswer(ctx, q);
  return { reply: r.text, links: linksFrom(ctx, r.text, r.links), ai: false };
}

module.exports = { answer, ruleAnswer, parseDates, searchCamps, checkAvailability, searchProducts, systemPrompt };
