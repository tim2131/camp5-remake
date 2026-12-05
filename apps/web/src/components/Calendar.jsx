// 訂房日曆（兩個月）：選入住、退房；灰色＝已過或全部訂滿，紅字＝假日價（週五、週六晚上）
import { useEffect, useState } from "react";
import api from "../utils/api";
import { addDays, isHoliday, nightsBetween, slash, today } from "../utils/format";
import { Icon } from "./Icons";

const ym = (d) => d.slice(0, 7);
const nextMonth = (m) => { const [y, mo] = m.split("-").map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`; };
const prevMonth = (m) => { const [y, mo] = m.split("-").map(Number); return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`; };
const EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function Calendar({ campId, start, end, onPick, readOnly }) {
  const t0 = today();
  const [base, setBase] = useState(ym(start || t0) < ym(t0) ? ym(t0) : ym(start || t0));
  const [days, setDays] = useState({});
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    if (!campId) return;
    let alive = true;
    Promise.all([base, nextMonth(base)].map((m) => api.get(`/camp/${campId}/availability`, { params: { month: m } })))
      .then((rs) => { if (alive) setDays(Object.assign({}, ...rs.map((r) => r.data.days))); })
      .catch(() => {});
    return () => { alive = false; };
  }, [campId, base]);

  // 點日期＝入住日，預設住 2 晚（第二晚訂滿就住 1 晚）；接著再點後面的日期（14 晚內）可改退房日
  const pick = (d) => {
    if (readOnly) return;
    if (picking && d > start && nightsBetween(start, d) <= 14) { onPick(start, d); setPicking(false); return; }
    const n1 = addDays(d, 1);
    onPick(d, days[n1] && days[n1].full ? n1 : addDays(d, 2)); setPicking(true);
  };

  // 快速改住幾晚（1～3 晚）：中間任何一晚訂滿就不能選
  const canStay = (n) => start && Array.from({ length: n }, (_, i) => addDays(start, i)).every((d) => !(days[d] && days[d].full));
  const stay = (n) => { if (readOnly || !canStay(n)) return; onPick(start, addDays(start, n)); setPicking(false); };
  const nNow = start && end ? nightsBetween(start, end) : 0;

  const month = (m, off) => {
    const [y, mo] = m.split("-").map(Number);
    const first = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay(), n = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const rows = [];
    let d = 1 - first;
    for (let r = 0; r < 6 && d <= n; r++) {
      const cells = [];
      for (let c = 0; c < 7; c++, d++) {
        if (d < 1 || d > n) { cells.push(<td key={c}></td>); continue; }
        const ds = `${m}-${String(d).padStart(2, "0")}`, info = days[ds];
        const x = ds < t0 || (info && info.full);
        const ed = ds === start || ds === end, inR = start && end && ds > start && ds < end;
        const cls = [x && "x", ed ? "ed" : inR && "in", isHoliday(ds) && !ed && !x && "hol"].filter(Boolean).join(" ");
        cells.push(<td key={c}><button type="button" className={cls} disabled={x || readOnly} onClick={() => pick(ds)} aria-label={`${ds}${x ? " 無法預訂" : ""}`} aria-pressed={ed}>{d}</button></td>);
      }
      rows.push(<tr key={r}>{cells}</tr>);
    }
    return (
      <div key={m}>
        <div className="mh">
          <span className={"mnav" + (off === 0 ? " on" : "")}>{off === 0 && <button type="button" onClick={() => setBase(prevMonth(base))} disabled={base <= ym(t0)} aria-label="上個月"><Icon n="left" /></button>}</span>
          <span>{EN[mo - 1]} {y}</span>
          <span className={"mnav" + (off === 1 ? " on" : "")}>{off === 1 && <button type="button" onClick={() => setBase(nextMonth(base))} aria-label="下個月"><Icon n="right" /></button>}</span>
        </div>
        <table><thead><tr>{["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map((x) => <th key={x}>{x}</th>)}</tr></thead><tbody>{rows}</tbody></table>
      </div>
    );
  };
  return (
    <div className="cal" id="cal">
      <div className="hd">
        <div>起住日<div className="dt"><Icon n="cal" w={12} style={{}} />{" "}{start ? slash(start) : "請選擇"}</div></div>
        <div>離開日<div className="dt">{end ? slash(end) : "請選擇"}</div></div>
        <span style={{ color: "var(--or)" }}>共 {start && end ? nightsBetween(start, end) : 0} 晚</span>
      </div>
      {!readOnly && start && (
        <div className="nsw" role="group" aria-label="住幾晚"><span>住幾晚</span>
          {[1, 2, 3].map((n) => <button type="button" key={n} className={nNow === n ? "on" : ""} aria-pressed={nNow === n} disabled={!canStay(n)} onClick={() => stay(n)}>{n} 晚</button>)}
        </div>
      )}
      <div className="ms">{month(base, 0)}{month(nextMonth(base), 1)}</div>
      <div className="ft"><span><span style={{ color: "var(--or)" }}>紅字</span>為假日價・灰色為已滿{!readOnly && "・點日期選入住日（預設 2 晚），再點後面的日期或「住幾晚」可改退房日"}</span></div>
    </div>
  );
}
