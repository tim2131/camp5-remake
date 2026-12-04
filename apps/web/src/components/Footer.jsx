// 頁尾（原本 components/Footer.js）
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useUi } from "../context/UiContext";
import { Icon } from "./Icons";

export default function Footer() {
  const { campmember } = useAuth();
  const ui = useUi();
  const ext = (e) => { e.preventDefault(); ui.toast("示範網站：社群連結未開放"); };
  return (
    <>
      <footer className="foot">
        <div className="mt"></div>
        <div className="fb">
          <div className="brand" data-rv="up"><img className="lg" src="/img/logo.png" alt="" /><img className="wm" src="/img/wordmark-d.png" alt="森活營家" /></div>
          <div className="soc">
            <a href="#" onClick={ext} aria-label="YouTube"><Icon n="yt" /></a>
            <a href="#" onClick={ext} aria-label="Instagram"><Icon n="ig" /></a>
            <a href="#" onClick={ext} aria-label="Facebook"><Icon n="fbl" /></a>
          </div>
          <div className="fl">
            <Link to="/about">關於森活營家</Link>
            <Link to={campmember ? "/campboss" : "/camplogin"}>營主專區</Link>
            <Link to="/terms">服務條款</Link>
            <Link to="/contact/ad">廣告洽談</Link>
            <Link to="/contact">聯絡我們</Link>
          </div>
          <p className="cp">© 2021 森活營家，版權所有。</p>
        </div>
      </footer>
      <button type="button" className="totop" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} aria-label="回到頂端"><Icon n="up" /></button>
      <div className="sprog"></div>
    </>
  );
}
