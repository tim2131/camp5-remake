// 前台／會員中心／營主中心：各種寬度檢查水平捲動、按鈕換行、下拉箭頭重疊、圖示重疊
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3002";
const OUT = process.env.OUT || "/tmp/front";
const W = (process.env.WIDTHS || "1920,1440,1280,1024,768,600,414,390,360,320").split(",").map(Number);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
  const login = async (path) => { await p.goto(BASE + path); await p.waitForFunction(() => document.querySelector("input[type=email]")?.value); await p.click(".auth form button[type=submit]"); await p.waitForTimeout(1200); };
  await login("/login"); await login("/camplogin");
  const camps = await (await p.request.get(BASE + "/api/campboss/camps")).json();
  const PAGES = ["/", "/camplist", "/camp/1", "/booking/1", "/products", "/products/1", "/acts", "/login", "/camplogin", "/adminlogin", "/signupuser", "/signupcamp",
    "/member", "/member/bookings", "/member/orders", "/member/points", "/member/coupons", "/member/fav", "/member/profile",
    "/campboss", "/campboss/camps", "/campboss/camps/new", `/campboss/camps/${camps[0].id}/edit`, "/campboss/orders", "/campboss/calendar", "/campboss/profile", "/about", "/contact", "/search?q=營地"];
  const issues = [];
  for (const w of W) {
    await p.setViewportSize({ width: w, height: 900 });
    for (const path of PAGES) {
      await p.goto(BASE + path, { waitUntil: "load" });
      await p.waitForFunction(() => !document.querySelector("main .loading"), null, { timeout: 10000 }).catch(() => issues.push(`${w} ${path} still loading`));
      // 先捲過整頁讓進場動畫都跑完，再量（量的是使用者實際看到的樣子）
      await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 300) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 160)); } window.scrollTo(0, 0); });
      // 畫面下方的進場動畫，捲回頂端後會重置（往下捲時再播一次）；量的是播完後的樣子
      await p.waitForTimeout(400);
      await p.addStyleTag({ content: "[data-rv]{transform:none!important;translate:none!important;scale:none!important;opacity:1!important;transition:none!important}" });
      await p.waitForTimeout(1300);
      const r = await p.evaluate(() => {
        const out = [], de = document.documentElement;
        if (de.scrollWidth > de.clientWidth + 1) out.push(`page scrollX ${de.scrollWidth}>${de.clientWidth}`);
        const vis = (el) => { const s = getComputedStyle(el); const rc = el.getBoundingClientRect(); return s.visibility !== "hidden" && s.display !== "none" && rc.width > 0 && rc.height > 0; };
        for (const el of document.querySelectorAll("main .btn, main .tg, main .st-b, .toggle button, .nav-links a, .nav-links button, main .tabs2 button, main .chips2 button, main .pager button")) {
          if (!vis(el)) continue;
          for (const tn of [...el.querySelectorAll("*"), el].flatMap((x) => [...x.childNodes]).filter((n) => n.nodeType === 3 && n.textContent.trim())) {
            const range = document.createRange(); range.selectNodeContents(tn);
            const tops = new Set([...range.getClientRects()].filter((x) => x.width > 1).map((x) => Math.round(x.top / 4)));
            if (tops.size > 1) { out.push(`wrap: ${el.className.slice(0, 20)} "${el.textContent.trim().slice(0, 14)}"`); break; }
          }
        }
        for (const el of document.querySelectorAll("main *")) {
          if (!vis(el)) continue;
          let a = el.parentElement, scroller = false;
          while (a && a !== document.body) { const o = getComputedStyle(a).overflowX; if (o === "auto" || o === "scroll" || o === "hidden" || (o === "clip" && a.tagName !== "DIV" ? false : o === "clip" && !a.classList.contains("inner"))) { scroller = true; break; } a = a.parentElement; }
          if (scroller) continue;
          const rc = el.getBoundingClientRect();
          if (rc.right > de.clientWidth + 1 || rc.left < -1) { out.push(`overflow: ${el.tagName}.${String(el.className).slice(0, 20)} ${Math.round(rc.left)}..${Math.round(rc.right)}`); break; }
        }
        // select 文字不能壓到箭頭
        for (const s of document.querySelectorAll("main select")) {
          if (!vis(s)) continue;
          const cs = getComputedStyle(s); const pr = parseFloat(cs.paddingRight);
          const c = document.createElement("canvas").getContext("2d"); c.font = `${cs.fontSize} ${cs.fontFamily}`;
          const tw = c.measureText(s.options[s.selectedIndex]?.text || "").width;
          if (tw > s.clientWidth - parseFloat(cs.paddingLeft) - pr + 1) out.push(`select clip: "${s.options[s.selectedIndex]?.text}"`);
          if (pr < 24) out.push(`select arrow pad ${pr}`);
        }
        // 卡片愛心不能壓到切角
        for (const h of document.querySelectorAll(".card .favw")) {
          const pic = h.parentElement.querySelector(".pic"); if (!pic || !vis(h)) continue;
          const a = h.getBoundingClientRect(), pr = pic.getBoundingClientRect();
          if (a.bottom > pr.top + pr.height * 0.7 && a.right > pr.left + pr.width * 0.75) out.push("heart on cut corner");
        }
        return out;
      });
      if (r.length) issues.push(`${w} ${path}: ${[...new Set(r)].slice(0, 6).join(" | ")}`);
      if ([1440, 390].includes(w) && /^\/(campboss|adminlogin|camplist$|$)/.test(path)) await p.screenshot({ path: `${OUT}/${w}${path.replace(/[\/?=]/g, "_")}.png` });
    }
  }
  console.log("ISSUES", issues.length); issues.forEach((x) => console.log(" -", x));
  console.log("ERRORS", errs.length); [...new Set(errs)].forEach((x) => console.log(" *", x));
  await b.close();
})();
