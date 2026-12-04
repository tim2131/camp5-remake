// 彈窗、側邊抽屜、提示訊息：只更新浮層，不重畫整頁（頁面動畫不會重跑）
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Icon } from "../components/Icons";

const UiContext = createContext(null);

export function UiProvider({ children }) {
  const [layer, setLayer] = useState(null); // { kind: 'modal'|'sheet'|'raw', node }
  const [msg, setMsg] = useState(null);
  const t = useRef();

  const close = useCallback(() => setLayer(null), []);
  const modal = useCallback((node, cls = "") => setLayer({ kind: "modal", node, cls }), []);
  const sheet = useCallback((node) => setLayer({ kind: "sheet", node }), []);
  const raw = useCallback((node) => setLayer({ kind: "raw", node }), []);
  const toast = useCallback((text) => {
    setMsg({ text, k: Date.now() });
    clearTimeout(t.current);
    t.current = setTimeout(() => setMsg(null), 2400);
  }, []);
  /** 確認視窗 */
  const confirm = useCallback(({ icon = "warn", title, text, ok = "確定", cancel = "取消", onOk }) => {
    setLayer({
      kind: "modal",
      node: <ConfirmBox icon={icon} title={title} text={text} ok={ok} cancel={cancel} onOk={onOk} close={() => setLayer(null)} />,
    });
  }, []);

  useEffect(() => {
    document.body.style.overflow = layer ? "hidden" : "";
    const onKey = (e) => { if (e.key === "Escape") setLayer(null); };
    if (layer) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [layer]);

  return (
    <UiContext.Provider value={{ modal, sheet, raw, close, toast, confirm, open: !!layer }}>
      {children}
      <div id="ov">
        {layer?.kind === "modal" && (
          <div className="modal" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }} role="dialog" aria-modal="true">
            <div className={"modal-in " + (layer.cls || "")}>
              <button type="button" className="x" onClick={close} aria-label="關閉"><Icon n="close" /></button>
              {layer.node}
            </div>
          </div>
        )}
        {layer?.kind === "sheet" && (
          <div className="sheet" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }} role="dialog" aria-modal="true">{layer.node}</div>
        )}
        {layer?.kind === "raw" && layer.node}
        {msg && <div className="toast" key={msg.k} role="status"><Icon n="check" />{msg.text}</div>}
      </div>
    </UiContext.Provider>
  );
}

function ConfirmBox({ icon, title, text, ok, cancel, onOk, close }) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Icon n={icon === "ok" ? "okm" : icon === "lock" ? "lockm" : "warn"} />
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      <div className="mb">
        {cancel && <button type="button" className="btn btn-o" onClick={close}>{cancel}</button>}
        <button type="button" className="btn btn-p" disabled={busy} onClick={async () => { setBusy(true); try { await onOk?.(); } finally { setBusy(false); } }}><span>{ok}</span></button>
      </div>
    </>
  );
}

export const useUi = () => useContext(UiContext);

/** 抽屜的共用外框 */
export function SheetBox({ title, children, foot }) {
  const { close } = useUi();
  return (
    <div className="sheet-in">
      <div className="sh"><h3>{title}</h3><button type="button" onClick={close} style={{ width: 32, height: 32, color: "var(--ink3)" }} aria-label="關閉"><Icon n="close" /></button></div>
      <div className="sb">{children}</div>
      {foot && <div className="sf">{foot}</div>}
    </div>
  );
}
