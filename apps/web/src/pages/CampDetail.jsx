// 營地詳細（原本 components/CampDetail.js＋PicSlider＋Map＋TentSelect＋AddAct）：照片、設施、入住須知、地圖、房況日曆、選帳型、加購活動、評價、附近營地
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api, { errMsg } from "../utils/api";
import { addDays, fmt, nightsBetween, slash, today } from "../utils/format";
import { useAuth } from "../context/AuthContext";
import { useUi } from "../context/UiContext";
import { useBooking } from "../context/BookingContext";
import { CampCard, useFav } from "../components/Cards";
import Calendar from "../components/Calendar";
import { Heart, Img, Pager, Qty, Split, Stars, Tabs, Loading } from "../components/ui";
import { Icon } from "../components/Icons";
import { NeedLogin, Lightbox, ReviewBox } from "../components/Overlays";
import NotFound from "./NotFound";

const FAC = [["food", "meal", "供早餐"], ["car", "car", "可停車"], ["ac", "wind", "冷氣"], ["wifi", "wifi", "免費 Wi-Fi"], ["tel", "phone", "手機訊號"], ["people", "bed", "寢具"]];

/** 預設日期：一週後的週五入住、住兩晚 */
export function defaultDates() {
  let d = addDays(today(), 7);
  while (new Date(d + "T00:00:00Z").getUTCDay() !== 5) d = addDays(d, 1);
  return { start: d, end: addDays(d, 2) };
}

function Gallery({ imgs }) {
  const [i, setI] = useState(0);
  const n = imgs.length;
  if (!n) return null;
  return (
    <div className="ix ix-gal gal">
      <div className="main cut zoom">
        <Img n={imgs[i]} alt={`營地照片 ${i + 1}`} eager />
        {n > 1 && <><button type="button" className="arr l" onClick={() => setI((i + n - 1) % n)} aria-label="上一張"><Icon n="left" /></button><button type="button" className="arr r" onClick={() => setI((i + 1) % n)} aria-label="下一張"><Icon n="right" /></button></>}
        <span className="cnt">{i + 1} / {n}</span>
      </div>
      <div className="thumbs">{imgs.map((m, k) => <button type="button" key={k} className={k === i ? "on" : ""} onClick={() => setI(k)} aria-label={`第 ${k + 1} 張`}><Img n={m} /></button>)}</div>
    </div>
  );
}

export function useQuote(campId, book) {
  const [q, setQ] = useState(null);
  const [err, setErr] = useState("");
  const tentsKey = JSON.stringify(book.tents), actsKey = JSON.stringify(book.acts);
  useEffect(() => {
    if (!campId || !book.start || !book.end || !Object.values(book.tents).some(Boolean)) { setQ(null); setErr(""); return; }
    let alive = true;
    const t = setTimeout(() => {
      api.post(`/camp/${campId}/quote`, { start: book.start, end: book.end, tents: book.tents, acts: book.acts, coupon: book.coupon })
        .then((r) => { if (alive) { setQ(r.data); setErr(""); } })
        .catch((e) => { if (alive) { setQ(null); setErr(errMsg(e)); } });
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [campId, book.start, book.end, tentsKey, actsKey, book.coupon]); // eslint-disable-line react-hooks/exhaustive-deps
  return { q, err };
}

export default function CampDetail() {
  const { campId } = useParams();
  const nav = useNavigate();
  const ui = useUi();
  const { member } = useAuth();
  const { book, update, startCamp } = useBooking();
  const [c, setC] = useState(null);
  const [missing, setMissing] = useState(false);
  const [rv, setRv] = useState(null);
  const loaded = useRef(null);

  const load = () => api.get(`/camp/${campId}`).then((r) => { setC(r.data); setRv(r.data.reviews); }).catch(() => setMissing(true));
  useEffect(() => { setC(null); setMissing(false); load(); }, [campId]); // eslint-disable-line react-hooks/exhaustive-deps
  // 進到營地頁：訂房暫存換成這個營地，日期過期就換成預設日期
  useEffect(() => {
    if (!c || loaded.current === c.id) return;
    loaded.current = c.id;
    startCamp(c.id);
    if (!book.start || book.start < today()) update(defaultDates());
    // 換到新營地：預設先選第一種帳型 1 帳，下方馬上看得到預估金額（可以改數量或改選其他帳型）
    if (book.campId !== c.id && c.tents.length) update((b) => (Object.values(b.tents).some(Boolean) ? {} : { tents: { [c.tents[0].id]: 1 } }));
  }, [c]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (c) document.title = c.name + "｜森活營家"; }, [c]);

  const sameCamp = c && book.campId === c.id;
  const { q, err } = useQuote(sameCamp ? c.id : null, book);
  const fav = useFav("camp", c?.id, c?.isFav, c?.fav);
  const tentCount = useMemo(() => Object.values(book.tents).reduce((a, b) => a + (Number(b) || 0), 0), [book.tents]);

  if (missing) return <NotFound />;
  if (!c) return <div className="wrap"><Loading h={600} /></div>;

  const setTent = (id, n) => update((b) => ({ tents: { ...b.tents, [id]: n } }));
  const setAct = (id, n) => update((b) => ({ acts: { ...b.acts, [id]: n } }));
  const bookNow = () => {
    if (!member) return ui.modal(<NeedLogin to={`/camp/${c.id}`} />);
    if (!tentCount) return ui.confirm({ title: "還沒選帳型", text: "請先在「選擇帳型」選擇要預訂的帳篷數量。", ok: "我知道了", cancel: null, onOk: () => { ui.close(); document.querySelector(".tents")?.scrollIntoView({ behavior: "smooth" }); } });
    if (err) return ui.toast(err);
    nav(`/booking/${c.id}`);
  };
  const writeReview = () => {
    if (!member) return ui.modal(<NeedLogin to={`/camp/${c.id}`} />);
    ui.modal(<ReviewBox name={c.name} url={`/member/camp-review/${c.id}`} onDone={() => api.get(`/camp/${c.id}/reviews`).then((r) => setRv(r.data))} />, "wide");
  };
  const rvPage = (p) => api.get(`/camp/${c.id}/reviews`, { params: { page: p } }).then((r) => setRv(r.data));
  const acts = c.acts.filter((a) => !a.eco && a.price > 0);
  const eco = c.acts.find((a) => a.eco);

  return (
    <>
      <div className="wrap">
        <Gallery imgs={c.imgs} />
        <div className="chead" style={{ position: "relative" }} data-rv="up">
          <h1>{c.name}</h1>
          <div className="meta"><div className="tags"><span className="tg o">{c.county}</span><span className="tg g">{c.env}</span>{(c.tentNames?.length ? c.tentNames : c.tent ? [c.tent] : []).map((t) => <span className="tg" key={t}>{t}</span>)}{c.pet && <span className="tg l">寵物友善</span>}</div><Stars n={c.stars} cnt={c.rv} />{c.alt > 0 && <span>海拔 {c.alt} m</span>}</div>
          <p className="sub" style={{ marginTop: 6 }}>{c.addr}</p>
          <Heart on={fav.on} n={fav.n} onClick={fav.toggle} style={{ position: "absolute", right: 0, top: 4 }} />
        </div>
        <p className="cintro" data-rv="up">{c.intro}{c.intro2 && <><br />{c.intro2}</>}</p>

        <div className="cinfo">
          <Tabs tabs={["設施介紹", "入住須知"]} hcls="th" cls="ctabs">{(t) => t === 0
            ? <div className="tb"><div className="fac">{FAC.map(([k, ic, label]) => c.facility?.[k] ? <span key={k} style={{ display: "contents" }}><img src={`/img/${ic}.svg`} alt="" /><span>{label}</span><span className="d">{c.facility[k]}</span></span> : null)}</div>
              <p style={{ marginTop: 22, fontSize: 13, opacity: 0.8 }}>{c.note}</p></div>
            : <div className="tb"><ol className="rules"><li>住宿日前 3 日內不得延期（除人力不可抗拒因素外），延期訂金保留 3 個月（僅限延期一次），並請重新訂房。</li><li>當日不接受退房，如欲更改帳型、人數、延期請於一週前通知。</li><li>旅客於住宿日前 1 天取消，訂房扣訂金總金額 80%；當日取消或未到，沒收訂金總金額 100%。</li><li>22:00 後請降低音量，營區全面禁止燃放煙火。</li><li>退房時請將回收物分類，交由營主審核，審核通過即可獲得森活點數。</li></ol></div>}
          </Tabs>
          <div data-rv="r">
            <div className="map">
              <svg viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden="true"><rect width="400" height="300" fill="#E8ECE1" /><path d="M0 210C80 180 120 230 200 200S330 120 400 140V300H0z" fill="#D6E0CC" /><path d="M-10 90C60 110 120 60 190 80S310 150 410 110" stroke="#B9CDE0" strokeWidth="10" fill="none" /><path d="M40 0L110 300M0 160H400M250 0L300 300" stroke="#fff" strokeWidth="5" /><path d="M0 40L400 250" stroke="#F3E3B9" strokeWidth="7" /><circle cx="320" cy="60" r="30" fill="#CFDDC4" /><circle cx="90" cy="250" r="40" fill="#CFDDC4" /></svg>
              <span className="lb" style={{ left: `${c.map.x * 100}%`, top: `${c.map.y * 100 + 20}%` }}>{c.name}</span>
              <span className="pin" style={{ left: `${c.map.x * 100}%`, top: `${c.map.y * 100 + 20}%` }}><Icon n="pin" /></span>
            </div>
            <div style={{ marginTop: 18 }}><Calendar campId={c.id} start={sameCamp ? book.start : ""} end={sameCamp ? book.end : ""} onPick={(start, end) => update({ start, end })} /></div>
          </div>
        </div>

        <div className="tents"><Split className="sec-t sm" style={{ marginLeft: ".6em" }}>選擇帳型</Split>
          <div style={{ marginTop: 22 }}>{c.tents.map((t, i) => (
            <div className="trow" data-rv="up" style={{ "--d": `${i * 0.08}s` }} key={t.id}>
              <button type="button" className="ti cut zoom" onClick={() => ui.raw(<Lightbox items={c.tents} start={i} />)} aria-label={`看 ${t.name} 大圖`}><Img n={t.img} alt={t.name} /></button>
              <div className="tn"><span className="tg">{t.type}</span>{t.name}</div>
              <div className="tp">假日定價：{fmt(t.holiday)}／帳<br />平日定價：{fmt(t.weekday)}／帳<br />最大入住人數：{t.cap}　<span className="left">共 {t.qty} 帳</span></div>
              <div className="tq"><Qty min={0} max={Math.min(t.qty, 5)} value={(sameCamp && book.tents[t.id]) || 0} onChange={(n) => setTent(t.id, n)} /></div>
            </div>))}</div>
          {err && <p className="formerr" style={{ marginTop: 16 }}>{err}</p>}
        </div>
      </div>

      {acts.length > 0 && <section className="addon bsec"><img className="band top" src="/img/band-p5-top.png" alt="" /><img className="band bot" src="/img/band-p3-bot.png" alt="" /><div className="wrap">
        <div style={{ textAlign: "center" }}><Split className="sec-t">加購活動</Split><p className="sub" style={{ marginTop: 8 }}>參加活動也能拿森活點數{eco ? "・入住就能參加回收集點" : ""}</p></div>
        <div className="acards">{acts.map((a, i) => (
          <div className="acard" data-rv="up" style={{ "--d": `${i * 0.1}s` }} key={a.id}>
            <Link className="ai zoom" to={`/acts/${a.id}`}><Img n={a.img} alt={a.name} /></Link>
            <div className="ab"><h4>{a.name}</h4><p>{a.desc}</p>
              <div className="af"><span style={{ color: "var(--or)" }}>{fmt(a.price)}／{a.unit}</span><Qty min={0} max={6} value={(sameCamp && book.acts[a.id]) || 0} onChange={(n) => setAct(a.id, n)} /></div></div>
          </div>))}</div>
      </div></section>}

      <section className={"rv lsec" + (acts.length ? " under" : "")}><img className="band bot" src="/img/band-p4-bot.png" alt="" /><div className="wrap">
        <div className="rvhead"><Split className="sec-t">營地評價</Split></div>
        <div className="rvsum" data-rv="up">
          <div><div className="big">{(rv && rv.total ? rv.dist.reduce((a, n, i) => a + n * (5 - i), 0) / rv.total : c.stars).toFixed(1)}</div><Stars n={rv && rv.total ? rv.dist.reduce((a, n, i) => a + n * (5 - i), 0) / rv.total : c.stars} cnt={rv ? rv.total : c.rv} noNum /></div>
          <div className="bars">{(rv?.dist || [0, 0, 0, 0, 0]).map((n, i) => { const p = rv && rv.total ? Math.round((n / rv.total) * 100) : 0; return <div key={i}><span>{5 - i} 星</span><s><i style={{ width: `${p}%` }}></i></s><span>{p}%</span></div>; })}</div>
          <button type="button" className="btn btn-l btn-sm" onClick={writeReview}>撰寫評價</button>
        </div>
        {rv && <Pager page={rv.page} pages={rv.pages} onChange={rvPage}><div className="rvlist">{rv.data.map((r) => (
          <div className="rvi" key={r.id}><span className="ava">{r.u[0]}</span><div><div className="who">{r.u}<Stars n={r.s} noNum /></div><div className="tx">{r.t}<small>{r.d}</small></div></div></div>))}</div></Pager>}
      </div></section>

      {c.nearby.length > 0 && <section className="hot" style={{ paddingTop: 60 }}><div className="wrap"><div className="head"><Split className="sec-t">附近也不錯</Split><Link className="more" to="/camplist">看全部營地 <Icon n="arrowR" /></Link></div>
        <div className="grid g3">{c.nearby.map((x, i) => <CampCard key={x.id} c={x} i={i} />)}</div></div></section>}

      <div className="bookbar" id="bookbar"><div className="wrap">
        <div className="dates" style={{ fontSize: 14, color: "var(--ink2)" }}><Icon n="cal" w={16} />{" "}{book.start ? `${slash(book.start).slice(5)} – ${slash(book.end).slice(5)}・${nightsBetween(book.start, book.end)} 晚・` : ""}{tentCount} 帳</div>
        <div className="sum">預估金額<b>{fmt(q ? q.total : 0)}</b></div>
        <button type="button" className="btn btn-p" onClick={bookNow}><span>立即預訂</span></button>
      </div></div>
    </>
  );
}
