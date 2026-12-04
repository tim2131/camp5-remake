# 與原始專題的差異紀錄

原始專題：資策會 MFEE22 第五組《森活營家》（2022），原始碼在 `tim2131/Camp-5`。
這個 repo 是作品集重製版：**沿用原本的 React＋Node.js（Express）＋MySQL 架構、元件與路由命名、資料表命名**，只修正真的不順或有安全疑慮的地方。以下列出所有改動與原因。

## 1. 專案結構

| 原本 | 現在 | 原因 |
| --- | --- | --- |
| 3 個前端：`Camp-fe`（CRA）、`member-center`、`Camp-fe-center`（antd） | 1 個前端：`apps/web`（React 18＋Vite） | 三個前端的樣式、登入狀態各自獨立，換頁會跳到不同網站；合併後全站一致，部署也只要一個服務 |
| 3 個後端：`Camp-be`、`member-center-be`、`Camp-be-center` | 1 個後端：`apps/api`（Express 5） | 同一個資料庫卻有三套連線設定、三份重複的登入程式；合併後共用 middleware |
| CRA（react-scripts） | Vite | CRA 已停止維護，建置速度慢 |
| `session-file-store` 存在主機檔案 | `express-mysql-session` 存在資料庫 | 免費主機重新啟動會清掉檔案，登入狀態會不見 |

前端元件沿用原本的名字：`Navbar`、`Footer`、`CampList`、`CampDetail`、`Booking`、`BookingInfo`、`BookingPay`、`BookingSuccess`、`ProductsList`、`ProductDetail`、`ShoppingCart`、`PaymentForGoods`、`OrderSuccess`、`Login`、`CampLogin`、`Signupuser`（`Signup`）、`Signupcamp`（`Signup owner`）、`Forgotpw`、`InputCode`，以及 `AuthContext`（`member`／`campmember`）。
網址也沿用原本 `App.js`：`/camplist`、`/camp/:campId`、`/booking/:campId`、`/orders/booking_info`、`/orders/prepay`、`/orders/success`、`/products`、`/products/:productId`、`/p_orders/cart`、`/p_orders/payment`、`/p_orders/success`、`/login`、`/camplogin`、`/signupuser`、`/signupcamp`、`/Forgotpw`、`/code`。
唯一合併的是運送頁：原本 `/p_orders/shipment/credit_card` 與 `/p_orders/shipment/convenience_store` 兩頁內容幾乎一樣，合併成 `/p_orders/shipment`，用選項切換超商／宅配。

## 2. 資料庫

保留原本的資料表與欄位名稱（`camp.Cid`、`camp_county.Yid`、`camp_cate1`、`tent_cate1`、`order_status`、`camp_owner`、`camp_pic.img1～img8`、`camp_facility`、`tent.price`、`add_act_intro`、`user.user_name`、`camp_order`、`camp_orderdet`、`add_act_orderdet`、`camp_rate`、`product.Pid`、`product_order`、`product_orderdet`、`product_rate`…）。

**新增**

- `point_log`：點數紀錄（原本只有 `user.point` 一個數字，看不到點數從哪裡來）
- `coupon.min_spend`、`coupon.scope`：低消與適用範圍（訂營／商城／全站）
- `cart`：購物車改存在會員底下（原本存在瀏覽器 localStorage，換裝置就不見，訪客也能加入購物車）
- `camp_order.order_no`、`recycle_status`、`recycle_items`、`recycle_points`、`recycle_note`、聯絡人欄位：回收審核流程需要
- `order_status` 加上「入住中」「已完成」兩種狀態
- `user.failed_login`、`locked_until`、`code_expires`：帳號鎖定與重設密碼期限
- `upload`：營主上傳的照片（存在資料庫，免費主機沒有永久硬碟）
- `contact_message`：聯絡我們表單
- `sandbox` 與各表的 `sandbox_id`：訪客沙盒（見第 4 點）

**移除**（原本建了但沒有程式使用，或被上面的設計取代）

`camp_dist`、`add_act_order`（併入 `camp_order`）、`pay`、`product_spec`（改成 `product.product_spec` JSON）、`product_discount`（改用 `coupon`）、`user_pic`、`campowner_pic`

**示範資料去識別化**：原本資料庫裡是真實營地名稱與真實品牌商品，重製版改用虛構的營地、營主與商品資料。

## 3. 安全性修正

| 問題 | 原本 | 現在 |
| --- | --- | --- |
| SQL injection | `Camp-be-center/routers/CampRouter.js` 用字串組 SQL（例如 `` `INSERT INTO tent ... VALUES ('${req.body.name}', ...)` ``） | 全部改成參數化查詢，關閉 `multipleStatements` |
| 越權存取 | 營主 API 用 `req.body.id` 決定要改哪個營主、哪個營地 | 一律從 session 取得登入者，SQL 條件加上「擁有者＝登入者」；營主看不到別人的營地與訂單 |
| Session | 預設 secret `"mfee22"`、cookie 沒有 `httpOnly`／`secure` 設定 | secret 由環境變數產生；cookie `httpOnly`、`sameSite=lax`、正式環境 `secure`；登入後換新的 session id（防 session fixation） |
| CSRF | 沒有 | 雙重送出 token（cookie＋`x-csrf-token` 標頭）＋檢查 Origin |
| 暴力破解 | 沒有 | 登入限流；同一帳號錯 5 次鎖 15 分鐘；帳號不存在也做一次密碼比對，回應時間不會洩漏帳號是否存在 |
| 忘記密碼 | 驗證碼明文存在資料庫、沒有期限 | 隨機 token 只存 SHA-256 雜湊，30 分鐘失效、用過即刪 |
| 上傳檔案 | — | 只收 JPG／PNG／WebP、2MB 以內，並檢查檔案開頭的格式標記，避免把其他檔案偽裝成圖片 |
| 個資 | 營主看得到旅客完整姓名、電話 | 營主端姓名、電話、email 部分遮蔽 |
| HTTP 標頭 | 沒有 | helmet（CSP、HSTS、frame-ancestors none…） |
| 輸入驗證 | 前端擋一下而已 | 後端用 express-validator 驗證每個欄位；前端 React 預設跳脫輸出，沒有使用 `dangerouslySetInnerHTML` 輸出使用者內容 |
| 金額 | 前端算好送到後端 | 金額、庫存、優惠券、點數一律由後端重算；訂位用 `SELECT ... FOR UPDATE` 鎖住帳型避免超訂；下單鎖住會員避免重複扣點 |
| 信用卡 | 卡號欄位送到後端 | 示範網站卡號不會離開瀏覽器（正式上線應改用金流商付款頁） |

## 4. 為了放在網路上給人試用而加的功能

- **訪客沙盒**：每位訪客第一次開網站時，會拿到一份自己的示範資料（示範會員、示範營主、訂單、點數…），彼此看不到也改不到；24 小時後自動清除。面試官怎麼操作都不會影響別人。
- **示範帳號自動帶入**：登入頁切換「一般會員／營主」會自動帶入對應的示範帳號，按登入即可。
- **Google 登入**：設定 `GOOGLE_CLIENT_ID` 就使用真的 Google 登入（後端驗證 ID token）；沒設定時顯示示範的帳戶選擇畫面。Facebook 為示範流程。
- **忘記密碼**：示範網站不寄信，直接帶到重設頁。
- **免費主機冷啟動**：前端偵測到伺服器喚醒中會顯示提示並自動重試。

## 5. 補齊的流程

原本專題時間不夠、只做了畫面或做到一半的流程，重製版都接上資料庫：

- 營主：營地上架（審核中）、編輯、上下架、上傳照片、帳型管理、房況日曆、辦理入住、回收審核核發點數
- 會員：訂位紀錄與取消、購買紀錄、我的最愛、點數紀錄、優惠券領取、撰寫評價（+2 點）、會員資料與密碼
- 商城：點數兌換、優惠券、滿額免運
- 活動總覽與活動介紹頁、搜尋、聯絡我們

## 6. 設計

沿用原本的定版設計（色票 `Variables.scss`、字距、三角形標題、山形色塊），只調整：

- 全尺寸 RWD（360px～1920px 不會出現水平捲軸、選單不換行，字級與圖示等比縮放）
- 白色文字疊在照片上時加上漸層遮罩，確保看得清楚
- 捲動進場動畫、標題逐字出現、視差、卡片傾斜、按鈕水波紋
