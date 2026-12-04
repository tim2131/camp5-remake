// 營主中心（原本 Camp-be-center 的前端）：營運總覽、營地列表、營地上架／編輯、房況日曆、訂單管理（入住、回收審核）、營主資料
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate, useParams } from "react-router-dom";
import api, { errMsg } from "../../utils/api";
import { fmt, pic, slash, today } from "../../utils/format";
import { useAuth } from "../../context/AuthContext";
import { useUi } from "../../context/UiContext";
import { Area, Field, Loading, Qty, Radio, Sel, StB, Switch, Tabs } from "../../components/ui";
import { Icon } from "../../components/Icons";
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
        <div className="me"><span className="ava">{campmember.name.slice(0, 1)}</span><div><b>{campmember.name}</b><small>營主・{campmember.company_name}</small></div><div className="pts">待審核 <b>{d ? d.kpi.pendingRecycle : "—"}</b></div></div>
        <nav aria-label="營主中心">{ONAV.map(([to, t, ic]) => <button type="button" key={to} className={cur === to ? "on" : ""} onClick={() => nav(to)} aria-current={cur === to ? "page" : undefined}><Icon n={ic} />{t}</button>)}</nav>
        <button type="button" className="lo" onClick={out}><Icon n="out" w={16} />登出</button>
      </aside>
      <div style={{ minWidth: 0 }} key={pathname}><Outlet /></div>
    </div></div>
  );
}

function OrderTable({ list, compact }) {
  return (
    <div style={{ overflowX: "auto" }}><table className="tbl rsp"><thead><tr><th>訂單編號</th><th>旅客</th>{!compact && <th>帳型</th>}<th>入住期間</th>{!compact && <th>金額</th>}<th>狀態</th><th>回收</th><th></th></tr></thead><tbody>
      {list.map((o) => <tr key={o.no}><td>{o.no}</td><td>{o.guest}</td>{!compact && <td className="hm">{o.tents}</td>}<td className="hm">{slash(o.inD).slice(5)} – {slash(o.outD).slice(5)}</td>{!compact && <td className="hm">{fmt(o.total)}</td>}<td><StB s={o.st} /></td><td><StB s={o.recycle} /></td>
        <td><Link className={"btn btn-xs " + (o.recycleStatus === "pending" || o.st === "今日入住" ? "btn-p" : "btn-l")} to={`/campboss/orders/${o.no}`}><span>{o.recycleStatus === "pending" ? "審核回收" : o.st === "今日入住" ? "辦理入住" : "明細"}</span></Link></td></tr>)}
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

export function OwnerCamps() {
  const ui = useUi();
  const nav = useNavigate();
  const [list, reload] = useData("/campboss/camps");
  const toggle = async (c, on) => {
    try { const r = await api.patch(`/campboss/camps/${c.id}/status`, { valid: on ? 1 : 0 }); ui.toast(`「${c.name}」${r.data.st}`); reload(); } catch (e) { ui.toast(errMsg(e)); }
  };
  return (
    <div data-rv="up">
      <div className="mh2"><h2>營地列表</h2><button type="button" className="btn btn-p btn-sm" onClick={() => nav("/campboss/camps/new")}><span>＋ 新增營地</span></button></div>
      {!list ? <Loading /> : !list.length ? <div className="panel empty"><h3>還沒有營地</h3><p>新增第一個營地，送出審核後就能上架</p></div> : list.map((c) => (
        <div className="panel pgrid3" key={c.id}>
          <div className="cut" style={{ aspectRatio: "4/3" }}><img src={pic(c.img)} alt="" loading="lazy" /></div>
          <div><h3 style={{ marginBottom: 6 }}>{c.name}</h3><p className="sub" style={{ fontSize: 13 }}>{c.addr}</p>
            <div className="tags" style={{ justifyContent: "flex-start", marginTop: 8 }}><span className="tg o">{c.county}</span><span className="tg">{c.tents} 種帳型</span><span className="tg g">{fmt(c.price)} 起</span></div>
            <p style={{ fontSize: 13, marginTop: 8, color: "var(--ink2)" }}>{c.valid === 2 ? "平台審核中・審核通過後自動上架（示範網站不會真的審核）" : `即將入住 ${c.upcoming} 筆訂單`}</p></div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-end" }}>
            {c.valid === 2 ? <span className="st-b wait">審核中</span> : <span style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>{c.st}<Switch label="上架" on={c.valid === 1} onChange={(v) => toggle(c, v)} /></span>}
            <button type="button" className="btn btn-l btn-sm" onClick={() => nav(`/campboss/camps/${c.id}/edit`)}>編輯</button>
            <button type="button" className="btn btn-o btn-sm" onClick={() => nav(`/camp/${c.id}`)}>預覽</button>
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

export function CampEdit() {
  const { id } = useParams();
  const isNew = !id;
  const nav = useNavigate();
  const ui = useUi();
  const fileRef = useRef();
  const [filters] = useData("/filters");
  const [camp] = useData(isNew ? null : `/campboss/camps/${id}`);
  const [f, setF] = useState(null);
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (isNew) setF({ name: "", county: 1, env: 1, addr: "", price: 2500, alt: "", pet: false, theme: "", intro: "", intro2: "", note: "入住 15:00 後、退房 11:00 前。營區 22:00 後請降低音量。退房時請將回收物分類後交給營主。", imgs: [], tents: [{ ...emptyTent, name: "鐘型帳 A" }], facility: { food: "", car: "營位旁停車", ac: "", wifi: "", tel: "4G 可", people: "" } });
    else if (camp) setF({ ...camp, alt: camp.alt || "", facility: { food: "", car: "", ac: "", wifi: "", tel: "", people: "", ...camp.facility } });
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

  return (
    <div data-rv="up">
      <div className="mh2"><h2>{!isNew && <Back to="/campboss/camps" />}{isNew ? "營地上架" : "編輯營地"}</h2>{!isNew && <StB s={camp.st} />}</div>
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
        <div style={{ overflowX: "auto" }}><table className="tbl rsp"><thead><tr><th>帳型</th><th>平日</th><th>假日</th><th>人數</th><th>數量</th><th></th></tr></thead><tbody>
          {f.tents.map((t, i) => <tr key={i}><td>{t.name}<small style={{ color: "var(--ink3)", marginLeft: 6 }}>{typeName(t.type)}</small></td><td>{fmt(t.weekday)}</td><td>{fmt(t.holiday)}</td><td className="hm">{t.cap}</td><td className="hm">{t.qty} 帳</td>
            <td style={{ whiteSpace: "nowrap" }}><button type="button" className="btn btn-l btn-xs" onClick={() => editTent(i)}>編輯</button> <button type="button" className="btn btn-o btn-xs" onClick={() => setF((x) => ({ ...x, tents: x.tents.filter((_, k) => k !== i) }))}>刪除</button></td></tr>)}
        </tbody></table></div></div>
      <div className="panel"><h3>入住須知</h3><Area label="入住、退房時間與注意事項" value={f.note} onChange={set("note")} /></div>
      <div style={{ display: "flex", gap: 12, justifyContent: "flex-end", marginTop: 20 }}><button type="button" className="btn btn-o" onClick={() => nav("/campboss/camps")}>取消</button><button type="button" className="btn btn-p" disabled={busy} onClick={save}><span>{isNew ? "送出上架" : "儲存變更"}</span></button></div>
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
      <p className="sub" style={{ marginTop: 8 }}>「{state?.name || "新營地"}」會在 1–3 個工作天內完成審核，結果會寄到 {campmember?.email}</p>
      <div className="otl">{[["送出資料", slash(today()), 1], ["資料審核", "1–3 個工作天", 0], ["正式上架", "審核通過後自動上架", 0]].map(([t, d, on], i) => <div key={t} className={on ? "on" : ""}><i>{on ? <Icon n="check" w={14} /> : i + 1}</i><b>{t}</b><small>{d}</small></div>)}</div>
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
      <div className="mh2"><h2>房況日曆</h2>{d?.camps?.length > 1 ? <select className="sel" value={camp || d.camp?.id || ""} onChange={(e) => setCamp(e.target.value)} aria-label="選擇營地">{d.camps.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select> : <span className="sub" style={{ fontSize: 13 }}>{d?.camp?.name}</span>}</div>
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

export function OwnerOrders() {
  const [list] = useData("/campboss/orders");
  const { state } = useLocation();
  const [q, setQ] = useState("");
  const tabs = ["全部", "待審核回收", "即將入住", "已完成"];
  const fil = [() => true, (o) => o.recycleStatus === "pending", (o) => /已付款|今日入住/.test(o.st), (o) => o.st === "已完成" || o.st === "已取消"];
  return (
    <div data-rv="up">
      <div className="mh2"><h2>訂單管理</h2><div className="promo" style={{ margin: 0 }}><input className="inp" placeholder="搜尋訂單編號、旅客" style={{ width: 200 }} value={q} maxLength={20} onChange={(e) => setQ(e.target.value)} aria-label="搜尋訂單" /></div></div>
      {!list ? <Loading /> : <Tabs tabs={tabs} init={state?.tab || 0}>{(t) => {
        const L = list.filter(fil[t]).filter((o) => !q.trim() || (o.no + o.guest).toLowerCase().includes(q.trim().toLowerCase()));
        return L.length ? <div className="panel" style={{ padding: "10px 20px" }}><OrderTable list={L} /></div> : <div className="empty" style={{ padding: "40px 0" }}><p>沒有符合的訂單</p></div>;
      }}</Tabs>}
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
      <div className="mh2"><h2><Back to="/campboss/orders" />訂單 {o.no}</h2><StB s={o.st} /></div>
      <div className="panel"><h3>訂位資料</h3><dl className="kv"><dt>旅客</dt><dd>{o.guest}・{o.phone}{o.contactEmail ? `・${o.contactEmail}` : ""}{o.isMember ? "（會員）" : ""}</dd><dt>營地</dt><dd>{o.campName}</dd><dt>入住期間</dt><dd>{slash(o.inD)} – {slash(o.outD)}</dd><dt>帳型</dt><dd>{o.tents}</dd>
        {o.acts?.length > 0 && <><dt>加購</dt><dd>{o.acts.map((a) => `${a.name} × ${a.qty}`).join("、")}</dd></>}<dt>人數</dt><dd>{o.people} 人</dd><dt>金額</dt><dd>{fmt(o.total)}（{o.pay}・已付款）</dd></dl>
        <p className="sub" style={{ fontSize: 12, marginTop: 10 }}>為保護旅客隱私，姓名與電話會部分遮蔽。</p></div>
      <div className="panel"><h3>回收審核<StB s={o.recycle} /></h3>
        {canCheckin ? <>
          <p className="sub" style={{ fontSize: 13, marginBottom: 12 }}>辦理入住時，先登記旅客預計交回的回收物（退房時再審核）：</p>
          <div className="f2">{RITEMS.map((k) => <label className="fld" key={k}><span>{k}{k === "紙類" ? "（袋）" : "（個）"}</span><Qty min={0} max={50} value={items[k]} onChange={(v) => setItems((x) => ({ ...x, [k]: v }))} /></label>)}</div>
        </> : o.items.length ? <>
          <p className="sub" style={{ fontSize: 13, marginBottom: 12 }}>旅客登記的回收物：</p>
          <div className="recyc">{o.items.map((x) => { const m = x.match(/^(.+?)(?: × (\d+)| (\d+ 袋))$/); return <div className="ri" key={x}><b>{m ? m[2] || m[3] : "1"}</b>{m ? m[1] : x}</div>; })}</div>
          {o.note && <p className="sub" style={{ fontSize: 13, marginTop: 12 }}>退回原因：{o.note}</p>}
          {wait && <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, marginTop: 22, alignItems: "end" }}>
            <label className="fld" style={{ margin: 0 }}><span>核發點數（5～30 點）</span><Qty min={5} max={30} value={pts} onChange={setPts} unit=" 點" /></label>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}><button type="button" className="btn btn-o btn-sm" onClick={reject}>退回</button><button type="button" className="btn btn-p btn-sm" onClick={approve}><span>審核通過</span></button></div>
          </div>}
        </> : <p className="sub">{o.st === "已取消" ? "訂單已取消。" : "旅客尚未入住，入住日當天可以辦理入住並登記回收物。"}</p>}
      </div>
      {(canCheckin || o.st === "已付款") && <div style={{ display: "flex", gap: 12, justifyContent: "flex-end", marginTop: 20 }}>
        <button type="button" className="btn btn-l btn-sm" onClick={() => ui.toast(`旅客電話：${o.phone}（示範，已遮蔽）`)}>聯絡旅客</button>
        <button type="button" className="btn btn-p btn-sm" disabled={!canCheckin} title={canCheckin ? undefined : "入住日當天才能辦理"} onClick={checkin}><span>辦理入住</span></button>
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
