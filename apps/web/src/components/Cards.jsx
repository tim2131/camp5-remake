// 營地卡片（原本 CampListData／Hotcamp）、商品卡片（原本 Hotproduct／ProductsList）
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { errMsg } from "../utils/api";
import { useAuth } from "../context/AuthContext";
import { useUi } from "../context/UiContext";
import { Heart, Img, Stars } from "./ui";
import { NeedLogin, MiniCart } from "./Overlays";

/** 收藏：沒登入跳「請先登入」 */
export function useFav(kind, id, init, n0) {
  const { member } = useAuth();
  const ui = useUi();
  const [on, setOn] = useState(!!init);
  const [n, setN] = useState(n0);
  // 資料載入後（或換了營地／商品）同步成伺服器的狀態
  useEffect(() => { setOn(!!init); setN(n0); }, [id, init, n0]);
  const toggle = async () => {
    if (!member) return ui.modal(<NeedLogin />);
    const was = on;
    setOn(!was); setN((v) => (v === undefined ? v : v + (was ? -1 : 1)));
    try {
      const r = await api.post(kind === "camp" ? `/camp/${id}/fav` : `/products/${id}/fav`);
      setOn(r.data.isFav);
      ui.toast(r.data.isFav ? "已加入我的最愛" : "已從我的最愛移除");
    } catch (e) { setOn(was); setN(n0); ui.toast(errMsg(e)); }
  };
  return { on, n, toggle };
}

/** 卡片標籤：縣市（地址）、環境、帳型都由營地資料自動產生；帳型有多種時顯示「第一種 +N」 */
export const TentTag = ({ c }) => {
  const names = c.tentNames?.length ? c.tentNames : c.tent ? [c.tent] : [];
  if (!names.length) return null;
  return <span className="tg" title={names.length > 1 ? `帳型：${names.join("、")}` : undefined}>{names[0]}{names.length > 1 && <em className="more">+{names.length - 1}</em>}</span>;
};

const Ribbon = ({ tag }) => (tag ? <span className={"ribbon" + (tag === "主打" ? " y" : "")}>{tag === "促銷" ? "優惠" : "主打"}</span> : null);

export function CampCard({ c, i = 0 }) {
  const nav = useNavigate();
  const fav = useFav("camp", c.id, c.isFav);
  const [a, b] = c.name.split("・");
  return (
    <article className="card" data-rv="up" style={{ "--d": `${(i % 3) * 0.12}s` }}>
      <div className="tags"><span className="tg o">{c.county}</span><span className="tg g">{c.env}</span><TentTag c={c} /></div>
      <div className="picw">
        <Link className="pic cut zoom" to={`/camp/${c.id}`} aria-label={c.name}><Ribbon tag={c.tag} /><Img n={c.imgs[0]} alt={c.name} /></Link>
        <Heart className="favw" round on={fav.on} onClick={fav.toggle} />
      </div>
      <h3 className="nm">{b ? <>{a}・<br className="only-m" />{b}</> : c.name}</h3>
      <p className="pr">{c.old > 0 && <span className="price-old">${c.old}</span>}<span className="price">${c.price}起</span></p>
      <Stars n={c.stars} />
      <button type="button" className="btn btn-p btn-sm" onClick={() => nav(`/camp/${c.id}`)}><span>立即預約</span></button>
    </article>
  );
}

/** 加入購物車：商品頁滑出購物車，列表頁跳提示 */
export function useAddCart() {
  const { member, refreshCart } = useAuth();
  const ui = useUi();
  return async (p, { color, size, qty = 1, sheet } = {}) => {
    if (!member) return ui.modal(<NeedLogin />);
    try {
      const r = await api.post("/cart", { pid: p.id, qty, color, size });
      refreshCart(r.data);
      if (sheet) ui.sheet(<MiniCart cart={r.data} added={p.name} />);
      else ui.toast("已加入購物車：" + p.name);
      return r.data;
    } catch (e) { ui.toast(errMsg(e)); return null; }
  };
}

export function ProdCard({ p, i = 0, small }) {
  const add = useAddCart();
  return (
    <article className="card pcard" data-rv="up" style={{ "--d": `${(i % 4) * 0.1}s` }}>
      {!small && <div className="tags"><span className="tg l">{p.cat}</span>{p.pts > 0 && <span className="tg">{p.pts} 點兌換</span>}</div>}
      <Link className="pic cut zoom" to={`/products/${p.id}`} aria-label={p.name}><Ribbon tag={p.tag} /><Img n={p.img} alt={p.name} /></Link>
      <h3 className="nm">{p.name}</h3>
      <p className="pr">{p.old > 0 && <span className="price-old">${p.old}</span>}<span className="price">${p.price}</span></p>
      {!small && <Stars n={p.stars} />}
      {!small && <button type="button" className="btn btn-p btn-sm" onClick={() => add(p)}><span>加入購物車</span></button>}
    </article>
  );
}
