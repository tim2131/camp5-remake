// 第一次進站的歡迎卡片（只在首頁出現一次）＋首頁右下角「使用說明」按鈕可以再打開
// 說明這個網站在做什麼、下一步可以做什麼；不遮住整個畫面，隨時可以關掉
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Icon } from "./Icons";

const KEY = "camp5-welcome";
const seen = () => { try { return !!localStorage.getItem(KEY); } catch { return true; } };
const markSeen = () => { try { localStorage.setItem(KEY, "1"); } catch { /* 無痕模式存不了：只是下次還會再出現 */ } };

/** 卡片內容（原型也用同一份文字） */
export const WELCOME = {
  eyebrow: "第一次來嗎？",
  title: "森活營家是環保露營訂位平台",
  flow: [["tent", "預訂營位"], ["recycle", "退房交回收物"], ["gift", "點數換露營用品"]],
  next: [
    ["tent", "找營地、訂營位", "看營地介紹、空位和價格", "/camplist"],
    ["bag", "逛露營用品", "有些商品可以用點數兌換", "/products"],
    ["user", "用營主或管理者身分看後台", "登入頁上方可以切換身分，帳號已經填好", "/camplogin"],
  ],
};

export default function Onboard() {
  const { pathname } = useLocation();
  const nav = useNavigate();
  const { member, info } = useAuth();
  const [open, setOpen] = useState(false);
  const home = pathname === "/";

  // 第一次進到首頁：畫面載入後 1.2 秒才出現，不跟主視覺動畫搶注意力
  useEffect(() => {
    if (!home || seen()) return undefined;
    const t = setTimeout(() => setOpen(true), 1200);
    return () => clearTimeout(t);
  }, [home]);
  // 換到其他頁面就收起來（下一步按鈕本來就會換頁）
  useEffect(() => { if (!home) setOpen(false); }, [home]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => { markSeen(); setOpen(false); };
  const go = (to) => { markSeen(); setOpen(false); nav(to); };
  if (!home) return null;
  return (
    <>
      {open && (
        <section className="welcome" role="dialog" aria-modal="false" aria-labelledby="wc-t">
          <button type="button" className="x" onClick={close} aria-label="關閉"><Icon n="close" /></button>
          <p className="wc-e">{WELCOME.eyebrow}</p>
          <h2 id="wc-t">{WELCOME.title}</h2>
          <ol className="wc-flow">{WELCOME.flow.map(([ic, t], i) => <li key={t}><span><Icon n={ic} w={20} /></span><b>{i + 1}</b>{t}</li>)}</ol>
          <p className="wc-h">你可以先試試：</p>
          <div className="wc-next">{WELCOME.next.map(([ic, t, d, to]) => (
            <button type="button" key={to} onClick={() => go(to)}><span className="wc-ic"><Icon n={ic} w={18} /></span><span className="wc-tx"><b>{t}</b><small>{d}</small></span><Icon n="right" w={16} /></button>
          ))}</div>
          {!member && <p className="wc-tip">訂位、購物要先登入：登入頁已經填好示範帳號，直接按「登入」就可以。</p>}
          <p className="wc-note"><Icon n="shield" w={14} />作品集示範網站・付款不會扣款・你的操作 {info.expiresInHours || 24} 小時後重置</p>
          <button type="button" className="btn btn-o btn-sm wc-close" onClick={close}>先逛逛</button>
        </section>
      )}
      {!open && <button type="button" className="helpbtn" onClick={() => setOpen(true)} aria-label="使用說明" title="使用說明">?</button>}
    </>
  );
}
