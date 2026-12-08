// 頁碼列（前台、後台共用）：最前頁、上一頁、數字頁碼、下一頁、最後頁
// 頁數多時固定顯示 7 格（手機 5 格），中間用「…」省略；格數固定，換頁時整列不會跳動
// 點「…」可以一次往前／往後跳 5 頁
import { useEffect, useState } from "react";

const NARROW = "(max-width: 480px)";

/** 算出要顯示的頁碼：數字或 "prev-gap"／"next-gap" */
function pageItems(page, pages, slots = 7) {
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
  // Bootstrap 的分頁元件（.pagination／.page-item／.page-link），樣式在 bootstrap.scss 換成網站配色
  const Item = ({ on, off, cls = "", label, onClick, children }) => (
    <li className={"page-item" + (on ? " active" : "") + (off ? " disabled" : "")}>
      <button type="button" className={"page-link " + cls} onClick={onClick} disabled={off} aria-label={label} title={label} aria-current={on ? "page" : undefined}>{children}</button>
    </li>
  );
  return (
    <nav className={"pnav " + className} aria-label="頁碼">
      <ul className="pagination">
        <Item cls="pe" off={page <= 1} label="最前頁" onClick={() => go(1)}><Arrow d={FIRST} /></Item>
        <Item cls="pe" off={page <= 1} label="上一頁" onClick={() => go(page - 1)}><Arrow d={PREV} /></Item>
        {items.map((k) => (typeof k === "string"
          ? <Item key={k} cls="gap" label={k === "prev-gap" ? `往前 ${jump} 頁` : `往後 ${jump} 頁`} onClick={() => go(k === "prev-gap" ? page - jump : page + jump)}>…</Item>
          : <Item key={k} on={k === page} label={`第 ${k} 頁`} onClick={() => go(k)}>{k}</Item>))}
        <Item cls="pe" off={page >= pages} label="下一頁" onClick={() => go(page + 1)}><Arrow d={NEXT} /></Item>
        <Item cls="pe" off={page >= pages} label="最後頁" onClick={() => go(pages)}><Arrow d={LAST} /></Item>
      </ul>
    </nav>
  );
}
