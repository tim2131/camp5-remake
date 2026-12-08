// 商品列表（原本 ProductsList.js＋PFilterbar.js）、商品詳細（原本 ProductDetail.js＋ProductReview.js＋SimilarProduct.js）
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import api from "../utils/api";
import { fmt } from "../utils/format";
import { useAuth } from "../context/AuthContext";
import { useUi, SheetBox } from "../context/UiContext";
import { ProdCard, useAddCart, useFav } from "../components/Cards";
import { Chip, Heart, Img, Loading, Pager, Qty, Split, Stars } from "../components/ui";
import { Icon } from "../components/Icons";
import { NeedLogin, ReviewBox } from "../components/Overlays";
import NotFound from "./NotFound";

const PRICES = [["low", "500 以下"], ["mid", "500–1000"], ["high", "1000 以上"]];

function PFilters({ cats, v, set }) {
  const prices = v.price ? v.price.split(",") : [];
  return (
    <>
      <h4>商品分類</h4>
      <div className="opt">{[{ id: "", name: "全部" }].concat(cats).map((c) => {
        const on = String(v.cate || "") === String(c.id);
        return <div className="ix ix-chip" key={c.id || "all"}><button type="button" className={"chip" + (on ? " on" : "")} style={on ? { color: "var(--dg)", fontWeight: 500 } : undefined} onClick={() => set({ cate: c.id })} aria-pressed={on}>{on ? "▸ " : ""}{c.name}</button></div>;
      })}</div>
      <h4>點數兌換</h4>
      <div className="opt"><Chip on={v.pts === "1"} onClick={() => set({ pts: v.pts === "1" ? "" : "1" })}>可用點數兌換</Chip><Chip on={v.sale === "1"} onClick={() => set({ sale: v.sale === "1" ? "" : "1" })}>優惠中</Chip></div>
      <h4>價格</h4>
      <div className="opt">{PRICES.map(([k, t]) => <Chip key={k} on={prices.includes(k)} onClick={() => set({ price: (prices.includes(k) ? prices.filter((x) => x !== k) : prices.concat(k)).join(",") })}>{t}</Chip>)}</div>
    </>
  );
}

export default function ProductsList() {
  const ui = useUi();
  const nav = useNavigate();
  const { member, points } = useAuth();
  const [sp, setSp] = useSearchParams();
  const [cats, setCats] = useState([]);
  const [res, setRes] = useState(null);
  const v = Object.fromEntries(sp);
  useEffect(() => { api.get("/filters").then((r) => setCats(r.data.pcate)).catch(() => {}); }, []);
  useEffect(() => {
    let alive = true;
    api.get("/productslist", { params: v }).then((r) => alive && setRes(r.data)).catch(() => alive && setRes({ total: 0, page: 1, pages: 1, data: [] }));
    return () => { alive = false; };
  }, [sp]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (patch) => {
    const n = new URLSearchParams(sp);
    for (const [k, val] of Object.entries({ ...patch, page: patch.page ?? "" })) { if (val === "" || val == null) n.delete(k); else n.set(k, val); }
    setSp(n, { replace: true });
  };
  const goPage = (p) => { set({ page: p === 1 ? "" : p }); const t = document.querySelector(".mtn"); if (t) window.scrollTo({ top: t.getBoundingClientRect().top + window.scrollY - 60, behavior: "smooth" }); };

  return (
    <>
      <section className="listhero tall lcut"><img src="/img/shop-hero.jpg" alt="" data-px="1" /><div className="tt"><Split as="h1">優質環保商品</Split><p data-rv="up" style={{ "--d": ".4s" }}>每重複使用一次，就少一份垃圾</p></div></section>
      <section className="mtn lmtn" style={{ padding: "40px 0 20px" }}>
        <div className="bg lbg"><img className="lt" src="/img/bg-cl-top.png" alt="" /><img className="lb" src="/img/bg-cl-bot.png" alt="" /></div>
        <div className="wrap"><div className="lay">
          <aside className="side" data-rv="l"><PFilters cats={cats} v={v} set={set} />
            <div style={{ marginTop: 28, background: "var(--dg)", color: "#fff", padding: 18, fontSize: 13, lineHeight: 1.8 }}>
              <b style={{ fontWeight: 500, letterSpacing: ".1em" }}>我的點數</b><br />
              {member ? <>目前有 <b style={{ fontSize: 22, fontWeight: 400 }}>{points ?? "…"}</b> 點</> : "登入後查看點數"}<br />
              <button type="button" className="tlink" style={{ color: "var(--g1)" }} onClick={() => nav(member ? "/member/points" : "/login", { state: { from: "/products" } })}>{member ? "點數紀錄" : "前往登入"}</button>
            </div>
          </aside>
          <div>
            <div className="toolbar"><span>共 <b style={{ color: "var(--dg)" }}>{res ? res.total : "…"}</b> 件商品</span>
              <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <button type="button" className="btn btn-l btn-sm filters-btn" onClick={() => ui.sheet(<PFilterSheet cats={cats} sp={sp} setSp={setSp} />)}><Icon n="filter" w={16} /> 篩選</button>
                <select className="form-select sel" value={v.sort || ""} onChange={(e) => set({ sort: e.target.value })} aria-label="排序"><option value="">推薦排序</option><option value="hot">依熱門排序</option><option value="price_asc">價格低到高</option><option value="price_desc">價格高到低</option></select>
              </span></div>
            {!v.cate && !v.pts && !v.sale && !v.price && (res?.page || 1) === 1 && (
              <div className="feat-p" data-rv="up">
                <Link className="cut zoom" style={{ aspectRatio: "4/3", display: "block" }} to="/products/11"><Img n="product-big" alt="輕量露營爐" /></Link>
                <div style={{ padding: "34px 36px", display: "flex", flexDirection: "column", justifyContent: "center", gap: 10 }}><span className="tg y" style={{ alignSelf: "flex-start" }}>本月主打</span><h3 style={{ fontSize: 24, fontWeight: 500, letterSpacing: ".16em", color: "var(--dg)" }}>輕量露營爐</h3><p className="sub">85 克超輕量，用很多年也不壞，用得久就是最好的環保。</p><p className="price" style={{ fontSize: 20 }}>NT$1,680　<span className="ptsb" style={{ fontSize: 12, background: "var(--lg)", padding: "2px 8px" }}>或 20 點兌換</span></p><button type="button" className="btn btn-p btn-sm" style={{ alignSelf: "flex-start", marginTop: 6 }} onClick={() => nav("/products/11")}><span>看商品</span></button></div>
              </div>)}
            {!res ? <Loading /> : res.data.length === 0
              ? <div className="empty"><h3>找不到符合的商品</h3><p>換個篩選條件試試看</p></div>
              : <Pager page={res.page} pages={res.pages} onChange={goPage}><div className="grid g3">{res.data.map((p, i) => <ProdCard key={p.id} p={p} i={i} />)}</div></Pager>}
          </div>
        </div></div>
      </section>
    </>
  );
}

function PFilterSheet({ cats, sp, setSp }) {
  const ui = useUi();
  const [loc, setLoc] = useState(Object.fromEntries(sp));
  const set = (patch) => setLoc((s) => ({ ...s, ...patch }));
  const apply = () => {
    const n = new URLSearchParams();
    for (const [k, val] of Object.entries(loc)) if (val && k !== "page") n.set(k, val);
    setSp(n, { replace: true }); ui.close();
  };
  return (
    <SheetBox title="篩選" foot={<><button type="button" className="btn btn-p" onClick={apply}><span>套用篩選</span></button><button type="button" className="btn btn-o" onClick={() => setLoc(loc.sort ? { sort: loc.sort } : {})}>清除</button></>}>
      <div className="side"><PFilters cats={cats} v={loc} set={set} /></div>
    </SheetBox>
  );
}

/** 你可能也喜歡：輪播 */
function Similar({ items }) {
  const [i, setI] = useState(0);
  const [top, setTop] = useState(null);
  const box = useRef();
  const steps = Math.max(0, items.length - 4);
  // 箭頭對齊商品圖片的垂直中心（不依賴 container query，舊瀏覽器也一樣）
  useLayoutEffect(() => {
    const fit = () => { const el = box.current, pic = el?.querySelector(".pic"); if (!el || !pic) return; const a = el.getBoundingClientRect(), r = pic.getBoundingClientRect(); setTop(r.top - a.top + r.height / 2); };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [items]);
  const at = top == null ? undefined : { top };
  return (
    <div className="ix ix-car simc" style={{ position: "relative" }} ref={box}>
      <button type="button" className="arr l" style={at} onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0} aria-label="上一個"><Icon n="left" /></button>
      <div className="trk"><div className="trk-in" style={{ "--i": i }}>{items.map((x, k) => <div key={x.id} style={{ flex: "0 0 calc((100% - 78px)/4)" }}><ProdCard p={x} i={k} small /></div>)}</div></div>
      <button type="button" className="arr r" style={at} onClick={() => setI(Math.min(steps, i + 1))} disabled={i >= steps} aria-label="下一個"><Icon n="right" /></button>
    </div>
  );
}

export function ProductDetail() {
  const { productId } = useParams();
  const nav = useNavigate();
  const ui = useUi();
  const { member } = useAuth();
  const add = useAddCart();
  const [p, setP] = useState(null);
  const [missing, setMissing] = useState(false);
  const [img, setImg] = useState(0);
  const [color, setColor] = useState(0);
  const [size, setSize] = useState(0);
  const [qty, setQty] = useState(1);
  const [rv, setRv] = useState(null);
  useEffect(() => {
    setP(null); setMissing(false); setImg(0); setColor(0); setSize(0); setQty(1);
    api.get(`/products/${productId}`).then((r) => { setP(r.data); setRv(r.data.reviews); document.title = r.data.name + "｜森活營家"; }).catch(() => setMissing(true));
  }, [productId]);
  const fav = useFav("product", p?.id, p?.isFav, p?.fav);
  if (missing) return <NotFound />;
  if (!p) return <div className="wrap"><Loading h={600} /></div>;

  const imgs = p.colors.map((c) => c.img).concat(p.colors.length < 3 ? ["product13", "product15"].slice(0, 3 - p.colors.length) : []);
  const opts = { color: p.colors[color]?.n, size: p.sizes[size], qty };
  const buyNow = async () => { if (!member) return ui.modal(<NeedLogin />); if (await add(p, opts)) nav("/p_orders/cart"); };
  const writeReview = () => {
    if (!member) return ui.modal(<NeedLogin />);
    api.get("/member/reviews").then((r) => {
      const pend = r.data.pending.find((x) => x.kind === "product" && x.pid === p.id);
      if (!pend) return ui.confirm({ icon: "warn", title: "購買後才能評價", text: "收到商品後，就可以在「我的評價」或這裡留下心得。", ok: "我知道了", cancel: null, onOk: ui.close });
      ui.modal(<ReviewBox name={p.name} url={`/member/orders/${pend.no}/review`} extra={{ pid: p.id }} onDone={() => api.get(`/products/${p.id}/reviews`).then((x) => setRv(x.data))} />, "wide");
    }).catch(() => {});
  };

  return (
    <>
      <div className="wrap"><div className="pd">
        <div className="pimg" data-rv="l"><div className="ix ix-pick">
          <div className="m cut2"><Img n={imgs[img]} alt={p.name} eager /></div>
          <div className="th">{imgs.map((m, i) => <button type="button" key={i} className={i === img ? "on" : ""} onClick={() => setImg(i)} aria-label={`第 ${i + 1} 張`}><Img n={m} /></button>)}</div>
        </div></div>
        <div data-rv="r" style={{ "--d": ".1s" }}>
          <p className="sub" style={{ fontSize: 13, letterSpacing: ".14em" }}><Link to="/products">商品</Link>　/　<Link to={`/products?cate=${p.catId}`}>{p.cat}</Link></p>
          <h1>{p.name}</h1><Stars n={p.stars} cnt={p.rv} />
          <div className="pp">{p.old > 0 && <span className="price-old" style={{ fontSize: 16 }}>NT${p.old}</span>}<span className="price" style={{ color: "var(--or)" }}>NT${p.price.toLocaleString()}</span>{p.pts > 0 && <span className="ptsb">或 {p.pts} 點兌換</span>}</div>
          <div className="prow"><span>顏色</span><div className="sw">{p.colors.map((c, i) => <button type="button" key={c.n} className={i === color ? "on" : ""} style={{ background: c.c }} onClick={() => { setColor(i); setImg(i); }} aria-label={c.n} aria-pressed={i === color}></button>)}</div><span style={{ fontSize: 13 }}>{p.colors[color]?.n}</span></div>
          {p.sizes.length > 0 && <div className="prow"><span>規格</span><div className="sz">{p.sizes.map((s, i) => <button type="button" key={s} className={i === size ? "on" : ""} onClick={() => setSize(i)} aria-pressed={i === size}>{s}</button>)}</div></div>}
          <div className="prow"><span>數量</span><Qty min={1} max={Math.min(9, p.stock || 9)} value={qty} onChange={setQty} /><span style={{ marginLeft: "auto" }}><Heart on={fav.on} n={fav.n} onClick={fav.toggle} /></span></div>
          <div className="acts"><button type="button" className="btn btn-p" onClick={() => add(p, { ...opts, sheet: true })}><span>加入購物車</span></button><button type="button" className="btn btn-o" onClick={buyNow}>立即購買</button></div>
          <div className="ship"><span><Icon n="truck" />滿 NT$1,000 免運</span><span><Icon n="recycle" />點數可全額兌換</span><span><Icon n="shield" />7 天鑑賞期</span></div>
          <p className="desc">{p.desc}</p>
        </div>
      </div></div>

      <section className="pband"><img src={p.img === "product-big" ? "/img/hotcamp.jpg" : "/img/camp20w.jpg"} alt="" data-px="1" /><p className="q" data-rv="l">帶著走的環保生活</p></section>
      <div className="wrap">
        <div className="alt"><div className="ai" data-rv="l"><Img n={p.colors[Math.min(1, p.colors.length - 1)]?.img} alt="" /></div><div data-rv="r"><h3 className="sec-t sm">商品特色</h3><ul>{p.feats.map((x) => <li key={x}>{x}</li>)}</ul></div></div>
        <div className="alt rev"><div className="ai" data-rv="r"><Img n={imgs[imgs.length - 1]} alt="" /></div><div data-rv="l"><h3 className="sec-t sm">尺寸規格</h3><ul>{Object.entries(p.spec).map(([k, x]) => <li key={k}>{k}：{x}</li>)}</ul></div></div>
      </div>

      <section className="rv lsec has-top" style={{ marginTop: 100 }}><img className="band top" src="/img/band-p5-top-lg.png" alt="" /><img className="band bot" src="/img/band-p4-bot.png" alt="" /><div className="wrap">
        <div className="rvhead"><Split className="sec-t">商品評價</Split><Stars n={p.stars} cnt={p.rv} /><button type="button" className="btn btn-l btn-sm" onClick={writeReview}>撰寫評價</button></div>
        {rv && <Pager page={rv.page} pages={rv.pages} onChange={(pg) => api.get(`/products/${p.id}/reviews`, { params: { page: pg } }).then((r) => setRv(r.data))}>
          <div className="rvlist">{rv.data.map((r) => <div className="rvi" key={r.id}><span className="ava">{r.u[0]}</span><div><div className="who">{r.u}<Stars n={r.s} noNum /></div><div className="tx">{r.t}<small>{r.d}{r.spec ? `・規格：${r.spec}` : ""}</small></div></div></div>)}</div>
        </Pager>}
      </div></section>

      <section className="sim"><div className="wrap">
        <div style={{ textAlign: "center", marginBottom: 34 }}><Split className="sec-t">你可能也喜歡</Split></div>
        <Similar items={p.similar} />
        <div style={{ textAlign: "center", marginTop: 30 }}><button type="button" className="btn btn-o" onClick={() => nav("/products")}>回到商品列表</button></div>
      </div></section>
    </>
  );
}
