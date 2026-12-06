// 頁碼列（前台、後台共用）：最前頁、上一頁、數字頁碼、下一頁、最後頁
// 頁數多時固定顯示 7 格（手機 5 格），中間用「…」省略；格數固定，換頁時整列不會跳動
// 點「…」可以一次往前／往後跳 5 頁
import { useEffect, useState } from "react";

const NARROW = "(max-width: 480px)";

/** 算出要顯示的頁碼：數字或 "prev-gap"／"next-gap" */
export function pageItems(page, pages, slots = 7) {
  if (pages <= slots) return Array.from({ length: pages }, (_, i) => i + 1);
  const side = slots === 5 ? 1 : 2; // 中段除了目前頁以外，左右各顯示幾頁
  const head = slots - 2; // 靠近開頭或結尾時連續顯示的格數
  if (page <= head - 1) return [...Array.from({ length: head }, (_, i) => i + 1), "next-gap", pages];
  if (page >= pages - head + 2) return [1, "prev-gap", ...Array.from({ length: head }, (_, i) => pages - head + 1 + i)];
  const mid = [];
  for (let k = page - side + 1; k <= page + side - 1; k++) mid.push(k);
  return [1, "prev-gap", ...mid, "next-gap", pages];
}

const Arrow = ({ d }) => (
  <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const FIRST = "M8.5 4 4.5 8l4 4M12.5 4l-4 4 4 4";
const PREV = "M10 4 6 8l4 4";
const NEXT = "M6 4l4 4-4 4";
const LAST = "M7.5 4l4 4-4 4M3.5 4l4 4-4 4";

export default function PageNav({ page, pages, onChange, className = "pager" }) {
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia(NARROW).matches);
  useEffect(() => {
    const m = window.matchMedia(NARROW);
    const on = () => setNarrow(m.matches);
    m.addEventListener ? m.addEventListener("change", on) : m.addListener(on);
    return () => (m.removeEventListener ? m.removeEventListener("change", on) : m.removeListener(on));
  }, []);
  if (!pages || pages <= 1) return null;
  const go = (p) => { const n = Math.min(pages, Math.max(1, p)); if (n !== page) onChange(n); };
  const items = pageItems(page, pages, narrow ? 5 : 7);
  const jump = narrow ? 3 : 5;
  return (
    <nav className={"pnav " + className} aria-label="頁碼">
      <button type="button" className="pe" onClick={() => go(1)} disabled={page <= 1} aria-label="最前頁" title="最前頁"><Arrow d={FIRST} /></button>
      <button type="button" className="pe" onClick={() => go(page - 1)} disabled={page <= 1} aria-label="上一頁" title="上一頁"><Arrow d={PREV} /></button>
      {items.map((k) => (typeof k === "string"
        ? <button type="button" key={k} className="gap" onClick={() => go(k === "prev-gap" ? page - jump : page + jump)} aria-label={k === "prev-gap" ? `往前 ${jump} 頁` : `往後 ${jump} 頁`} title={k === "prev-gap" ? `往前 ${jump} 頁` : `往後 ${jump} 頁`}>…</button>
        : <button type="button" key={k} className={k === page ? "on" : ""} onClick={() => go(k)} aria-label={`第 ${k} 頁`} aria-current={k === page ? "page" : undefined}>{k}</button>))}
      <button type="button" className="pe" onClick={() => go(page + 1)} disabled={page >= pages} aria-label="下一頁" title="下一頁"><Arrow d={NEXT} /></button>
      <button type="button" className="pe" onClick={() => go(pages)} disabled={page >= pages} aria-label="最後頁" title="最後頁"><Arrow d={LAST} /></button>
    </nav>
  );
}
