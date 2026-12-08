// 路由（沿用原本 Camp-fe/src/App.js 的網址：/camplist、/camp/:campId、/products、/p_orders/cart、/booking/:campId…）
import { lazy, Suspense, useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { UiProvider, useUi } from "./context/UiContext";
import { BookingProvider } from "./context/BookingContext";
import { useMotion } from "./hooks/useMotion";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import Assistant from "./components/Assistant";
import Home from "./pages/Home";
import CampList from "./pages/CampList";
import CampDetail from "./pages/CampDetail";
import ProductsList, { ProductDetail } from "./pages/Products";
import Acts, { ActDetail } from "./pages/Acts";
import { Login, Signup, SignupOk, Forgotpw, InputCode } from "./pages/Auth";
import { About, Terms, Contact, Search } from "./pages/Misc";
import NotFound from "./pages/NotFound";

// 只有登入後、下單時才用到的頁面：用到才下載（首頁、營地、商品等瀏覽頁的程式比較小，打開更快）
const lz = (load, name = "default") => lazy(() => load().then((m) => ({ default: m[name] })));
const member = () => import("./pages/member/Member");
const owner = () => import("./pages/campboss/CampBoss");
const booking = () => import("./pages/Booking");
const cart = () => import("./pages/Cart");
const [MemberLayout, MemberHome, Bookings, BookingDetail, Orders, OrderDetail, Fav, Points, Coupons, Reviews, Profile] =
  ["MemberLayout", "MemberHome", "Bookings", "BookingDetail", "Orders", "OrderDetail", "Fav", "Points", "Coupons", "Reviews", "Profile"].map((n) => lz(member, n));
const [OwnerLayout, OwnerHome, OwnerCamps, CampEdit, CampOk, OwnerCalendar, OwnerOrders, OwnerOrder, OwnerProfile] =
  ["OwnerLayout", "OwnerHome", "OwnerCamps", "CampEdit", "CampOk", "OwnerCalendar", "OwnerOrders", "OwnerOrder", "OwnerProfile"].map((n) => lz(owner, n));
const [Booking, BookingInfo, BookingPay, BookingSuccess] = ["default", "BookingInfo", "BookingPay", "BookingSuccess"].map((n) => lz(booking, n));
const [ShoppingCart, PaymentForGoods, Shipment, OrderSuccess] = ["default", "PaymentForGoods", "Shipment", "OrderSuccess"].map((n) => lz(cart, n));
const PayResult = lz(() => import("./pages/PayResult"));
const AdminApp = lz(() => import("./pages/admin/AdminApp"));
const Wait = () => <div className="loading" style={{ minHeight: "60vh" }}><span className="spin"></span></div>;

const TITLES = [
  [/^\/$/, "首頁"], [/^\/camplist/, "營地一覽"], [/^\/booking|^\/orders\/(booking_info|prepay)/, "訂房"], [/^\/orders\/success/, "訂房完成"],
  [/^\/products$/, "商品一覽"], [/^\/p_orders\/cart/, "購物車"], [/^\/p_orders\/(payment|shipment)/, "結帳"], [/^\/p_orders\/success/, "訂購完成"],
  [/^\/acts$/, "活動總覽"], [/^\/login/, "會員登入"], [/^\/camplogin/, "營主登入"], [/^\/adminlogin/, "管理者登入"], [/^\/signup/, "註冊"], [/^\/forgotpw|^\/code/i, "忘記密碼"],
  [/^\/member/, "會員中心"], [/^\/campboss/, "營主中心"], [/^\/about/, "關於森活營家"], [/^\/terms/, "服務條款"], [/^\/contact/, "聯絡我們"], [/^\/search/, "搜尋結果"],
];

/** 頁面類型（取代 CSS :has()，讓所有瀏覽器都套得到頁尾銜接樣式） */
const pageMod = (p) => /^\/products\/\d+/.test(p) ? " pg-sim" : /^\/(login|camplogin|adminlogin|signupuser|signupcamp|forgotpw|code)$/i.test(p) ? " pg-auth" : /^\/(camplist|products)$/.test(p) ? " pg-mtn" : "";

function Layout() {
  useMotion();
  const { pathname } = useLocation();
  const ui = useUi();
  const { info, ready, bootErr } = useAuth();
  // 換頁時關掉浮層、更新標題（營地、商品頁會再換成名稱）
  useEffect(() => {
    ui.close();
    const t = TITLES.find(([re]) => re.test(pathname));
    if (t) document.title = t[1] + "｜森活營家";
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="inner">
      <a className="visually-hidden-focusable skip" href="#main">跳到主要內容</a>
      <Navbar />
      <main className={"page" + pageMod(pathname)} id="main" key={pathname.split("/").slice(0, 2).join("/")}>
        {!ready && !info.demo ? <div className="loading" style={{ minHeight: "70vh" }}>{bootErr
          ? <><span>{bootErr}</span><button type="button" className="btn btn-o btn-sm" onClick={() => window.location.reload()}>重新整理</button></>
          : <><span className="spin"></span><span>伺服器喚醒中，第一次開啟約需 30 秒，請稍候…</span></>}</div> : (
          <Suspense fallback={<Wait />}><Routes>
            <Route path="/" element={<Home />} />
            <Route path="/camplist" element={<CampList />} />
            <Route path="/camp/:campId" element={<CampDetail />} />
            <Route path="/booking/:campId" element={<Booking />} />
            <Route path="/orders/booking_info" element={<BookingInfo />} />
            <Route path="/orders/prepay" element={<BookingPay />} />
            <Route path="/orders/success" element={<BookingSuccess />} />
            <Route path="/pay/result" element={<PayResult />} />
            <Route path="/products" element={<ProductsList />} />
            <Route path="/products/:productId" element={<ProductDetail />} />
            <Route path="/p_orders/cart" element={<ShoppingCart />} />
            <Route path="/p_orders/payment" element={<PaymentForGoods />} />
            <Route path="/p_orders/shipment" element={<Shipment />} />
            <Route path="/p_orders/success" element={<OrderSuccess />} />
            <Route path="/acts" element={<Acts />} />
            <Route path="/acts/:id" element={<ActDetail />} />
            <Route path="/login" element={<Login />} />
            <Route path="/camplogin" element={<Login owner />} />
            <Route path="/adminlogin" element={<Login role="admin" />} />
            <Route path="/signupuser" element={<Signup />} />
            <Route path="/signupcamp" element={<Signup owner />} />
            <Route path="/signup/ok" element={<SignupOk />} />
            <Route path="/Forgotpw" element={<Forgotpw />} />
            <Route path="/code" element={<InputCode />} />
            <Route path="/member" element={<MemberLayout />}>
              <Route index element={<MemberHome />} />
              <Route path="bookings" element={<Bookings />} />
              <Route path="bookings/:no" element={<BookingDetail />} />
              <Route path="orders" element={<Orders />} />
              <Route path="orders/:no" element={<OrderDetail />} />
              <Route path="fav" element={<Fav />} />
              <Route path="points" element={<Points />} />
              <Route path="coupons" element={<Coupons />} />
              <Route path="reviews" element={<Reviews />} />
              <Route path="profile" element={<Profile />} />
            </Route>
            <Route path="/campboss" element={<OwnerLayout />}>
              <Route index element={<OwnerHome />} />
              <Route path="camps" element={<OwnerCamps />} />
              <Route path="camps/new" element={<CampEdit />} />
              <Route path="camps/ok" element={<CampOk />} />
              <Route path="camps/:id/edit" element={<CampEdit />} />
              <Route path="calendar" element={<OwnerCalendar />} />
              <Route path="orders" element={<OwnerOrders />} />
              <Route path="orders/:no" element={<OwnerOrder />} />
              <Route path="profile" element={<OwnerProfile />} />
            </Route>
            <Route path="/about" element={<About />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/contact/ad" element={<Contact ad />} />
            <Route path="/search" element={<Search />} />
            <Route path="*" element={<NotFound />} />
          </Routes></Suspense>
        )}
      </main>
      <Footer />
      {(ready || info.demo) && <Assistant />}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <UiProvider>
        <BookingProvider>
          <Routes>
            <Route path="/admin/*" element={<Suspense fallback={<Wait />}><AdminApp /></Suspense>} />
            <Route path="*" element={<Layout />} />
          </Routes>
        </BookingProvider>
      </UiProvider>
    </AuthProvider>
  );
}
