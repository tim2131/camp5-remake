// 訂房流程（營地頁 → 訂房資訊 → 您的資料 → 付款）共用的暫存資料；重新整理也不會消失（存在這個分頁的 sessionStorage）
import { createContext, useContext, useEffect, useState } from "react";

const KEY = "camp5-booking";
const empty = { campId: null, start: "", end: "", tents: {}, acts: {}, coupon: "", contact: null, pay: "信用卡", last: null };
const BookingContext = createContext(null);

function load() {
  try { return { ...empty, ...JSON.parse(sessionStorage.getItem(KEY) || "{}") }; } catch { return empty; }
}

export function BookingProvider({ children }) {
  const [book, setBook] = useState(load);
  useEffect(() => { try { sessionStorage.setItem(KEY, JSON.stringify(book)); } catch { /* 無痕模式等情況存不了就算了 */ } }, [book]);
  const update = (patch) => setBook((b) => ({ ...b, ...(typeof patch === "function" ? patch(b) : patch) }));
  /** 換營地時清空帳型與活動 */
  const startCamp = (campId) => setBook((b) => (b.campId === campId ? b : { ...empty, campId, start: b.start, end: b.end, contact: b.contact }));
  return <BookingContext.Provider value={{ book, update, startCamp, reset: () => setBook(empty) }}>{children}</BookingContext.Provider>;
}

export const useBooking = () => useContext(BookingContext);
