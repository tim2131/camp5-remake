// 營地列表（原本 components/CampList.js＋Filterbar.js＋Pagination.js）：地區、帳篷類型、環境特色、主題篩選，排序、分頁
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../utils/api";
import { useUi, SheetBox } from "../context/UiContext";
import { CampCard } from "../components/Cards";
import { Chip, Pager, Split, Loading } from "../components/ui";
import { Icon } from "../components/Icons";

const list = (v) => (v ? v.split(",").filter(Boolean) : []);

function Filters({ f, sel, toggle }) {
  if (!f) return null;
  const grp = (t, key, items) => (
    <><h4>{t}</h4><div className="opt">{items.map((x) => <Chip key={x.id} on={sel[key].includes(String(x.id))} onClick={() => toggle(key, String(x.id))}>{x.name}</Chip>)}</div></>
  );
  return <>{grp("地區", "region", f.regions)}{grp("帳篷類型", "tent", f.tent)}{grp("環境特色", "env", f.cate)}{grp("主題旅遊", "theme", f.themes.map((t) => ({ id: t, name: t })))}</>;
}

export default function CampList() {
  const ui = useUi();
  const [sp, setSp] = useSearchParams();
  const [f, setF] = useState(null);
  const [res, setRes] = useState(null);
  const sel = { region: list(sp.get("region")), tent: list(sp.get("tent")), env: list(sp.get("env")), theme: list(sp.get("theme")) };
  const page = Number(sp.get("page")) || 1, sort = sp.get("sort") || "";

  useEffect(() => { api.get("/filters").then((r) => setF(r.data)).catch(() => {}); }, []);
  useEffect(() => {
    let alive = true;
    api.get("/camplist", { params: Object.fromEntries(sp) }).then((r) => alive && setRes(r.data)).catch(() => alive && setRes({ total: 0, pages: 1, page: 1, data: [] }));
    return () => { alive = false; };
  }, [sp]);

  const setParam = (patch) => {
    const n = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) { if (v === "" || v == null || (Array.isArray(v) && !v.length)) n.delete(k); else n.set(k, Array.isArray(v) ? v.join(",") : v); }
    setSp(n, { replace: true });
  };
  const toggle = (key, id) => setParam({ [key]: sel[key].includes(id) ? sel[key].filter((x) => x !== id) : sel[key].concat(id), page: "" });
  const goPage = (p) => { setParam({ page: p === 1 ? "" : p }); const t = document.querySelector(".mtn"); if (t) window.scrollTo({ top: t.getBoundingClientRect().top + window.scrollY - 60, behavior: "smooth" }); };

  const names = f ? [
    ...sel.region.map((id) => f.regions.find((x) => String(x.id) === id)?.name),
    ...sel.tent.map((id) => f.tent.find((x) => String(x.id) === id)?.name),
    ...sel.env.map((id) => f.cate.find((x) => String(x.id) === id)?.name), ...sel.theme,
  ].filter(Boolean) : [];

  const openSheet = () => ui.sheet(<FilterSheet f={f} sp={sp} setSp={setSp} />);

  return (
    <>
      <section className="listhero lcut"><img src="/img/camplist.jpg" alt="" data-px="1" /><div className="tt"><Split as="h1">營地一覽</Split><p data-rv="up" style={{ "--d": ".4s" }}>找一個對土地友善的地方，好好睡一晚</p></div></section>
      <section className="mtn lmtn" style={{ padding: "40px 0 20px" }}>
        <div className="bg lbg"><img className="lt" src="/img/bg-cl-top.png" alt="" /><img className="lb" src="/img/bg-cl-bot.png" alt="" /></div>
        <div className="wrap"><div className="lay">
          <aside className="side" data-rv="l"><Filters f={f} sel={sel} toggle={toggle} />
            {names.length > 0 && <button type="button" className="tlink" style={{ marginTop: 18 }} onClick={() => setSp(new URLSearchParams(sort ? { sort } : {}), { replace: true })}>清除篩選</button>}</aside>
          <div>
            <div className="toolbar">
              <span>共 <b style={{ color: "var(--dg)" }}>{res ? res.total : "…"}</b> 個營地{names.length ? "・已選：" + names.join("、") : ""}</span>
              <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <button type="button" className="btn btn-l btn-sm filters-btn" onClick={openSheet}><Icon n="filter" w={16} /> 篩選</button>
                <select className="form-select sel" value={sort} onChange={(e) => setParam({ sort: e.target.value, page: "" })} aria-label="排序">
                  <option value="">推薦排序</option><option value="price_asc">價格低到高</option><option value="price_desc">價格高到低</option><option value="stars">依評價排序</option><option value="hot">依熱門排序</option>
                </select>
              </span>
            </div>
            {!res ? <Loading /> : res.data.length === 0
              ? <div className="empty"><h3>找不到符合的營地</h3><p>換個篩選條件試試看</p></div>
              : <Pager page={res.page} pages={res.pages} onChange={goPage}><div className="grid g3">{res.data.map((c, i) => <CampCard key={c.id} c={c} i={i} />)}</div></Pager>}
          </div>
        </div></div>
      </section>
    </>
  );
}

/** 手機版篩選抽屜：先在抽屜裡勾，按「套用」才更新列表 */
function FilterSheet({ f, sp, setSp }) {
  const ui = useUi();
  const [loc, setLoc] = useState({ region: list(sp.get("region")), tent: list(sp.get("tent")), env: list(sp.get("env")), theme: list(sp.get("theme")) });
  const toggle = (k, id) => setLoc((s) => ({ ...s, [k]: s[k].includes(id) ? s[k].filter((x) => x !== id) : s[k].concat(id) }));
  const apply = () => {
    const n = new URLSearchParams(sp);
    for (const k of ["region", "tent", "env", "theme"]) { if (loc[k].length) n.set(k, loc[k].join(",")); else n.delete(k); }
    n.delete("page"); setSp(n, { replace: true }); ui.close();
  };
  return (
    <SheetBox title="篩選" foot={<><button type="button" className="btn btn-p" onClick={apply}><span>套用篩選</span></button><button type="button" className="btn btn-o" onClick={() => setLoc({ region: [], tent: [], env: [], theme: [] })}>清除</button></>}>
      <div className="side"><Filters f={f} sel={loc} toggle={toggle} /></div>
    </SheetBox>
  );
}
