// 捲動動畫：進場淡入（離開畫面往下時重置，往上捲回來會再播）、數字跳動、視差、卡片傾斜、按鈕水波紋、閱讀進度條
import { useEffect } from "react";
import { useLocation } from "react-router-dom";

function countUp(el) {
  el.querySelectorAll("[data-count]").forEach((n) => {
    if (n.dataset.done) return;
    n.dataset.done = 1;
    const to = +n.dataset.count, dec = (n.dataset.count.split(".")[1] || "").length, t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 1400), e = 1 - Math.pow(1 - k, 3);
      n.textContent = (to * e).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

export function useMotion() {
  const { pathname } = useLocation();

  // 換頁回到頂端
  useEffect(() => { window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" }); }, [pathname]);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // 「wipe」用 clip-path 從左往右展開，元素本身在展開前可見面積是 0，瀏覽器會判定它永遠不在畫面內；
    // 所以改成觀察它的外層，外層進入畫面時再展開它
    const proxy = new Map();
    const io = new IntersectionObserver((es) => es.forEach((en) => {
      (proxy.get(en.target) || [en.target]).forEach((t) => {
        if (en.isIntersecting) { t.classList.add("rv-in"); countUp(t); }
        else if (en.boundingClientRect.top > 0) t.classList.remove("rv-in");
      });
    }), { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    const scan = () => {
      document.querySelectorAll("[data-rv]:not([data-io])").forEach((el) => {
        el.dataset.io = 1;
        if (reduce) { el.classList.add("rv-in"); countUp(el); return; }
        if (el.dataset.rv === "wipe" && el.parentElement) {
          const p = el.parentElement;
          if (!proxy.has(p)) { proxy.set(p, p.hasAttribute("data-rv") ? [p] : []); io.observe(p); }
          proxy.get(p).push(el);
        } else io.observe(el);
      });
    };
    let raf = 0;
    const mo = new MutationObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { scan(); onScroll(); }); });
    mo.observe(document.getElementById("root"), { childList: true, subtree: true });
    scan();

    const onScroll = () => {
      const y = window.scrollY, ih = window.innerHeight;
      // 視差：以畫面中線為基準；圖層上下各多 15% 出血，位移量算到不會露出底色
      document.querySelectorAll("[data-px]").forEach((el) => {
        const r = el.parentElement.getBoundingClientRect();
        if (r.bottom < -50 || r.top > ih + 50) return;
        const h = r.height, k = (0.15 * h) / (ih / 2 + h / 2) * 0.9;
        el.style.transform = `translate3d(0,${((r.top + h / 2 - ih / 2) * k).toFixed(1)}px,0)`;
      });
      const cue = document.querySelector(".hero .cue"); if (cue) cue.classList.toggle("gone", y > 60);
      const tt = document.querySelector(".totop"); if (tt) tt.classList.toggle("show", y > 700);
      const pg = document.querySelector(".sprog"), mx = document.documentElement.scrollHeight - ih;
      if (pg) pg.style.transform = `scaleX(${mx > 0 ? Math.min(1, y / mx) : 0})`;
    };
    const sc = () => requestAnimationFrame(onScroll);
    window.addEventListener("scroll", sc, { passive: true });
    window.addEventListener("resize", sc);

    // 卡片 3D 傾斜（桌機滑鼠）
    const onMove = (e) => {
      const c = e.target.closest?.(".card .pic,.acard,.coupon,.feat .ph");
      document.querySelectorAll(".tilt").forEach((t) => { if (t !== c) { t.style.transform = ""; t.classList.remove("tilt"); } });
      if (!c || reduce) return;
      c.classList.add("tilt");
      const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, yy = (e.clientY - r.top) / r.height - 0.5;
      c.style.transform = `perspective(900px) rotateY(${x * 6}deg) rotateX(${-yy * 6}deg)`;
    };
    // 按鈕水波紋
    const onDown = (e) => {
      const b = e.target.closest?.(".btn:not(.abtn)");
      if (!b || reduce) return;
      const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2, s = document.createElement("span");
      s.className = "rip";
      s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
      b.appendChild(s);
      setTimeout(() => s.remove(), 700);
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("pointerdown", onDown);
    onScroll();
    return () => {
      io.disconnect(); mo.disconnect();
      window.removeEventListener("scroll", sc); window.removeEventListener("resize", sc);
      document.removeEventListener("mousemove", onMove); document.removeEventListener("pointerdown", onDown);
    };
  }, []);
}
