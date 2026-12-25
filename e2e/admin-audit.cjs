// 管理後台：每一頁在各種寬度下檢查 console 錯誤、水平捲動、按鈕換行、元素重疊
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3002";
const OUT = process.env.OUT || "/tmp/adm";
const PAGES = ["/admin", "/admin/camps", "/admin/products", "/admin/products/1", "/admin/products/new", "/admin/bookings", "/admin/orders", "/admin/members", "/admin/owners", "/admin/promos", "/admin/acts", "/admin/reviews", "/admin/messages", "/admin/logs"];
const W = (process.env.WIDTHS || "1920,1440,1280,1024,900,768,600,390,360").split(",").map(Number);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const p = await ctx.newPage();
  const errs = [];
  p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  p.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
  await p.goto(BASE + "/adminlogin", { waitUntil: "load" });
  await p.waitForSelector("form button[type=submit], .auth button.btn-p", { timeout: 15000 });
  await p.waitForTimeout(600);
  const email = await p.inputValue("input[type=email]").catch(() => "");
  console.log("autofill:", email);
  await p.click(".auth form button[type=submit]");
  await p.waitForURL(/\/admin$/, { timeout: 15000 }); // 結尾的 $：不要把 /adminlogin 當成已經登入
  const issues = [];
  for (const w of W) {
    await p.setViewportSize({ width: w, height: 900 });
    for (const path of PAGES) {
      await p.goto(BASE + path, { waitUntil: "load" });
      await p.waitForSelector(".adm-body .adm-h", { timeout: 10000 }).catch(() => issues.push(`${w} ${path} no header`));
      await p.waitForFunction(() => !document.querySelector(".adm-body .loading"), null, { timeout: 10000 }).catch(() => issues.push(`${w} ${path} still loading`));
      await p.waitForTimeout(150);
      const r = await p.evaluate(() => {
        const out = [];
        const de = document.documentElement;
        if (de.scrollWidth > de.clientWidth + 1) out.push(`page scrollX ${de.scrollWidth}>${de.clientWidth}`);
        const vis = (el) => { const s = getComputedStyle(el); const rc = el.getBoundingClientRect(); return s.visibility !== "hidden" && s.display !== "none" && rc.width > 0 && rc.height > 0; };
        // 按鈕、徽章、頁籤不應換行
        for (const el of document.querySelectorAll(".abtn, .abadge, .atabs button, .adm-nav a, .apager button")) {
          if (!vis(el)) continue;
          const lh = parseFloat(getComputedStyle(el).lineHeight) || 18;
          // 只看直接的文字節點：同一段文字出現兩行以上才算換行
          for (const tn of [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim())) {
            const range = document.createRange(); range.selectNodeContents(tn);
            const rects = [...range.getClientRects()].filter((x) => x.width > 1);
            const tops = new Set(rects.map((x) => Math.round(x.top / 4)));
            if (tops.size > 1) { out.push(`wrap: ${el.className} "${el.textContent.trim().slice(0, 20)}"`); break; }
          }
        }
        // 元素超出卡片（非表格捲動區）
        for (const el of document.querySelectorAll(".adm-body *")) {
          if (!vis(el) || el.closest(".atw, .atabs")) continue;
          const rc = el.getBoundingClientRect();
          if (rc.right > de.clientWidth + 1) { out.push(`overflow: ${el.tagName}.${el.className} right=${Math.round(rc.right)}`); break; }
        }
        // 圖示與文字重疊：同一按鈕內的 svg 與文字範圍
        for (const el of document.querySelectorAll(".abtn, .adm-nav a, .adm-top button")) {
          const svg = el.querySelector("svg"); if (!svg || !vis(el)) continue;
          const s = svg.getBoundingClientRect(); const range = document.createRange();
          const tn = [...el.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim()); if (!tn) continue;
          range.selectNodeContents(tn); const t = range.getBoundingClientRect();
          if (t.left < s.right - 1 && t.right > s.left + 1 && t.top < s.bottom - 1 && t.bottom > s.top + 1) out.push(`icon overlap: "${el.textContent.trim().slice(0, 12)}"`);
        }
        // 表格：手機卡片模式下 td 不應溢出
        for (const td of document.querySelectorAll(".atable td")) {
          if (!vis(td)) continue;
          if (td.scrollWidth > td.clientWidth + 2 && getComputedStyle(td).overflow !== "visible") out.push(`td clip: ${td.dataset.label}`);
        }
        return out;
      });
      if (r.length) issues.push(`${w} ${path}: ${[...new Set(r)].slice(0, 6).join(" | ")}`);
      if ([1440, 768, 390].includes(w)) await p.screenshot({ path: `${OUT}/${w}${path.replace(/\//g, "_")}.png`, fullPage: false });
    }
  }
  console.log("ISSUES", issues.length); issues.forEach((x) => console.log(" -", x));
  console.log("CONSOLE ERRORS", errs.length); [...new Set(errs)].slice(0, 20).forEach((x) => console.log(" *", x));
  await b.close();
})();
