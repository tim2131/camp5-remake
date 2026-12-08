// 活動總覽、活動介紹（原本只有營地頁的加購活動 AddAct.js，整理成獨立頁面）
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../utils/api";
import { fmt } from "../utils/format";
import { useAuth } from "../context/AuthContext";
import { Img, Loading, PTitle, Pager, Split } from "../components/ui";
import NotFound from "./NotFound";

const KIND = (a) => (/手做|手作/.test(a.name) ? 2 : 1);

function ActCard({ a, i, more = true }) {
  const nav = useNavigate();
  return (
    <div className="acard" data-rv="up" style={{ "--d": `${(i % 4) * 0.1}s` }}>
      <Link className="ai zoom cut" to={`/acts/${a.id}`}><Img n={a.img} alt={a.name} /></Link>
      <div className="ab"><h4>{a.name}</h4>{more && <p>{a.desc}</p>}
        <div className="af" style={more ? undefined : { marginTop: 6 }}><span className="sub" style={{ fontSize: 12 }}>{a.when}{more ? `・${a.place.split("・")[0]}` : ""}</span><span style={{ color: "var(--or)" }}>{fmt(a.price)}</span></div>
        {more && <button type="button" className="btn btn-o btn-sm btn-w" style={{ marginTop: 12 }} onClick={() => nav(`/acts/${a.id}`)}>看活動</button>}
      </div>
    </div>
  );
}

const PER = 12; // 一頁 12 個活動（4 欄 × 3 列）
export default function Acts() {
  const nav = useNavigate();
  const [acts, setActs] = useState(null);
  const [f, setF] = useState(0);
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [f]);
  useEffect(() => { api.get("/acts").then((r) => setActs(r.data)).catch(() => setActs([])); }, []);
  if (!acts) return <div className="wrap"><PTitle t="活動總覽" sub="參加活動、回收集點，讓每一次露營都更有意義" /><Loading /></div>;
  const eco = acts.find((a) => a.eco);
  const rest = acts.filter((a) => !a.eco && (f === 0 || KIND(a) === f));
  const pages = Math.max(1, Math.ceil(rest.length / PER));
  return (
    <div className="wrap">
      <PTitle t="活動總覽" sub="參加活動、回收集點，讓每一次露營都更有意義" />
      {eco && <div className="ecoban" data-rv="z"><div className="ei"><Img n={eco.img} alt={eco.name} /></div><div className="et"><span className="tg o">常態活動</span><h2>{eco.name}</h2><p>{eco.desc}</p>
        <ol><li>在森活營家預訂合作營地</li><li>露營期間把回收物分類整理好</li><li>退房時交給營主審核</li><li>點數入帳，在商城折抵或兌換</li></ol>
        <button type="button" className="btn btn-p" onClick={() => nav(`/acts/${eco.id}`)}><span>參加去</span></button></div></div>}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", margin: "80px 0 30px", flexWrap: "wrap", gap: 16 }}><Split className="sec-t">季節限定・加購活動</Split>
        <div className="sz">{["全部", "自然體驗", "手作"].map((t, i) => <button type="button" key={t} className={f === i ? "on" : ""} onClick={() => setF(i)} aria-pressed={f === i}>{t}</button>)}</div></div>
      <Pager page={Math.min(page, pages)} pages={pages} onChange={(n) => { setPage(n); window.scrollTo({ top: 0, behavior: "smooth" }); }}><div className="grid g4" style={{ gap: "34px 26px" }}>{rest.slice((Math.min(page, pages) - 1) * PER, Math.min(page, pages) * PER).map((a, i) => <ActCard key={a.id} a={a} i={i} />)}</div></Pager>
    </div>
  );
}

export function ActDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { member } = useAuth();
  const [a, setA] = useState(null);
  const [all, setAll] = useState([]);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    setA(null); setMissing(false);
    api.get(`/acts/${id}`).then((r) => { setA(r.data); document.title = r.data.name + "｜森活營家"; }).catch(() => setMissing(true));
    api.get("/acts").then((r) => setAll(r.data)).catch(() => {});
  }, [id]);
  if (missing) return <NotFound />;
  if (!a) return <div className="wrap"><Loading h={500} /></div>;
  return (
    <div className="wrap">
      <div className="adet">
        <div className="ai cut2 zoom" data-rv="l"><Img n={a.img} alt={a.name} eager /></div>
        <div data-rv="r">
          <p className="sub" style={{ fontSize: 13, letterSpacing: ".14em" }}><Link to="/acts">活動總覽</Link>　/　{a.eco ? "常態活動" : "加購活動"}</p>
          <h1>{a.name}</h1>
          <dl className="kv"><dt>活動時間</dt><dd>{a.when}</dd><dt>活動地點</dt><dd>{a.place}</dd><dt>費用</dt><dd style={{ color: "var(--or)" }}>{a.price ? `${fmt(a.price)}／${a.unit}` : "免費"}</dd><dt>森活點數</dt><dd>{a.pts}</dd></dl>
          <p style={{ lineHeight: 2, color: "var(--ink2)" }}>{a.desc}</p>
          <div style={{ display: "grid", gap: 12, marginTop: 28 }}>{a.eco
            ? <><button type="button" className="btn btn-p" onClick={() => nav("/camplist")}><span>找合作營地</span></button><button type="button" className="btn btn-o" onClick={() => nav(member ? "/member/points" : "/login", { state: { from: "/member/points" } })}>{member ? "查看我的點數" : "登入查看點數"}</button></>
            : <><button type="button" className="btn btn-p" onClick={() => nav(a.camp_id ? `/camp/${a.camp_id}` : "/camplist")}><span>預訂營地時加購</span></button><button type="button" className="btn btn-o" onClick={() => nav("/acts")}>看其他活動</button></>}</div>
        </div>
      </div>
      {a.eco
        ? <div style={{ marginTop: 80 }}><Split className="sec-t">回收怎麼換點數？</Split>
          <div className="vals" style={{ marginTop: 30 }}>
            <div data-rv="up"><img src="/img/step1.png" alt="" /><b>入住合作營地</b><p>在森活營家預訂，就能參加回收集點</p></div>
            <div data-rv="up" style={{ "--d": ".15s" }}><img src="/img/step2.png" alt="" /><b>退房交回收物</b><p>寶特瓶、鋁罐、紙類都可以，整理乾淨交給營主</p></div>
            <div data-rv="up" style={{ "--d": ".3s" }}><img src="/img/step3.png" alt="" /><b>點數兌換商品</b><p>審核後點數入帳，1 點可折 NT$1 或直接兌換商品</p></div>
          </div>
          <div className="panel" style={{ marginTop: 30 }} data-rv="up"><h3>點數怎麼算</h3>
            <div style={{ overflowX: "auto" }}><table className="table tbl"><thead><tr><th>回收物</th><th>標準</th><th>點數</th></tr></thead><tbody>
              <tr><td>寶特瓶、鋁罐</td><td>每 10 個</td><td>5 點</td></tr><tr><td>玻璃瓶</td><td>每 5 個</td><td>5 點</td></tr><tr><td>紙類</td><td>每袋（約 2 公斤）</td><td>5 點</td></tr><tr><td>參加營地淨灘、淨山</td><td>每次</td><td>10 點</td></tr></tbody></table></div>
            <p className="sub" style={{ fontSize: 12.5, marginTop: 10 }}>每次入住最多 30 點，點數有效期限 2 年。</p></div>
        </div>
        : <div style={{ marginTop: 80 }}><Split className="sec-t">其他活動</Split>
          <div className="grid g4" style={{ marginTop: 30 }}>{all.filter((x) => !x.eco && x.id !== a.id).slice(0, 4).map((x, i) => <ActCard key={x.id} a={x} i={i} more={false} />)}</div></div>}
    </div>
  );
}
