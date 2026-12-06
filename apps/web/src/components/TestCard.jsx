// 綠界測試環境說明＋測試卡號（可一鍵複製）
import { useState } from "react";
import { TEST_CARD } from "../utils/ecpay";

export function TestCardNote() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(TEST_CARD.no.replace(/-/g, "")); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* 瀏覽器不允許時，使用者可手動輸入 */ }
  };
  return (
    <div className="testpay" role="note">
      <p className="tp-h"><b>綠界科技 ECPay 測試環境</b><span>不會實際扣款</span></p>
      <p className="tp-d">按下「確認付款」後會前往綠界的測試付款頁，請在那裡輸入以下測試卡號（不是真的信用卡）：</p>
      <dl className="tp-card">
        <dt>卡號</dt><dd><span className="mono">{TEST_CARD.no}</span><button type="button" className="tp-copy" onClick={copy}>{copied ? "已複製" : "複製"}</button></dd>
        <dt>有效期限</dt><dd>{TEST_CARD.exp}</dd>
        <dt>安全碼</dt><dd className="mono">{TEST_CARD.cvc}</dd>
      </dl>
    </div>
  );
}
