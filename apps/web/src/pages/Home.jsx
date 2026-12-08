// 首頁（原本 pages/Home：主視覺影片、露營→回收→購物、三大特色、熱門營地、熱門商品）
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../utils/api";
import { CampCard, ProdCard } from "../components/Cards";
import { Img, Split } from "../components/ui";
import { Icon } from "../components/Icons";

const MARQ = ["Live green to save more green.", "露營", "回收", "購物", "森活營家"];

export default function Home() {
  const nav = useNavigate();
  const [d, setD] = useState(null);
  const [vid, setVid] = useState(false);
  useEffect(() => { api.get("/home").then((r) => setD(r.data)).catch(() => {}); }, []);
  const toNext = () => { const n = document.getElementById("next"); if (n) window.scrollTo({ top: n.getBoundingClientRect().top + window.scrollY - 40, behavior: "smooth" }); };
  const s = d?.stats || { recycled: 12860, members: 3420, camps: 48, points: 96500 };
  return (
    <>
      <section className="hero">
        <div className="hbg" data-px="1">
          <img className="poster" src="/img/hero.jpg" alt="" />
          <video className={"vid" + (vid ? " on" : "")} autoPlay muted loop playsInline preload="auto" poster="/img/hero.jpg" onPlaying={() => setVid(true)}><source src="/img/hero.mp4" type="video/mp4" /></video>
          <div className="shade"></div>
        </div>
        <div className="leaves" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
        <div className="copy">
          <img className="wm" src="/img/wordmark-d.png" alt="森活營家" />
          <img className="sl" src="/img/slogan.png" alt="Live green to save more green." />
          <div className="hb"><button type="button" className="btn btn-p" onClick={() => nav("/camplist")}><span>找環保營地</span></button><button type="button" className="btn btn-o" style={{ color: "#fff", borderColor: "#fff" }} onClick={() => nav("/acts/1")}>了解回收集點</button></div>
        </div>
        <button type="button" className="cue" onClick={toNext} aria-label="往下看">SCROLL<i></i></button>
      </section>

      <section className="recycle" id="next">
        <div className="rbg"></div><img className="rband rt" src="/img/bg-p2-top2.png" alt="" /><picture><source media="(max-width:767px)" srcSet="/img/bg-p2-bot-m2.png" /><img className="rband rb" src="/img/bg-p2-bot3.png" alt="" /></picture><img className="rband rb0" src="/img/bg-p2-bot03.png" alt="" />
        <div className="rin">
          <h2 data-rv="up">露營很酷，但是我們讓你的露營更與眾不同。</h2>
          <div className="flow">
            <div className="fs" data-rv="up" style={{ "--d": ".1s" }}><h3>露營</h3><img src="/img/step1.png" alt="" /><p>預訂合作的環保營地</p></div>
            <div className="fa" data-rv="wipe" style={{ "--d": ".35s" }}><svg className="fah r" viewBox="0 0 16 20" aria-hidden="true"><path d="M0 0L16 10L0 20Z" fill="#fff" /></svg><svg className="fah d" viewBox="0 0 20 14" aria-hidden="true"><path d="M0 0L20 0L10 14Z" fill="#fff" /></svg></div>
            <div className="fs" data-rv="up" style={{ "--d": ".5s" }}><h3>回收</h3><img src="/img/step2.png" alt="" /><p>退房時交回收物，營主審核給點</p></div>
            <div className="fa" data-rv="wipe" style={{ "--d": ".75s" }}><svg className="fah r" viewBox="0 0 16 20" aria-hidden="true"><path d="M0 0L16 10L0 20Z" fill="#fff" /></svg><svg className="fah d" viewBox="0 0 20 14" aria-hidden="true"><path d="M0 0L20 0L10 14Z" fill="#fff" /></svg></div>
            <div className="fs" data-rv="up" style={{ "--d": ".9s" }}><h3>購物</h3><img src="/img/step3.png" alt="" /><p>用點數兌換環保商品</p></div>
          </div>
        </div>
      </section>

      <section className="feat fe1" style={{ "--fc": "#E9E3DA" }}><img className="band top" src="/img/band-p3-top.png" alt="" /><img className="band bot" src="/img/band-p3-bot.png" alt="" />
        <div className="wrap"><div className="frow">
          <div className="ph frame" data-rv="l"><div className="cut2 zoom"><Img n="feat1" alt="優質環保營地" /></div></div>
          <div className="tx" data-rv="r" style={{ "--d": ".15s" }}><span className="num">01</span><img className="ic" src="/img/tri.png" alt="" /><h3>優質環保營地</h3>
            <p>本網站的環保營地，根據當地特色，選用不同的環保路徑，有些人採用當地食材提供旅客用膳；有些提供環保體驗讓人了解到環境與人息息相關；有些則選用Eco-friendly的沐浴用品，不僅保護環境，也讓遊客可以試著踏出舒適圈之外。</p>
            <button type="button" className="btn btn-p" onClick={() => nav("/camplist")}><span>露營去</span></button></div>
        </div></div>
      </section>
      <section className="feat fe2" style={{ "--fc": "#DCE1D9" }}><img className="band bot" src="/img/band-p4-bot.png" alt="" />
        <div className="wrap"><div className="frow rev">
          <div className="ph frame" data-rv="r"><div className="cut2 zoom"><Img n="feat2" alt="回收兌換點數" /></div></div>
          <div className="tx" data-rv="l" style={{ "--d": ".15s" }}><span className="num">02</span><img className="ic" src="/img/tri.png" alt="" /><h3>回收兌換點數</h3>
            <p>只要本網站訂購露營營地，即可享有參加活動的資格。參加就是對環保盡一份心力，我們不要求回收的數量，不限定回收的種類，只要整理好在check-out的時候交由營主審核完畢，即可獲得點數！該點數可於本網站購物並直接兌換商品。隨手做環保！世界更美好！！</p>
            <button type="button" className="btn btn-p" onClick={() => nav("/acts/1")}><span>參加去</span></button></div>
        </div>
          <div className="stats" data-rv="up" style={{ marginTop: 80 }}>
            <div><b data-count={s.recycled}>{s.recycled.toLocaleString()}</b><span>件回收物</span></div><div><b data-count={s.members}>{s.members.toLocaleString()}</b><span>位森友參與</span></div>
            <div><b data-count={s.camps}>{s.camps}</b><span>個合作營地</span></div><div><b data-count={s.points}>{s.points.toLocaleString()}</b><span>點已核發</span></div>
          </div>
        </div>
      </section>
      <section className="feat fe3" style={{ "--fc": "#E9E3DA" }}>
        <div className="wrap"><div className="frow">
          <div className="ph frame" data-rv="l"><div className="cut2 zoom"><Img n="feat3" alt="優質環保商品" /></div></div>
          <div className="tx" data-rv="r" style={{ "--d": ".15s" }}><span className="num">03</span><img className="ic" src="/img/tri.png" alt="" /><h3>優質環保商品</h3>
            <p>本網站的商品嚴選對環境盡一份心力，無論是對水質不會造成優養化的沐浴乳，或者是每重複使用一次就少一個塑膠杯的環保杯，至使用回收塑膠做成的夾腳拖，皆是對環保有益處的商品。應有盡有。</p>
            <button type="button" className="btn btn-p" onClick={() => nav("/products")}><span>購物去</span></button></div>
        </div></div>
      </section>

      <div className="marq" aria-hidden="true"><div className="tr">{Array(4).fill(MARQ).flat().map((t, i) => <span key={i}>{t}</span>)}</div></div>

      <section className="hot"><div className="wrap">
        <div className="head"><Split className="sec-t">熱門營地</Split><Link className="more" to="/camplist">看全部營地 <Icon n="arrowR" /></Link></div>
        <div className="grid g3">{(d?.camps || []).map((c, i) => <CampCard key={c.id} c={c} i={i} />)}</div>
      </div></section>
      <section className="hot"><div className="wrap">
        <div className="head"><Split className="sec-t">熱門商品</Split><Link className="more" to="/products">看全部商品 <Icon n="arrowR" /></Link></div>
        <div className="grid g4">{(d?.products || []).map((p, i) => <ProdCard key={p.id} p={p} i={i} />)}</div>
      </div></section>
    </>
  );
}
