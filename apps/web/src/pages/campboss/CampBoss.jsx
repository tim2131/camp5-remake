// 營主中心（原本 Camp-be-center 的前端）：營運總覽、營地列表、營地上架／編輯、房況日曆、訂單管理（入住、回收審核）、營主資料
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate, useParams } from "react-router-dom";
import api, { errMsg } from "../../utils/api";
import { fmt, pic, slash, today } from "../../utils/format";
import { useAuth } from "../../context/AuthContext";
import { useUi } from "../../context/UiContext";
import { Area, Field, Loading, Qty, Radio, Sel, StB, Switch } from "../../components/ui";
import { Icon } from "../../components/Icons";
import PageNav from "../../components/PageNav";
import { useLogout } from "../../components/Overlays";

const ONAV = [["/campboss", "營運總覽", "grid"], ["/campboss/camps", "營地列表", "tent"], ["/campboss/camps/new", "營地上架", "plus"], ["/campboss/calendar", "房況日曆", "cal"], ["/campboss/orders", "訂單管理", "list"], ["/campboss/profile", "營主資料", "user"]];

function useData(url) {
  const [d, setD] = useState(null);
  const load = useCallback(() => (url ? api.get(url).then((r) => setD(r.data)).catch(() => setD(false)) : Promise.resolve()), [url]);
  useEffect(() => { load(); }, [load]);
  return [d, load];
}
const Back = ({ to }) => <Link to={to} style={{ color: "var(--ink3)", marginRight: 10 }} aria-label="返回"><Icon n="left" w={20} style={{ verticalAlign: "-3px" }} /></Link>;

export function OwnerLayout() {
  const { campmember, ready } = useAuth();
  const { pathname } = useLocation();
  const nav = useNavigate();
  const out = useLogout("campmember");
  const [d] = useData(campmember ? "/campboss/dashboard" : null);
  if (!ready) return <div className="wrap"><Loading /></div>;
  if (!campmember) return <Navigate to="/camplogin" replace state={{ from: pathname }} />;
  const cur = pathname.startsWith("/campboss/camps/new") || pathname.startsWith("/campboss/camps/ok") ? "/campboss/camps/new"
    : ONAV.filter(([to]) => pathname === to || (to !== "/campboss" && pathname.startsWith(to))).pop()?.[0] || "/campboss";
  return (
    <div className="wrap"><div className="mc">
      <aside className="mside oside" style={{ background: "#E3E1D3" }}>
        <div className="me"><span className="ava">{campmember.name.slice(0, 1)}</span><div><b>{campmember.name}</b><small><span>營主</span><i className="dot">・</i><span>{campmember.company_name}</span></small></div><div className="pts">待審核 <b>{d ? d.kpi.pendingRecycle : "—"}</b></div></div>
        <nav aria-label="營主中心">{ONAV.map(([to, t, ic]) => <button type="button" key={to} className={cur === to ? "on" : ""} onClick={() => nav(to)} aria-current={cur === to ? "page" : undefined}><Icon n={ic} />{t}</button>)}</nav>
        <button type="button" className="lo" onClick={out}><Icon n="out" w={16} />登出</button>
      </aside>
      <div style={{ minWidth: 0 }} key={pathname}><Outlet /></div>
    </div></div>
  );
}

function OrderTable({ list, compact }) {
  return (
    <div style={{ overflowX: "auto" }}><table className="table tbl rsp otbl"><thead><tr><th>訂單編號</th><th>旅客</th>{!compact && <th className="hm">帳型</th>}<th className="hm">入住期間</th>{!compact && <th className="hm">金額</th>}<th>狀態</th><th>回收</th><th></th></tr></thead><tbody>
      {list.map((o) => <tr key={o.no}><td>{o.no}</td><td>{o.guest}</td>{!compact && <td className="hm wrap">{o.tents}</td>}<td className="hm">{slash(o.inD).slice(5)} – {slash(o.outD).slice(5)}</td>{!compact && <td className="hm">{fmt(o.total)}</td>}<td><StB s={o.st} /></td><td><StB s={o.recycle} /></td>
        <td>{(() => { const act = o.recycleStatus === "pending" ? "審核回收" : o.st === "今日入住" ? "辦理入住" : /入住中|今日退房/.test(o.st) ? "辦理退房" : ""; return <Link className={"btn btn-xs " + (act ? "btn-p" : "btn-l")} to={`/campboss/orders/${o.no}`}><span>{act || "明細"}</span></Link>; })()}</td></tr>)}
    </tbody></table></div>
  );
}

export function OwnerHome() {
  const [d] = useData("/campboss/dashboard");
  const [orders] = useData("/campboss/orders");
  if (!d) return <Loading />;
  const months = [];
  const now = new Date(Date.now() + 8 * 3600e3);
  for (let i = 5; i >= 0; i--) { const t = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)); months.push([t.toISOString().slice(0, 7), `${t.getUTCMonth() + 1}月`]); }
  const rev = months.map(([k]) => (orders || []).filter((o) => o.st !== "已取消" && o.inD.startsWith(k)).reduce((s, o) => s + o.total, 0));
  const max = Math.max(1000, ...rev);
  return (
    <div data-rv="up">
      <div className="mh2"><h2>營運總覽</h2><span className="sub" style={{ fontSize: 13 }}>{d.company}・{now.getUTCFullYear()} 年 {now.getUTCMonth() + 1} 月</span></div>
      <div className="kpis">
        <div className="kpi"><small>本月營收</small><b data-count={d.kpi.monthRevenue}>{d.kpi.monthRevenue.toLocaleString()}</b><span className="up">NT$・依入住日計算</span></div>
        <div className="kpi"><small>今日入住／在營</small><b>{d.kpi.today}</b><span className="up">組旅客</span></div>
        <div className="kpi"><small>待審核回收</small><b style={{ color: "var(--or)" }}>{d.kpi.pendingRecycle}</b><span className="up">退房時審核</span></div>
        <div className="kpi"><small>已核發點數</small><b>{d.kpi.issuedPoints}</b><span className="up">上架營地 {d.kpi.camps} 個</span></div>
      </div>
      <div className="panel"><h3>近 6 個月營收<span className="sub" style={{ fontSize: 12, fontWeight: 400 }}>單位：千元</span></h3>
        <div className="chart">{months.map(([k, m], i) => <div key={k} className={i === 5 ? "hi" : ""}><b>{rev[i] ? (rev[i] / 1000).toFixed(1) : ""}</b><s style={{ height: Math.max(2, (rev[i] / max) * 120) }}></s>{m}</div>)}</div></div>
      <div className="panel"><h3>今日待辦<Link className="tlink" style={{ fontSize: 13 }} to="/campboss/orders">全部訂單</Link></h3>{d.todo.length ? <OrderTable list={d.todo} compact /> : <p className="sub">今天沒有待辦事項</p>}</div>
      <div className="panel"><h3>即將入住</h3>{d.upcoming.length ? <OrderTable list={d.upcoming} compact /> : <p className="sub">目前沒有即將入住的訂單</p>}</div>
    </div>
  );
}

/** 營地狀態說明（營主看的） */
const CAMP_HINT = {
  0: "已下架：前台不會顯示，可以隨時重新上架",
  2: "平台審核中：審核通過後自動上架，審核期間仍可修改資料",
  3: "平台已退回：請依退回原因修改後重新送審",
  4: "平台停權：前台不會顯示，如有疑問請聯絡平台客服",
};
/** 卡片上的標籤由營地資料自動產生：縣市、環境、帳型（多種帳型顯示 +N） */
function CardTags({ county, env, tents = [], pet, left }) {
  return (
    <div className="tags" style={left ? { justifyContent: "flex-start" } : undefined}>
      {county && <span className="tg o">{county}</span>}{env && <span className="tg g">{env}</span>}
      {tents.length > 0 && <span className="tg" title={tents.length > 1 ? `帳型：${tents.join("、")}` : undefined}>{tents[0]}{tents.length > 1 && <em className="more">+{tents.length - 1}</em>}</span>}
      {pet && <span className="tg l">寵物友善</span>}
    </div>
  );
}

export function OwnerCamps() {
  const ui = useUi();
  const nav = useNavigate();
  const [list, reload] = useData("/campboss/camps");
  const toggle = async (c, on) => {
    try { const r = await api.patch(`/campboss/camps/${c.id}/status`, { valid: on ? 1 : 0 }); ui.toast(`「${c.name}」${r.data.st}`); reload(); } catch (e) { ui.toast(errMsg(e)); }
  };
  const ask = (c, on) => (on ? toggle(c, true) : ui.confirm({ title: `下架「${c.name}」？`, text: c.upcoming ? `下架後前台不再顯示，已成立的 ${c.upcoming} 筆訂位不受影響。` : "下架後前台不再顯示，可以隨時重新上架。", ok: "下架", onOk: () => { ui.close(); toggle(c, false); } }));
  return (
    <div data-rv="up">
      <div className="mh2"><h2>營地列表</h2><button type="button" className="btn btn-p btn-sm" onClick={() => nav("/campboss/camps/new")}><span>＋ 新增營地</span></button></div>
      {!list ? <Loading /> : !list.length ? <div className="panel empty"><h3>還沒有營地</h3><p>新增第一個營地，送出審核後就能上架</p></div> : list.map((c) => (
        <div className="panel pgrid3" key={c.id}>
          <div className="cut" style={{ aspectRatio: "4/3" }}><img src={pic(c.img)} alt="" loading="lazy" /></div>
          <div style={{ minWidth: 0 }}><h3 style={{ marginBottom: 6 }}>{c.name}</h3><p className="sub" style={{ fontSize: 13 }}>{c.addr}</p>
            <div style={{ marginTop: 8 }}><CardTags county={c.county} env={c.env} tents={c.tentNames} left /></div>
            <p style={{ fontSize: 13, marginTop: 8, color: "var(--ink2)" }}>{fmt(c.price)} 起・{c.tents} 種帳型・加購活動 {c.acts} 個{c.valid === 1 ? `・即將入住 ${c.upcoming} 筆` : ""}</p>
            {CAMP_HINT[c.valid] && <p className={"ohint" + (c.valid >= 3 ? " bad" : "")}>{CAMP_HINT[c.valid]}{c.valid === 3 && c.reviewNote ? <><br />退回原因：{c.reviewNote}</> : null}</p>}
          </div>
          <div className="oops">
            {c.valid === 0 || c.valid === 1 ? <span className="osw">{c.st}<Switch label="上架" on={c.valid === 1} onChange={(v) => ask(c, v)} /></span> : <StB s={c.st} />}
            <button type="button" className={"btn btn-sm " + (c.valid === 3 ? "btn-p" : "btn-l")} onClick={() => nav(`/campboss/camps/${c.id}/edit`)}>{c.valid === 3 ? <span>修改並送審</span> : c.valid === 4 ? "查看" : "編輯"}</button>
            {c.valid === 1 && <button type="button" className="btn btn-o btn-sm" onClick={() => nav(`/camp/${c.id}`)}>前台預覽</button>}
          </div>
        </div>))}
    </div>
  );
}

const FAC = [["food", "供早餐"], ["car", "可停車"], ["ac", "冷氣"], ["wifi", "Wi-Fi"], ["tel", "手機訊號"], ["people", "寢具"]];
const emptyTent = { name: "", type: 5, holiday: 1200, weekday: 1000, qty: 5, cap: "4 人" };

function TentBox({ init, types, onSave }) {
  const ui = useUi();
  const [t, setT] = useState(init || emptyTent);
  const [err, setErr] = useState("");
  const set = (k) => (v) => setT((x) => ({ ...x, [k]: v }));
  const save = () => {
    if (!t.name.trim()) return setErr("請輸入帳型名稱");
    if (!(Number(t.weekday) >= 0 && Number(t.holiday) >= 0)) return setErr("請輸入價格");
    onSave({ ...t, name: t.name.trim(), type: Number(t.type), holiday: Number(t.holiday), weekday: Number(t.weekday), qty: Number(t.qty) });
    ui.close();
  };
  return (
    <>
      <h3 style={{ textAlign: "center" }}>帳型設定</h3><p style={{ textAlign: "center" }}>設定帳型名稱、價格與可預訂數量</p>
      {err && <p className="formerr">{err}</p>}
      <div className="f2" style={{ marginTop: 20 }}>
        <Field label="帳型名稱" ph="例如：鐘型帳 B" value={t.name} onChange={set("name")} maxLength={30} />
        <Sel label="類型" value={t.type} onChange={set("type")} options={types.map((x) => ({ v: x.id, t: x.name }))} />
        <Field label="平日價格（NT$）" type="number" min={0} max={100000} value={t.weekday} onChange={set("weekday")} />
        <Field label="假日價格（NT$）" type="number" min={0} max={100000} value={t.holiday} onChange={set("holiday")} />
        <Sel label="可入住人數" value={t.cap} onChange={set("cap")} options={["2 人", "4 人", "6 人", "8 人"]} />
        <label className="fld"><span>可預訂數量</span><Qty min={1} max={50} value={t.qty} onChange={set("qty")} unit=" 帳" /></label>
      </div>
      <div className="mb"><button type="button" className="btn btn-o" onClick={ui.close}>取消</button><button type="button" className="btn btn-p" onClick={save}><span>儲存帳型</span></button></div>
    </>
  );
}

const ACT_PICS = ["xamsHandMade", "diy", "sakura", "tungflower", "hotSpring", "bike", "pet", "feat2"];
const emptyAct = { name: "", price: 300, unit: "人", when: "", intro: "", pts: "", img: "diy" };

/** 加購活動（企劃書：營主可以把營地直接連結環保活動，旅客訂位時一起加購） */
function ActBox({ campId, init, onDone }) {
  const ui = useUi();
  const [a, setA] = useState(init ? { ...emptyAct, ...init, pts: init.pts || "", img: init.img || "diy" } : emptyAct);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => { setA((x) => ({ ...x, [k]: v })); setErr(""); };
  const save = async () => {
    if (a.name.trim().length < 2) return setErr("請輸入活動名稱（2～30 字）");
    if (!a.when.trim()) return setErr("請輸入活動時間，例如：12 月每週六、每天 16:00");
    if (a.intro.trim().length < 10) return setErr("活動介紹至少 10 個字");
    setBusy(true);
    const body = { name: a.name.trim(), price: Number(a.price) || 0, unit: a.unit, when: a.when.trim(), intro: a.intro.trim(), pts: a.pts.trim(), img: a.img };
    try {
      const r = init ? await api.put(`/campboss/acts/${init.id}`, body) : await api.post(`/campboss/camps/${campId}/acts`, body);
      ui.close(); ui.toast(r.data.message); onDone();
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <h3 style={{ textAlign: "center" }}>{init ? "編輯加購活動" : "新增加購活動"}</h3><p style={{ textAlign: "center" }}>旅客訂這個營地時，可以在訂位頁一起加購</p>
      {err && <p className="formerr">{err}</p>}
      <div className="f2" style={{ marginTop: 18 }}>
        <Field label="活動名稱" ph="例如：手做聖誕吊飾" value={a.name} onChange={set("name")} maxLength={30} />
        <Field label="活動時間" ph="例如：12 月每週六" value={a.when} onChange={set("when")} maxLength={30} />
        <Field label="費用（NT$，免費填 0）" type="number" min={0} max={20000} value={a.price} onChange={set("price")} />
        <Sel label="計價單位" value={a.unit} onChange={set("unit")} options={["人", "組", "隻", "帳"].map((u) => ({ v: u, t: "每" + u }))} />
      </div>
      <Area label="活動介紹（10～300 字）" value={a.intro} onChange={set("intro")} />
      <Field label="環保集點說明（選填）" ph="例如：使用自備餐具可多得 5 點" value={a.pts} onChange={set("pts")} maxLength={30} />
      <div className="fld"><span style={{ display: "block", fontSize: 13, color: "var(--ink2)", letterSpacing: ".1em", marginBottom: 8 }}>活動照片</span>
        <div className="apick">{ACT_PICS.map((m) => <button type="button" key={m} aria-pressed={a.img === m} aria-label={`選擇照片 ${m}`} onClick={() => set("img")(m)}><img src={pic(m)} alt="" /></button>)}</div></div>
      <div className="mb"><button type="button" className="btn btn-o" onClick={ui.close}>取消</button><button type="button" className="btn btn-p" disabled={busy} onClick={save}><span>{init ? "儲存活動" : "新增並上架"}</span></button></div>
    </>
  );
}

export function CampEdit() {
  const { id } = useParams();
  const isNew = !id;
  const nav = useNavigate();
  const ui = useUi();
  const fileRef = useRef();
  const [filters] = useData("/filters");
  const [camp] = useData(isNew ? null : `/campboss/camps/${id}`);
  const [f, setF] = useState(null);
  const [acts, setActs] = useState([]);
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (isNew) setF({ name: "", county: 1, env: 1, addr: "", price: 2500, alt: "", pet: false, theme: "", intro: "", intro2: "", note: "入住 15:00 後、退房 11:00 前。營區 22:00 後請降低音量。退房時請將回收物分類後交給營主。", imgs: [], tents: [{ ...emptyTent, name: "鐘型帳 A" }], facility: { food: "", car: "營位旁停車", ac: "", wifi: "", tel: "4G 可", people: "" } });
    else if (camp) { setF({ ...camp, alt: camp.alt || "", facility: { food: "", car: "", ac: "", wifi: "", tel: "", people: "", ...camp.facility } }); setActs(camp.acts || []); }
  }, [camp, isNew]);
  if (camp === false) return <div className="panel empty"><h3>找不到這個營地</h3><Link className="tlink" to="/campboss/camps">回營地列表</Link></div>;
  if (!f || !filters) return <Loading />;
  const set = (k) => (v) => { setF((x) => ({ ...x, [k]: v })); setErrs((e) => ({ ...e, [k]: "" })); };

  const uploadFile = async (file) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return ui.toast("請上傳 JPG、PNG 或 WebP 圖片");
    if (file.size > 2 * 1024 * 1024) return ui.toast("照片請小於 2MB");
    if (f.imgs.length >= 8) return ui.toast("最多 8 張照片");
    setUploading(true);
    try {
      const fd = new FormData(); fd.append("file", file);
      const r = await api.post("/campboss/upload", fd);
      setF((x) => ({ ...x, imgs: x.imgs.concat(r.data.url) }));
      ui.toast("照片已上傳");
    } catch (e) { ui.toast(errMsg(e)); } finally { setUploading(false); if (fileRef.current) fileRef.current.value = ""; }
  };
  const editTent = (i) => ui.modal(<TentBox init={i >= 0 ? f.tents[i] : null} types={filters.tent} onSave={(t) => setF((x) => ({ ...x, tents: i >= 0 ? x.tents.map((o, k) => (k === i ? { ...o, ...t } : o)) : x.tents.concat(t) }))} />, "wide");
  const save = async () => {
    const e = {};
    if (f.name.trim().length < 2) e.name = "請輸入營地名稱（2～40 字）";
    if (f.addr.trim().length < 5) e.addr = "請輸入完整地址";
    if (!(Number(f.price) >= 100)) e.price = "請輸入每晚最低價（100 以上）";
    if (f.intro.trim().length < 10) e.intro = "營地介紹至少 10 個字";
    if (!f.tents.length) e.tents = "請至少新增一種帳型";
    setErrs(e);
    if (Object.keys(e).length) { ui.toast("還有欄位需要修改"); return; }
    setBusy(true);
    const body = { name: f.name.trim(), county: Number(f.county), env: Number(f.env), addr: f.addr.trim(), price: Number(f.price), alt: f.alt ? Number(f.alt) : undefined, pet: !!f.pet, theme: f.theme || "",
      intro: f.intro.trim(), intro2: f.intro2 || "", note: f.note || "", imgs: f.imgs, facility: f.facility,
      tents: f.tents.map((t) => ({ id: t.id, name: t.name, type: Number(t.type), holiday: Number(t.holiday), weekday: Number(t.weekday), qty: Number(t.qty), cap: String(t.cap) })) };
    try {
      if (isNew) { const r = await api.post("/campboss/camps", body); nav("/campboss/camps/ok", { state: { name: body.name, id: r.data.id } }); }
      else { const r = await api.put(`/campboss/camps/${id}`, body); ui.toast(r.data.message); nav("/campboss/camps"); }
    } catch (x) { ui.toast(errMsg(x)); } finally { setBusy(false); }
  };
  const typeName = (t) => filters.tent.find((x) => x.id === Number(t))?.name || "";
  const reloadActs = () => api.get(`/campboss/camps/${id}`).then((r) => setActs(r.data.acts || [])).catch(() => {});
  const editAct = (a) => ui.modal(<ActBox campId={id} init={a} onDone={reloadActs} />, "wide");
  const toggleAct = async (a) => { try { await api.patch(`/campboss/acts/${a.id}/status`, { valid: a.valid ? 0 : 1 }); ui.toast(a.valid ? `「${a.name}」已下架` : `「${a.name}」已上架`); reloadActs(); } catch (e) { ui.toast(errMsg(e)); } };
  const locked = !isNew && camp.valid === 4;
  const tentTypes = [...new Set(f.tents.map((t) => typeName(t.type)).filter(Boolean))];

  return (
    <div data-rv="up">
      <div className="mh2"><h2>{!isNew && <Back to="/campboss/camps" />}{isNew ? "營地上架" : "編輯營地"}</h2>{!isNew && <StB s={camp.st} />}</div>
      {!isNew && CAMP_HINT[camp.valid] && <p className={"ohint" + (camp.valid >= 3 ? " bad" : "")} style={{ margin: "0 0 16px" }}>{CAMP_HINT[camp.valid]}{camp.valid === 3 && camp.reviewNote ? <><br />退回原因：{camp.reviewNote}</> : null}</p>}
      <div className="panel"><h3>前台卡片預覽<span className="sub" style={{ fontSize: 12, fontWeight: 400 }}>修改下方資料會即時更新</span></h3>
        <div className="oprev"><div className="pv cut"><img src={pic(f.imgs[0])} alt="" /></div>
          <div style={{ minWidth: 0 }}><CardTags county={filters.county.find((c) => c.id === Number(f.county))?.name} env={filters.cate.find((e) => e.id === Number(f.env))?.name} tents={tentTypes} pet={f.pet} left />
            <b style={{ display: "block", fontWeight: 500, color: "var(--dg)", letterSpacing: ".1em" }}>{f.name || "營地名稱"}</b><span style={{ fontSize: 13 }}>{fmt(Number(f.price) || 0)} 起</span>
            <p className="sub" style={{ fontSize: 12, marginTop: 6, lineHeight: 1.6 }}>卡片標籤依「縣市、環境特色、帳型類型」自動產生，有多種帳型時顯示「第一種 +N」；「主打／優惠」標籤由平台依活動設定。</p></div></div>
      </div>
      <div className="panel"><h3>營地照片<span className="sub" style={{ fontSize: 12, fontWeight: 400 }}>第一張為封面，最多 8 張</span></h3>
        <div className={"thumbs3" + (f.imgs.length ? "" : " only-up")}>
          {f.imgs.map((m, i) => <div className="t cut" key={m + i}><img src={pic(m)} alt={`照片 ${i + 1}`} /><button type="button" className="x" onClick={() => setF((x) => ({ ...x, imgs: x.imgs.filter((_, k) => k !== i) }))} aria-label="刪除照片">×</button></div>)}
          {f.imgs.length < 8 && <label className="upload" style={{ cursor: "pointer" }}><Icon n="upload" /><span>{uploading ? "上傳中…" : "點擊上傳照片"}</span><small>JPG、PNG、WebP，單張 2MB 以內</small>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => uploadFile(e.target.files[0])} disabled={uploading} /></label>}
        </div>
        {!f.imgs.length && <p className="sub" style={{ fontSize: 12.5, marginTop: 10 }}>沒有上傳照片的話，會先用示範照片。</p>}
      </div>
      <div className="panel"><h3>基本資料</h3>
        <div className="f2">
          <Field label="營地名稱" ph="例如：五峰・樂森營地" value={f.name} onChange={set("name")} err={errs.name} maxLength={40} />
          <Sel label="縣市" value={f.county} onChange={set("county")} options={filters.county.map((c) => ({ v: c.id, t: c.name }))} />
          <Field label="詳細地址" value={f.addr} onChange={set("addr")} err={errs.addr} maxLength={200} />
          <Field label="每晚最低價（NT$）" type="number" min={100} value={f.price} onChange={set("price")} err={errs.price} />
          <Field label="海拔（公尺，選填）" type="number" min={0} max={4000} value={f.alt} onChange={set("alt")} />
          <Sel label="主題" value={f.theme} onChange={set("theme")} options={[{ v: "", t: "無" }, ...filters.themes.filter((t) => t !== "寵物友善").map((t) => ({ v: t, t }))]} />
        </div>
        <Area label="營地介紹" ph="介紹營地特色與環保做法（至少 10 個字）" value={f.intro} onChange={set("intro")} err={errs.intro} />
        <Area label="回收與環保說明（選填）" value={f.intro2} onChange={set("intro2")} />
        <div className="fld"><span style={{ display: "block", fontSize: 13, color: "var(--ink2)", letterSpacing: ".1em", marginBottom: 8 }}>環境特色</span>
          <div className="chips2">{filters.cate.map((e) => <button type="button" key={e.id} className={Number(f.env) === e.id ? "on" : ""} onClick={() => set("env")(e.id)} aria-pressed={Number(f.env) === e.id}>{e.name}</button>)}</div></div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderTop: "1px solid #F0ECE4", fontSize: 14.5 }}><span>寵物友善</span><Switch label="寵物友善" on={!!f.pet} onChange={set("pet")} /></div>
      </div>
      <div className="panel"><h3>設施</h3><div className="f2">{FAC.map(([k, t]) => <Field key={k} label={t + "（沒有就留空）"} value={f.facility[k]} onChange={(v) => setF((x) => ({ ...x, facility: { ...x.facility, [k]: v } }))} maxLength={100} />)}</div></div>
      <div className="panel"><h3>帳型與價格<button type="button" className="btn btn-l btn-xs" onClick={() => editTent(-1)}>＋ 新增帳型</button></h3>
        {errs.tents && <p className="formerr">{errs.tents}</p>}
        <div style={{ overflowX: "auto" }}><table className="table tbl rsp"><thead><tr><th>帳型</th><th>平日</th><th>假日</th><th className="hm">人數</th><th className="hm">數量</th><th></th></tr></thead><tbody>
          {f.tents.map((t, i) => <tr key={i}><td>{t.name}<small style={{ color: "var(--ink3)", marginLeft: 6 }}>{typeName(t.type)}</small></td><td>{fmt(t.weekday)}</td><td>{fmt(t.holiday)}</td><td className="hm">{t.cap}</td><td className="hm">{t.qty} 帳</td>
            <td style={{ whiteSpace: "nowrap" }}><button type="button" className="btn btn-l btn-xs" onClick={() => editTent(i)}>編輯</button> <button type="button" className="btn btn-o btn-xs" onClick={() => setF((x) => ({ ...x, tents: x.tents.filter((_, k) => k !== i) }))}>刪除</button></td></tr>)}
        </tbody></table></div></div>
      <div className="panel"><h3>加購活動{!isNew && !locked && <button type="button" className="btn btn-l btn-xs" onClick={() => editAct(null)} disabled={acts.length >= 6}>＋ 新增活動</button>}</h3>
        {isNew ? <p className="sub" style={{ fontSize: 13 }}>營地送出後，就能在這裡新增手做、導覽等加購活動，旅客訂位時可以一起加購。</p>
          : !acts.length ? <p className="sub" style={{ fontSize: 13 }}>還沒有加購活動。新增後旅客訂這個營地時可以一起加購（例如手做課程、生態導覽）。</p>
          : <div className="oacts">{acts.map((a) => (
            <div className={"oact" + (a.valid ? "" : " off")} key={a.id}><img src={pic(a.img)} alt="" />
              <div style={{ minWidth: 0 }}><h4>{a.name}</h4><p>{a.when}・{a.price ? `${fmt(a.price)}／${a.unit}` : "免費"}{a.valid ? "" : "・已下架"}</p></div>
              <div className="r">{!locked && <><Switch label={`${a.name} 上架`} on={!!a.valid} onChange={() => toggleAct(a)} /><button type="button" className="btn btn-l btn-xs" onClick={() => editAct(a)}>編輯</button></>}</div>
            </div>))}</div>}
      </div>
      <div className="panel"><h3>入住須知</h3><Area label="入住、退房時間與注意事項" value={f.note} onChange={set("note")} /></div>
      <div style={{ display: "flex", gap: 12, justifyContent: "flex-end", marginTop: 20 }}><button type="button" className="btn btn-o" onClick={() => nav("/campboss/camps")}>取消</button><button type="button" className="btn btn-p" disabled={busy || locked} title={locked ? "營地已被平台停權" : undefined} onClick={save}><span>{isNew ? "送出審核" : camp.valid === 3 ? "修改並重新送審" : "儲存變更"}</span></button></div>
    </div>
  );
}

export function CampOk() {
  const nav = useNavigate();
  const { state } = useLocation();
  const { campmember } = useAuth();
  return (
    <div className="panel" style={{ textAlign: "center", padding: "44px 30px" }} data-rv="up">
      <Icon n="okc" />
      <h2 style={{ fontSize: 24, fontWeight: 500, letterSpacing: ".24em", color: "var(--dg)", marginTop: 10 }}>營地已送出審核</h2>
      <p className="sub" style={{ marginTop: 8 }}>「{state?.name || "新營地"}」已送到平台審核，結果會寄到 {campmember?.email}。<br />示範網站可以登入「管理者」帳號，到後台「營地管理 → 待審核」審核看看。</p>
      <div className="otl">{[["送出資料", slash(today()), 1], ["平台審核", "管理者審核內容與照片", 0], ["正式上架", "審核通過後自動上架", 0]].map(([t, d, on], i) => <div key={t} className={on ? "on" : ""}><i>{on ? <Icon n="check" w={14} /> : i + 1}</i><b>{t}</b><small>{d}</small></div>)}</div>
      <div style={{ display: "flex", gap: 12, justifyContent: "center", marginTop: 28, flexWrap: "wrap" }}>
        <button type="button" className="btn btn-p" onClick={() => nav("/campboss/camps")}><span>回營地列表</span></button>
        {state?.id && <button type="button" className="btn btn-o" onClick={() => nav(`/camp/${state.id}`)}>預覽營地頁</button>}
      </div>
    </div>
  );
}

const shiftMonth = (m, n) => { const [y, mo] = m.split("-").map(Number); const t = new Date(Date.UTC(y, mo - 1 + n, 1)); return t.toISOString().slice(0, 7); };

export function OwnerCalendar() {
  const [month, setMonth] = useState(today().slice(0, 7));
  const [camp, setCamp] = useState("");
  const [d] = useData(`/campboss/calendar?month=${month}${camp ? `&camp=${camp}` : ""}`);
  const [orders] = useData("/campboss/orders");
  const [y, mo] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay(), n = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const t0 = today();
  const cells = [];
  for (let i = 0; i < first; i++) cells.push(null);
  for (let k = 1; k <= n; k++) cells.push(`${month}-${String(k).padStart(2, "0")}`);
  while (cells.length % 7) cells.push(null);
  const rows = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  const todayList = (orders || []).filter((o) => o.inD === t0 || o.outD === t0 || o.st === "入住中");
  return (
    <div data-rv="up">
      <div className="mh2"><h2>房況日曆</h2>{d?.camps?.length > 1 ? <select className="form-select sel" value={camp || d.camp?.id || ""} onChange={(e) => setCamp(e.target.value)} aria-label="選擇營地">{d.camps.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select> : <span className="sub" style={{ fontSize: 13 }}>{d?.camp?.name}</span>}</div>
      <div className="panel"><h3><span style={{ display: "flex", gap: 10, alignItems: "center" }}><button type="button" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="上個月"><Icon n="left" w={18} /></button>{y} 年 {mo} 月<button type="button" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="下個月"><Icon n="right" w={18} /></button></span>
        <span className="oleg"><i className="lv1"></i>空位多<i className="lv2"></i>普通<i className="lv3"></i>快滿<i className="lv4"></i>客滿</span></h3>
        {!d ? <Loading h={300} /> : !d.camp ? <p className="sub">還沒有上架中的營地</p> : <div style={{ overflowX: "auto" }}><table className="ocal"><thead><tr>{["日", "一", "二", "三", "四", "五", "六"].map((x) => <th key={x}>{x}</th>)}</tr></thead><tbody>
          {rows.map((r, i) => <tr key={i}>{r.map((ds, k) => {
            if (!ds) return <td key={k}></td>;
            const x = d.days[ds] || { booked: 0, total: 0, checkin: [] }, ratio = x.total ? x.booked / x.total : 0;
            const lv = ratio >= 0.95 ? 4 : ratio >= 0.7 ? 3 : ratio >= 0.35 ? 2 : 1;
            return <td key={k}><div className={`oc lv${lv}${ds < t0 ? " past" : ""}${ds === t0 ? " today" : ""}`} title={x.checkin.length ? `入住：${x.checkin.join("、")}` : undefined}><b>{Number(ds.slice(8))}</b><span>{x.booked}/{x.total}</span></div></td>;
          })}</tr>)}
        </tbody></table></div>}
      </div>
      <div className="panel"><h3>今日入住與退房<Link className="tlink" style={{ fontSize: 13 }} to="/campboss/orders">全部訂單</Link></h3>
        {!orders ? <Loading h={100} /> : todayList.length ? todayList.map((o) => <div className="lrow" style={{ gridTemplateColumns: "1fr auto" }} key={o.no}><div><h4>{o.guest}・{o.tents}</h4><p>{slash(o.inD)} – {slash(o.outD)}・{o.no}</p></div><div style={{ display: "flex", gap: 8, alignItems: "center" }}><StB s={o.st} /><Link className="btn btn-l btn-xs" to={`/campboss/orders/${o.no}`}>明細</Link></div></div>) : <p className="sub">今天沒有入住或退房</p>}</div>
    </div>
  );
}

/** 營主訂單的入住日篩選（營主比較常看「這個月、下個月」） */
function inRange(d, r) {
  if (!r) return true;
  const t = today(), y = Number(t.slice(0, 4)), m = Number(t.slice(5, 7));
  const ym = (yy, mm) => { const x = new Date(yy, mm - 1, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`; };
  if (r === "month") return d.startsWith(ym(y, m));
  if (r === "next") return d.startsWith(ym(y, m + 1));
  if (r === "last") return d.startsWith(ym(y, m - 1));
  if (r === "year") return d.startsWith(String(y));
  return true;
}
const OPER = 15;
export function OwnerOrders() {
  const [list] = useData("/campboss/orders");
  const { state } = useLocation();
  const [tab, setTab] = useState(state?.tab || 0);
  const [q, setQ] = useState("");
  const [camp, setCamp] = useState("");
  const [range, setRange] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [tab, q, camp, range]);
  // 待處理：今天要辦理入住、入住中（退房時審核回收或辦理退房）
  const tabs = ["全部", "待處理", "即將入住", "已完成", "已取消"];
  const fil = [() => true, (o) => o.recycleStatus === "pending" || /今日入住|入住中|今日退房/.test(o.st), (o) => o.st === "已付款", (o) => o.st === "已完成", (o) => o.st === "已取消"];
  const camps = [...new Set((list || []).map((o) => o.campName))];
  const k = q.trim().toLowerCase();
  const base = (list || []).filter((o) => (!camp || o.campName === camp) && inRange(o.inD, range) && (!k || (o.no + o.guest).toLowerCase().includes(k)));
  const L = base.filter(fil[tab]);
  const pages = Math.max(1, Math.ceil(L.length / OPER)), pg = Math.min(page, pages);
  return (
    <div data-rv="up">
      <div className="mh2"><h2>訂單管理</h2></div>
      {!list ? <Loading /> : <>
        <div className="recbar">
          <div className="rec-f">
            <label className="rec-q"><Icon n="search" w={16} /><span className="visually-hidden">搜尋</span>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜尋訂單編號、旅客" maxLength={20} enterKeyHint="search" /></label>
            {camps.length > 1 && <label className="rec-r"><span className="visually-hidden">營地</span>
              <select className="form-select sel" value={camp} onChange={(e) => setCamp(e.target.value)} aria-label="營地"><option value="">所有營地</option>{camps.map((c) => <option key={c}>{c}</option>)}</select></label>}
            <label className="rec-r"><span className="visually-hidden">入住日</span>
              <select className="form-select sel" value={range} onChange={(e) => setRange(e.target.value)} aria-label="入住日">{[["", "全部入住日"], ["month", "入住日：這個月"], ["next", "入住日：下個月"], ["last", "入住日：上個月"], ["year", "入住日：今年"]].map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
          </div>
          <div className="tabs2 rec-tabs" role="tablist">{tabs.map((name, i) => (
            <button type="button" role="tab" key={name} aria-selected={tab === i} className={tab === i ? "on" : ""} onClick={() => setTab(i)}>{name}<span className="rec-n">{base.filter(fil[i]).length}</span></button>
          ))}</div>
        </div>
        {L.length ? <>
          <div className="panel" style={{ padding: "10px 20px" }}><OrderTable list={L.slice((pg - 1) * OPER, pg * OPER)} /></div>
          <div className="rec-foot"><p className="rec-sum">共 {L.length} 筆{pages > 1 ? `・第 ${pg} / ${pages} 頁` : ""}</p>{pages > 1 && <PageNav page={pg} pages={pages} onChange={(p) => { setPage(p); window.scrollTo({ top: 0, behavior: "smooth" }); }} />}</div>
        </> : <div className="empty" style={{ padding: "40px 0" }}><p>沒有符合的訂單</p>{(k || camp || range) && <button type="button" className="btn btn-o btn-sm" style={{ marginTop: 14 }} onClick={() => { setQ(""); setCamp(""); setRange(""); }}>清除篩選</button>}</div>}
      </>}
    </div>
  );
}

const RITEMS = ["寶特瓶", "鋁罐", "玻璃瓶", "紙類"];

export function OwnerOrder() {
  const { no } = useParams();
  const nav = useNavigate();
  const ui = useUi();
  const [o, reload] = useData(`/campboss/orders/${encodeURIComponent(no)}`);
  const [pts, setPts] = useState(20);
  const [items, setItems] = useState({ 寶特瓶: 10, 鋁罐: 6, 玻璃瓶: 0, 紙類: 1 });
  if (o === false) return <div className="panel empty"><h3>找不到這筆訂單</h3><Link className="tlink" to="/campboss/orders">回訂單管理</Link></div>;
  if (!o) return <Loading />;
  const wait = o.recycleStatus === "pending";
  const canCheckin = o.st === "今日入住";
  const canCheckout = (o.st === "入住中" || o.st === "今日退房") && !wait;
  const nItems = RITEMS.reduce((n, k) => n + items[k], 0);
  const checkout = () => ui.confirm({
    icon: "ok", title: "辦理退房？", text: `旅客 ${o.guest} 沒有待審核的回收物，退房後這筆訂位就會完成。`, ok: "確認退房",
    onOk: async () => { try { const r = await api.post(`/campboss/orders/${o.no}/checkout`); ui.close(); ui.toast(r.data.message); reload(); } catch (e) { ui.close(); ui.toast(errMsg(e)); } },
  });
  const checkin = async () => {
    const list = RITEMS.filter((k) => items[k] > 0).map((k) => (k === "紙類" ? `紙類 ${items[k]} 袋` : `${k} × ${items[k]}`));
    try { const r = await api.post(`/campboss/orders/${o.no}/checkin`, { items: list }); ui.toast(r.data.message); reload(); } catch (e) { ui.toast(errMsg(e)); }
  };
  const approve = () => ui.confirm({
    icon: "ok", title: "確認審核通過？", text: `將核發 ${pts} 點給旅客 ${o.guest}${o.isMember ? "" : "（非會員訂單不會入帳）"}，核發後無法收回。`, ok: "確認核發",
    onOk: async () => { try { const r = await api.post(`/campboss/orders/${o.no}/approve`, { points: pts }); ui.close(); ui.toast(r.data.message); nav("/campboss/orders", { state: { tab: 3 } }); } catch (e) { ui.close(); ui.toast(errMsg(e)); } },
  });
  const reject = () => ui.modal(<RejectBox no={o.no} onDone={() => nav("/campboss/orders", { state: { tab: 3 } })} />);
  return (
    <div data-rv="up">
      <div className="mh2"><h2><Back to="/campboss/orders" />訂單 <span className="ono">{o.no}</span></h2><StB s={o.st} /></div>
      <div className="panel"><h3>訂位資料</h3><dl className="kv"><dt>旅客</dt><dd>{o.guest}・{o.phone}{o.contactEmail ? `・${o.contactEmail}` : ""}{o.isMember ? "（會員）" : ""}</dd><dt>營地</dt><dd>{o.campName}</dd><dt>入住期間</dt><dd>{slash(o.inD)} – {slash(o.outD)}</dd><dt>帳型</dt><dd>{o.tents}</dd>
        {o.acts?.length > 0 && <><dt>加購</dt><dd>{o.acts.map((a) => `${a.name} × ${a.qty}`).join("、")}</dd></>}<dt>人數</dt><dd>{o.people} 人</dd><dt>金額</dt><dd>{fmt(o.total)}（{o.pay}・已付款）</dd></dl>
        <p className="sub" style={{ fontSize: 12, marginTop: 10 }}>為保護旅客隱私，姓名與電話會部分遮蔽。</p></div>
      <div className="panel"><h3>回收審核<StB s={o.recycle} /></h3>
        {canCheckin ? <>
          <p className="sub" style={{ fontSize: 13, marginBottom: 12 }}>辦理入住時，先登記旅客預計交回的回收物（退房時再審核、核發點數）。沒有回收物也可以全部填 0 直接入住：</p>
          <div className="f2">{RITEMS.map((k) => <label className="fld" key={k}><span>{k}{k === "紙類" ? "（袋）" : "（個）"}</span><Qty min={0} max={50} value={items[k]} onChange={(v) => setItems((x) => ({ ...x, [k]: v }))} /></label>)}</div>
        </> : o.items.length ? <>
          <p className="sub" style={{ fontSize: 13, marginBottom: 12 }}>旅客登記的回收物：</p>
          <div className="recyc">{o.items.map((x) => { const m = x.match(/^(.+?)(?: × (\d+)| (\d+ 袋))$/); return <div className="ri" key={x}><b>{m ? m[2] || m[3] : "1"}</b>{m ? m[1] : x}</div>; })}</div>
          {o.note && <p className="sub" style={{ fontSize: 13, marginTop: 12 }}>退回原因：{o.note}</p>}
          {wait && <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, marginTop: 22, alignItems: "end" }}>
            <label className="fld" style={{ margin: 0 }}><span>核發點數（5～30 點）</span><Qty min={5} max={30} value={pts} onChange={setPts} unit=" 點" /></label>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}><button type="button" className="btn btn-o btn-sm" onClick={reject}>退回</button><button type="button" className="btn btn-p btn-sm" onClick={approve}><span>審核通過</span></button></div>
          </div>}
        </> : <p className="sub">{o.st === "已取消" ? "訂單已取消。" : canCheckout ? "旅客入住時沒有登記回收物，退房後這筆訂位就會完成。" : o.st === "已完成" ? "這筆訂位沒有回收紀錄。" : "旅客尚未入住，入住日當天可以辦理入住並登記回收物。"}</p>}
      </div>
      {(canCheckin || canCheckout || o.st === "已付款") && <div style={{ display: "flex", gap: 12, justifyContent: "flex-end", marginTop: 20, flexWrap: "wrap" }}>
        <button type="button" className="btn btn-l btn-sm" onClick={() => ui.toast(`旅客電話：${o.phone}（示範，已遮蔽）`)}>聯絡旅客</button>
        {canCheckout ? <button type="button" className="btn btn-p btn-sm" onClick={checkout}><span>辦理退房</span></button>
          : <button type="button" className="btn btn-p btn-sm" disabled={!canCheckin} title={canCheckin ? undefined : "入住日當天才能辦理"} onClick={checkin}><span>{canCheckin && !nItems ? "辦理入住（無回收物）" : "辦理入住"}</span></button>}
      </div>}
    </div>
  );
}

function RejectBox({ no, onDone }) {
  const ui = useUi();
  const reasons = ["回收物未清洗或分類", "數量與登記不符", "其他"];
  const [v, setV] = useState(0);
  const ok = async () => {
    try { const r = await api.post(`/campboss/orders/${no}/reject`, { reason: reasons[v] }); ui.close(); ui.toast(r.data.message); onDone(); } catch (e) { ui.toast(errMsg(e)); }
  };
  return (
    <>
      <Icon n="warn" /><h3>退回回收審核</h3><p>請選擇退回原因，旅客會收到通知。</p>
      <div style={{ display: "grid", gap: 10, textAlign: "left", marginTop: 16 }} role="radiogroup">{reasons.map((t, i) => <Radio key={t} on={v === i} onClick={() => setV(i)}>{t}</Radio>)}</div>
      <div className="mb"><button type="button" className="btn btn-o" onClick={ui.close}>取消</button><button type="button" className="btn btn-p" onClick={ok}><span>確認退回</span></button></div>
    </>
  );
}

export function OwnerProfile() {
  const ui = useUi();
  const { refresh } = useAuth();
  const [me] = useData("/campboss/me");
  const [f, setF] = useState(null);
  const [errs, setErrs] = useState({});
  useEffect(() => { if (me) setF({ name: me.name, phone: me.phone || "", company_name: me.company_name, address: me.address || "", tax_id: me.tax_id || "", bank: me.bank || "" }); }, [me]);
  if (!f) return <Loading />;
  const set = (k) => (v) => { setF((x) => ({ ...x, [k]: v })); setErrs((e) => ({ ...e, [k]: "" })); };
  const save = async () => {
    const e = {};
    if (!f.name.trim()) e.name = "請輸入營主姓名";
    if (!f.company_name.trim()) e.company_name = "請輸入公司名稱";
    if (f.phone && !/^0\d{1,3}-?\d{3,4}-?\d{3,4}$/.test(f.phone.trim())) e.phone = "電話格式不正確";
    if (f.tax_id && !/^\d{8}$/.test(f.tax_id)) e.tax_id = "統一編號為 8 碼數字";
    setErrs(e); if (Object.keys(e).length) return;
    try { const r = await api.put("/campboss/profile", f); ui.toast(r.data.message); refresh(); } catch (x) { ui.toast(errMsg(x)); }
  };
  return (
    <div data-rv="up"><div className="mh2"><h2>營主資料</h2></div>
      <div className="panel"><h3>聯絡資料</h3><div className="f2">
        <Field label="營主姓名" value={f.name} onChange={set("name")} err={errs.name} maxLength={30} />
        <Field label="電話" type="tel" value={f.phone} onChange={set("phone")} err={errs.phone} />
        <Field label="信箱（登入帳號）" type="email" value={me.email} onChange={() => {}} disabled />
        <Field label="公司名稱" value={f.company_name} onChange={set("company_name")} err={errs.company_name} maxLength={60} />
        <Field label="統一編號" value={f.tax_id} onChange={(v) => set("tax_id")(v.replace(/\D/g, "").slice(0, 8))} err={errs.tax_id} inputMode="numeric" />
        <Field label="撥款帳戶（銀行與分行）" value={f.bank} onChange={set("bank")} maxLength={60} />
      </div>
        <Field label="地址" value={f.address} onChange={set("address")} maxLength={200} />
        <div style={{ textAlign: "right" }}><button type="button" className="btn btn-p btn-sm" onClick={save}><span>儲存變更</span></button></div></div>
    </div>
  );
}
