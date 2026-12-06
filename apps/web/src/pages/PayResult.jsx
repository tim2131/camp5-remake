// 從綠界測試付款頁回到本站：確認付款結果（以綠界通知伺服器的結果為準；還沒收到時由伺服器向綠界查詢）
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import api, { errMsg } from "../utils/api";
import { useAuth } from "../context/AuthContext";
import { useBooking } from "../context/BookingContext";
import { useUi } from "../context/UiContext";
import { Icon } from "../components/Icons";
import { TestCardNote } from "../components/TestCard";
import { clearPending, readPending, startEcpay } from "../utils/ecpay";
import { fmt } from "../utils/format";

const WAIT_MS = 15000; // 最多等 15 秒：付款成功時綠界導回本站就會帶著結果，通常第一次確認就完成；還沒結果多半是沒有付款

export default function PayResult() {
  const [sp] = useSearchParams();
  const kind = sp.get("kind"), no = sp.get("no");
  const nav = useNavigate();
  const ui = useUi();
  const { member, ready } = useAuth();
  const { update } = useBooking();
  const [st, setSt] = useState(null); // null＝確認中
  const [busy, setBusy] = useState(false);
  const t0 = useRef(Date.now());
  const done = useRef(false); // 付款結果只處理一次（換頁後不要再跑）
  const navRef = useRef(nav), updRef = useRef(update);
  navRef.current = nav; updRef.current = update;

  useEffect(() => {
    if (!member || !kind || !no || done.current) return undefined;
    let stop = false, timer = 0;
    const nav = navRef.current, update = updRef.current;
    const tick = async () => {
      try {
        const { data } = await api.get("/pay/status", { params: { kind, no } });
        if (stop) return;
        if (data.paid) {
          done.current = true;
          const p = readPending();
          clearPending();
          const payTxn = data.txn && data.txn.status === "paid" ? { tradeNo: data.txn.ecpayTradeNo } : null;
          if (kind === "booking") {
            if (p?.no === no && p.last) { update({ last: { ...p.last, payTxn } }); nav("/orders/success", { replace: true }); } else nav(`/member/bookings/${no}`, { replace: true });
          } else if (p?.no === no && p.last) {
            sessionStorage.setItem("camp5-lastorder", JSON.stringify({ ...p.last, payTxn }));
            nav("/p_orders/success", { replace: true });
          } else nav(`/member/orders/${no}`, { replace: true });
          return;
        }
        if (data.orderStatus === 3) { setSt({ ...data, final: "cancel" }); return; }
        if ((data.txn && data.txn.status === "failed") || Date.now() - t0.current > WAIT_MS) { setSt({ ...data, final: "unpaid" }); return; }
        timer = setTimeout(tick, 2500);
      } catch (e) {
        if (!stop) setSt({ final: "error", msg: errMsg(e) });
      }
    };
    tick();
    return () => { stop = true; clearTimeout(timer); };
  }, [member, kind, no]);

  if (!ready) return null;
  if (!member) return <Navigate to="/login" replace state={{ from: `/pay/result?kind=${kind}&no=${no}` }} />;
  if (!kind || !no) return <Navigate to="/member" replace />;
  const detail = kind === "booking" ? `/member/bookings/${no}` : `/member/orders/${no}`;
  const retry = async () => {
    setBusy(true);
    try { await startEcpay(kind, no); } catch (e) { ui.toast(errMsg(e)); setBusy(false); }
  };

  if (!st) {
    return (
      <div className="wrap okpage payres">
        <span className="spin" style={{ display: "inline-block", marginBottom: 18 }} aria-hidden="true"></span>
        <h2>確認付款結果中…</h2>
        <p className="no">正在向綠界科技（測試環境）確認訂單 {no} 的付款結果，請稍候</p>
      </div>
    );
  }
  return (
    <div className="wrap okpage payres">
      <Icon n="warn" w={46} />
      <h2>{st.final === "cancel" ? "這筆訂單已取消" : st.final === "error" ? "無法確認付款結果" : "尚未完成付款"}</h2>
      <p className="no">
        {st.final === "unpaid" && <>訂單 {no} 已成立，但還沒有收到綠界的付款成功通知{st.txn?.msg ? `（${st.txn.msg}）` : ""}。可以重新付款，或稍後到明細查看。</>}
        {st.final === "cancel" && <>訂單 {no} 已取消，不需要付款。</>}
        {st.final === "error" && <>{st.msg}</>}
      </p>
      {st.final === "unpaid" && <>
        <div className="receipt" style={{ textAlign: "left" }}><dl className="kv"><dt>訂單編號</dt><dd>{no}</dd><dt>應付金額</dt><dd style={{ color: "var(--or)" }}>{fmt(st.total)}</dd><dt>付款狀態</dt><dd>待付款</dd></dl></div>
        <div style={{ maxWidth: 560, margin: "24px auto 0", textAlign: "left" }}><TestCardNote /></div>
      </>}
      <div style={{ display: "flex", gap: 14, justifyContent: "center", marginTop: 30, flexWrap: "wrap" }}>
        {st.final === "unpaid" && <button type="button" className="btn btn-p" disabled={busy} onClick={retry}><span>{busy ? "前往付款頁…" : "重新付款"}</span></button>}
        <Link className="btn btn-o" to={detail}>{kind === "booking" ? "查看訂位明細" : "查看購買明細"}</Link>
      </div>
    </div>
  );
}
