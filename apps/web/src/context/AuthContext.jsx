// 登入狀態（沿用原本 Camp-fe 的 AuthContext：member＝一般會員、campmember＝營主）
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import api, { setCsrf, errMsg } from "../utils/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [member, setMember] = useState(null);
  const [campmember, setCampmember] = useState(null);
  const [admin, setAdmin] = useState(null);
  const [info, setInfo] = useState({ demo: null, google: null, expiresInHours: 24 });
  const [ready, setReady] = useState(false);
  const [bootErr, setBootErr] = useState("");
  const [cartCount, setCartCount] = useState(0);
  const [points, setPoints] = useState(null);

  const refresh = useCallback(async () => {
    const r = await api.get("/session");
    setCsrf(r.data.csrf);
    setMember(r.data.member);
    setCampmember(r.data.campmember);
    setAdmin(r.data.admin || null);
    setInfo({ demo: r.data.demo, google: r.data.google, expiresInHours: r.data.expiresInHours });
    return r.data;
  }, []);

  /** 購物車數量、點數（只有會員有） */
  const refreshCart = useCallback(async (data) => {
    if (data) { setCartCount(data.items.reduce((a, c) => a + c.qty, 0)); setPoints(data.myPoints); return; }
    try {
      const r = await api.get("/cart");
      setCartCount(r.data.items.reduce((a, c) => a + c.qty, 0));
      setPoints(r.data.myPoints);
    } catch { setCartCount(0); }
  }, []);

  useEffect(() => {
    let tries = 0;
    const boot = () => refresh().then(() => { setBootErr(""); setReady(true); }).catch((e) => {
      // 太頻繁（429）直接顯示原因；免費主機冷啟動時第一個請求可能逾時，再試幾次
      if (e?.response?.status === 429) { setBootErr(errMsg(e)); return; }
      if (++tries < 8) setTimeout(boot, 3000); else setBootErr("暫時連不上伺服器，請稍後重新整理");
    });
    boot();
  }, [refresh]);

  useEffect(() => { if (member) refreshCart(); else { setCartCount(0); setPoints(null); } }, [member, refreshCart]);

  const login = async (role, email, password, remember) => {
    const r = role === "campmember" ? await api.post("/camplogin", { email, password, remember })
      : role === "admin" ? await api.post("/adminlogin", { email, password, remember })
        : await api.post("/login", { user_name: email, password, remember });
    await refresh(); // session 換了新的 id，重新拿 CSRF token
    return r.data.data;
  };
  const logout = async (role) => {
    await api.post("/logout", { role });
    await refresh();
  };

  return (
    <AuthContext.Provider value={{ member, campmember, admin, info, ready, bootErr, refresh, login, logout, cartCount, points, refreshCart, setPoints }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
