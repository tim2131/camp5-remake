// 404
import { useNavigate } from "react-router-dom";
import { Split } from "../components/ui";

export default function NotFound() {
  const nav = useNavigate();
  return (
    <div className="wrap e404">
      <div className="n" data-rv="z">404</div>
      <div><Split className="sec-t plain" style={{ marginTop: 20 }}>迷路了嗎？</Split></div>
      <p className="sub" style={{ margin: "10px 0 30px" }}>這個頁面可能已經移除，或網址輸入錯誤。</p>
      <div style={{ display: "flex", gap: 14, justifyContent: "center" }}><button type="button" className="btn btn-p" onClick={() => nav("/")}><span>回到首頁</span></button><button type="button" className="btn btn-o" onClick={() => nav("/camplist")}>找營地</button></div>
    </div>
  );
}
