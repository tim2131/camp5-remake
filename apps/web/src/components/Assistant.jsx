// 營家小幫手「小蛙」：網站導覽＋AI 問答合在同一個面板
// - 第一次進首頁自動打開，先顯示原本的導覽（流程、你可以先試試）
// - 下方可以直接問問題：找營地、查空位、點數與商品（後端用 Gemini 免費額度＋查資料庫；不能用時改規則式回答）
// - 每一頁右下角都有入口；後台（營主、管理者）不顯示
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import api, { errMsg } from "../utils/api";
import { Icon } from "./Icons";
import Frog from "./Frog";

const KEY = "camp5-welcome";
const seen = () => { try { return !!localStorage.getItem(KEY); } catch { return true; } };
const markSeen = () => { try { localStorage.setItem(KEY, "1"); } catch { /* 無痕模式存不了：只是下次還會再出現 */ } };

/** 導覽內容（原型也用同一份文字） */
const WELCOME = {
  hi: "嗨！我是小蛙",
  title: "森活營家是環保露營訂位平台",
  flow: ["預訂營位", "交回收物", "換露營用品"],
  next: [
    ["tent", "找營地、訂營位", "/camplist"],
    ["bag", "逛露營用品（可用點數兌換）", "/products"],
    ["user", "用營主或管理者身分看後台", "/camplogin"],
  ],
};
const ASK = ["這週末南投還有空位嗎？", "推薦可以帶狗的營地", "點數可以換什麼？", "取消訂位要扣多少？"];
const HIDE = /^\/(admin|campboss)(\/|$)/;

export default function Assistant() {
  const { pathname } = useLocation();
  const nav = useNavigate();
  const { member, info } = useAuth();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const home = pathname === "/";

  // 第一次進到首頁：畫面載入後 1.2 秒才出現，不跟主視覺動畫搶注意力
  useEffect(() => {
    if (!home || seen()) return undefined;
    const t = setTimeout(() => setOpen(true), 1200);
    return () => clearTimeout(t);
  }, [home]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  // 有新訊息就捲到最下面
  useEffect(() => { const el = listRef.current; if (el && msgs.length) el.scrollTop = el.scrollHeight; }, [msgs, busy]);

  const close = () => { markSeen(); setOpen(false); };
  const mobile = () => window.matchMedia("(max-width: 640px)").matches;
  const go = (to) => { markSeen(); if (mobile()) setOpen(false); nav(to); };

  const ask = async (text) => {
    const t = String(text || "").trim().slice(0, 200);
    if (!t || busy) return;
    markSeen();
    const history = msgs.filter((m) => !m.err).slice(-6).map((m) => ({ role: m.role, text: m.text }));
    setMsgs((m) => [...m, { role: "user", text: t }]);
    setQ("");
    setBusy(true);
    try {
      const { data } = await api.post("/assistant", { q: t, history }, { timeout: 45000 });
      setMsgs((m) => [...m, { role: "bot", text: data.reply, links: data.links || [] }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: "bot", err: true, text: errMsg(e, "小蛙暫時連不上，請稍後再試一次") }]);
    } finally {
      setBusy(false);
      if (!mobile()) inputRef.current?.focus();
    }
  };

  if (HIDE.test(pathname)) return null;
  return (
    <>
      {open && (
        <section className="assist" role="dialog" aria-modal="false" aria-labelledby="as-t">
          <header className="as-head">
            <span className="as-av"><Frog size={34} /></span>
            <div className="as-ti"><h2 id="as-t">營家小幫手・小蛙</h2><small>找營地、查空位、點數問題都可以問我</small></div>
            <button type="button" className="x" onClick={close} aria-label="關閉小幫手"><Icon n="close" /></button>
          </header>

          <div className="as-body" ref={listRef} aria-live="polite">
            {/* 導覽：小蛙的第一則訊息＋快速入口＋範例問題（筆電高度不用捲動就看得完）；開始對話後收成一行 */}
            {!msgs.length ? (
              <div className="as-guide">
                <div className="as-msg bot as-hello"><span className="as-mini"><Frog size={23} /></span>
                  <div className="as-bub"><b className="as-hi">{WELCOME.hi}</b><p>{WELCOME.title}，三步驟玩法：</p>
                    <ol className="as-flow">{WELCOME.flow.map((t, i) => <li key={t}><b>{i + 1}</b>{t}</li>)}</ol>
                    {!member && <small className="as-tip">訂位、購物要先登入，登入頁已填好示範帳號。</small>}</div></div>
                <p className="as-h">你可以先試試</p>
                <div className="as-next">{WELCOME.next.map(([ic, t, to]) => (
                  <button type="button" key={to} onClick={() => go(to)}><Icon n={ic} w={17} /><span>{t}</span><Icon n="right" w={14} /></button>
                ))}</div>
                <p className="as-h">也可以直接問我</p>
                <div className="as-chips">{ASK.map((t) => <button type="button" key={t} onClick={() => ask(t)} disabled={busy}>{t}</button>)}</div>
              </div>
            ) : (
              <button type="button" className="as-back" onClick={() => setMsgs([])}><Icon n="left" w={14} />回到網站導覽</button>
            )}

            {msgs.map((m, i) => (
              <div key={i} className={"as-msg " + (m.role === "user" ? "me" : "bot") + (m.err ? " err" : "")}>
                {m.role === "bot" && <span className="as-mini"><Frog size={23} /></span>}
                <div className="as-bub">
                  <p>{m.text}</p>
                  {!!m.links?.length && <div className="as-links">{m.links.map((l) => (
                    <button type="button" key={l.to} onClick={() => go(l.to)}>{l.label}<Icon n="right" w={12} /></button>
                  ))}</div>}
                </div>
              </div>
            ))}
            {busy && <div className="as-msg bot"><span className="as-mini"><Frog size={23} /></span><div className="as-bub as-typing" aria-label="小蛙正在想"><i /><i /><i /></div></div>}
          </div>

          <div className="as-foot">
            <form className="as-form" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
              <label htmlFor="as-q" className="visually-hidden">問小蛙</label>
              <input id="as-q" ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} maxLength={200} placeholder="例如：12/20 台中還有空位嗎？" autoComplete="off" enterKeyHint="send" />
              <button type="submit" className="as-send" disabled={busy || !q.trim()} aria-label="送出問題"><Icon n="right" w={18} /></button>
            </form>
            <p className="wc-note" title={`回答由 AI 產生，可能有誤・示範網站付款不會扣款・資料 ${info.expiresInHours || 24} 小時後重置`}><Icon n="shield" w={14} />AI 回答僅供參考・請勿輸入個人資料・付款不會扣款</p>
          </div>
        </section>
      )}
      {!open && (
        <button type="button" className="as-fab" onClick={() => setOpen(true)} aria-label="打開營家小幫手" title="問小蛙">
          <Frog size={40} /><span className="as-fab-t">問小蛙</span>
        </button>
      )}
    </>
  );
}
