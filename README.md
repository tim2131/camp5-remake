# 森活營家 Camp-5 Remake

[![docker](https://github.com/tim2131/camp5-remake/actions/workflows/docker.yml/badge.svg)](https://github.com/tim2131/camp5-remake/actions/workflows/docker.yml)
![React 18](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white) ![Bootstrap 5.3](https://img.shields.io/badge/Bootstrap-5.3-7952B3?logo=bootstrap&logoColor=white)
![Node.js 22](https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white)
![TiDB](https://img.shields.io/badge/DB-TiDB%20Cloud-E30C34)
![ECPay](https://img.shields.io/badge/金流-綠界測試環境-2E8B57)

**環保露營平台：預訂環保營地 → 退房交回收物、營主審核給點 → 用點數兌換露營用品。**

🔗 線上網站：**https://camp5-remake.vercel.app** （不用註冊，登入頁已填好示範帳號）

資策會 MFEE22 第五組畢業專題《森活營家》（2022）的作品集重製版。保留原本的 React＋Node.js（Express）＋MySQL 架構與定版設計，把只做到一半的流程補齊，加上管理後台、金流、測試與部署，改成可以公開上線、多人同時試用的動態網站。

---

## 一分鐘看懂

| | |
| --- | --- |
| **網站在做什麼** | 讓露營的人選擇有環保做法的營地；退房時把回收物交給營主，審核後拿到「森活點數」，再到商城兌換環保露營用品。 |
| **三種使用者** | 會員（訂營位、購物、集點）、營主（管理營地、辦理入住、審核回收）、管理者（審核營地、管理商品訂單與會員、看營運數字） |
| **完整流程都能操作** | 註冊登入 → 訂位（日曆選日期、加購活動、優惠券）→ 綠界測試付款 → 營主辦理入住 → 審核回收核發點數 → 會員用點數兌換商品 → 管理者出貨 |
| **可以放心亂按** | 每位訪客拿到一份獨立的示範資料，互不影響，24 小時後自動清除 |
| **品質** | API 整合測試、瀏覽器端對端測試、10 種螢幕寬度的版面檢查、每次推上 GitHub 自動跑 Docker 測試 |
| **設計** | 每個畫面都有對應的 Figma 設計稿與可操作原型（電腦版 162 張、手機版 166 張），內容跟網站一致 |

## 畫面

| 首頁（第一次進站說明） | 營地介紹與訂位 |
| --- | --- |
| ![首頁](docs/img/home.jpg) | ![營地介紹](docs/img/camp.jpg) |
| **會員中心：我的點數** | **營主中心** |
| ![我的點數](docs/img/points.jpg) | ![營主中心](docs/img/owner.jpg) |
| **管理後台：營運總覽** | **手機版** |
| ![管理後台](docs/img/admin.jpg) | <img src="docs/img/m-home.jpg" width="49%" alt="手機版首頁"> <img src="docs/img/m-camps.jpg" width="49%" alt="手機版營地一覽"> |

## 線上試用

網址：https://camp5-remake.vercel.app

| 身分 | 帳號 | 密碼 | 可以試試看 |
| --- | --- | --- | --- |
| 會員 | member@example.com | Demo1234! | 訂營位、加購活動、用優惠券、綠界測試付款、取消訂位、購物車用點數兌換、寫評價 |
| 營主 | owner@example.com | Demo1234! | 辦理入住與退房、審核回收核發點數（會員點數即時增加）、上架營地與帳型、房況日曆 |
| 管理者 | admin@example.com | Demo1234! | 審核營地、商品上下架、出貨、補發點數、優惠代碼、隱藏評價、操作紀錄 |

- 登入頁上方可以切換身分，帳號密碼會自動填好，直接按「登入」即可。
- 同一個瀏覽器可以同時登入會員、營主、管理者，方便測試「營主核發點數 → 會員點數增加」這類跨角色流程。
- **付款是綠界科技的測試環境，不會扣款。** 在綠界頁選「信用卡」，卡號 `4311 9522 2222 2222`、有效期限填任一未來月份（例如 12 / 30）、安全碼 `222`。
- 網站放在 Render 免費方案。台灣時間每天 09:00～18:00 會自動保持喚醒；其他時間第一次開啟需要等 30～60 秒，畫面會顯示「伺服器喚醒中」。

## 功能

**訪客與會員**
- 營地列表：依地區、帳篷類型、環境特色、主題旅遊篩選，依價格、評價、熱門排序，數字分頁
- 營地介紹：照片燈箱、帳型、日曆選入住與退房（顯示假日價與已滿日期）、加購活動、評價
- 訂位：三步驟（訂房資訊 → 聯絡資料 → 付款），優惠券折抵，**同時段帳數不足會擋下（防止超訂）**
- 付款：綠界信用卡測試付款；沒付款的訂單顯示「待付款」，可以繼續付款或取消
- 商城：商品篩選、加入購物車、**用點數兌換指定商品**、超商取貨或宅配
- 會員中心：訂位紀錄與入住進度、購買紀錄與出貨進度、我的點數（點數怎麼賺、怎麼用、每一筆紀錄）、優惠券、我的最愛、我的評價、會員資料
- 帳號：註冊（送 15 點與新會員優惠券）、忘記密碼、Google 登入（設定後可用真的 Google 帳號）
- **營家小幫手「小蛙」**（每一頁右下角的綠色 Q 版樹蛙）：網站導覽和 AI 問答合在同一個面板。第一次進站自動打開，先說明網站在做什麼、提供三個下一步；也可以直接問「這週末南投還有空位嗎」「推薦可以帶狗的營地」「點數可以換什麼」。後端用 Google Gemini（免費額度）的工具呼叫，**實際查資料庫**回答營地、即時空位、商品與點數，回答附上營地／商品連結；沒有設定金鑰或額度用完時，改用規則式回答（一樣查資料庫）。每個示範環境每天 30 題，並有 IP 限流與 CSRF 保護

**營主**
- 營運總覽：本月營收、今日入住／在營、待審核回收、已核發點數、即將入住的訂位
- 營地上架與編輯（送管理者審核）、帳型設定、加購活動
- 房況日曆、訂單管理：辦理入住 → 退房；審核回收物後核發 5～30 點，或填寫原因退回
- 加購活動標示「參加贈 N 點」時，退房完成會自動發點給會員

**管理者**
- 營運總覽：本月營收、待審核營地、待出貨、近 6 個月營收圖、待辦事項、最近操作
- 營地：審核（退回要填原因）、停權、主打標籤
- 商品與訂單：新增與編輯商品、上下架、庫存、出貨
- 會員與營主：會員資料、補發或扣除點數（寫進點數紀錄）
- 優惠代碼、評價管理（隱藏）、客服訊息、**操作紀錄**（誰在什麼時候做了什麼，可依角色、分類、日期篩選）

## 技術亮點與解決的問題

**1. 每位訪客一份獨立的示範資料**
公開的作品集網站，如果所有人共用同一份資料，很快就會被改亂。第一次進站時伺服器會替訪客建立一個「示範環境」，複製一份營地、訂單、會員、點數等資料，之後的查詢都只看這一份。24 小時沒有使用就自動刪除，同時存在的數量有上限（預設 300），建立頻率也有限制，避免被濫用。

**2. 綠界金流（測試環境）**
- 送出前依綠界規格產生 SHA256 檢查碼；收到綠界通知時重新計算並用常數時間比對，檢查碼不對、金額不符都不算付款。
- 訂單先成立為「待付款」，**以綠界伺服器的付款通知為準**才改成「已付款」；同一筆通知重複送來只處理一次。
- 綠界後台的「模擬付款」依文件不視為付款。付款後導回本站時，如果通知還沒到，伺服器會主動向綠界查詢訂單狀態（限制查詢頻率）。
- 付款頁、確認視窗、結果頁都標示「測試環境、不會扣款」與測試卡號。

**3. 正式資料庫 TiDB 的相容性**
正式站用 TiDB Cloud（相容 MySQL）。上線後發現有些 SQL 在 MySQL／MariaDB 可以跑，在 TiDB 不行，例如 JOIN 的 ON 條件裡放子查詢，以及 `ONLY_FULL_GROUP_BY` 的限制。修正查詢後，Docker 開發環境也改成直接用 TiDB，並在 GitHub Actions 上用 TiDB 跑 API 測試，讓這類問題在本機和推上去之前就被發現。

**4. 資料正確性**
- 訂位、下單、扣點、核發點數都包在資料庫交易裡，並鎖定相關資料列，避免同時操作造成超訂或點數算錯。
- 會員點數永遠等於點數紀錄的加總；首頁統計數字（回收件數、會員數、已核發點數）都是即時從資料庫算出來的。

**5. 安全性**
- 寫入請求都要 CSRF token；session 存在資料庫；密碼用 bcrypt。
- 連續輸錯密碼 5 次鎖定 15 分鐘；帳號不存在時也做一次密碼比對，避免從回應時間猜出帳號。
- API、登入、建立示範環境、上傳都有頻率限制；helmet 設定 CSP（只允許綠界付款頁作為表單送出目標）與 HSTS。
- 輸入用 express-validator 驗證，SQL 一律參數化（測試涵蓋 SQL 注入字串）。

**6. 測試與自動化**
- API 整合測試 13 組、瀏覽器端對端測試 3 套（前台流程、管理後台跨角色流程、綠界付款）、版面檢查 2 套（前台與後台各頁在 320～1920px 共 10 種寬度檢查水平捲軸、按鈕換行、元素重疊）。
- GitHub Actions：每次推上去自動用 Docker 建置並啟動正式版、在開發模式跑 API 測試；另一個排程在白天保持網站喚醒。

**7. 設計稿與網站一致**
網站每個畫面、每個彈窗都有對應的 Figma 設計稿（電腦版 1440px、手機版 390px），並設定好原型連結，可以在 Figma 裡從首頁一路點到付款完成；修改網站時同步更新設計稿。

## 技術

| | |
| --- | --- |
| 前端 | React 18、React Router 6、axios、Vite；Bootstrap 5.3.9（原專案用 Bootstrap 4.6，升級到最新穩定版；用 Sass 換成原始設計稿的色票、字體與斷點，只打包用到的樣式）＋網站自己的 CSS（RWD）；會員、營主、後台、訂位與購物頁面用到才載入 |
| 後端 | Node.js 22、Express 5、mysql2、express-session（存在資料庫）、express-validator、helmet、express-rate-limit、bcryptjs、multer |
| 資料庫 | TiDB Cloud Starter（正式環境，相容 MySQL、TLS 連線）；本機可用 Docker 的 TiDB，或 MySQL／MariaDB |
| 金流 | 綠界科技 ECPay 全方位金流（測試環境） |
| 測試 | node:test＋supertest（API）、Playwright（端對端、版面檢查） |
| 部署與 CI | Docker 多階段建置、Docker Compose（TiDB＋開發模式熱更新）、Render Blueprint（`render.yaml`）、GitHub Actions |
| 設計 | Figma（設計稿與可操作原型） |

## 架構

```mermaid
flowchart LR
  U[瀏覽器] -->|HTTPS| E
  subgraph R[Render：Docker 容器]
    E[Express API<br>同時提供 React 建置檔]
  end
  E -->|TLS| T[(TiDB Cloud)]
  U -->|付款表單| P[綠界測試付款頁]
  P -->|付款結果通知| E
  P -->|付款後導回| U
  E -->|通知未到時查詢訂單| P
  G[GitHub Actions] -->|白天每 10 分鐘喚醒| E
```

## 專案結構

```
apps/
  api/                    Express API（正式環境同時提供建置好的前端）
    src/
      app.js              middleware、路由掛載、CSP
      routers/            login、camplist、campDetail、product、member、campboss、admin、pay
      services/           sandbox（示範環境）、booking（訂位試算）、camps、products、ecpay（檢查碼、表單、查詢）、log（操作紀錄）
      middlewares/        sandbox、auth、csrf、rateLimit、validate、error
      db/                 migrations/（001～004）、setup.js（建表＋示範資料）、content.json
    test/flow.test.js     API 整合測試
  web/                    React 前端
    src/
      pages/              Home、CampList、CampDetail、Booking、Products、Cart、Acts、Auth、PayResult、member/、campboss/、admin/
      components/         Navbar、Footer、Cards、Calendar、PayForm、TestCard、PageNav、Onboard、Overlays、ui
      context/            AuthContext、UiContext、BookingContext
e2e/                      flows、admin-flows、ecpay（端對端）；front-audit、admin-audit（版面檢查）
.github/workflows/        docker.yml（Docker 自動測試）、keep-awake.yml（白天保持喚醒）
docs/CHANGES.md           與原始專題的差異
```

## 本機開發

### 方法一：Docker（推薦，資料庫跟正式站一樣是 TiDB）

需要 [Docker Desktop](https://www.docker.com/products/docker-desktop/)。

| 用途 | 指令 | 網址 |
| --- | --- | --- |
| 開發（改程式自動更新） | `docker compose -f docker-compose.dev.yml up` | http://localhost:5173 |
| 本機跑正式版建置 | `docker compose up --build` | http://localhost:3002 |
| 在 TiDB 上跑 API 測試 | `docker compose -f docker-compose.dev.yml exec api npm test` | — |

- 開發模式：前端（Vite）存檔立即更新，後端（nodemon）存檔自動重啟；原始碼直接掛進容器，套件裝在 Docker volume，不會跟主機的套件混用。
- 第一次啟動會自動建立 `camp5`、`camp5_test` 資料庫與帳號，網站啟動時自動建表並寫入示範資料。資料存在容器裡，`docker compose down` 後重新啟動會回到初始資料。
- 連接埠被其他專案占用時可以換，可換的有 `WEB_PORT`、`API_PORT`、`APP_PORT`、`TIDB_PORT`。例如 5173 已經被另一個 Vite 專案使用：
  - macOS／Linux：`WEB_PORT=5174 docker compose -f docker-compose.dev.yml up`
  - Windows PowerShell：`$env:WEB_PORT=5174; docker compose -f docker-compose.dev.yml up`
- 本機的網址綠界連不到，所以付款通知不會送達；付款後導回本站時，伺服器會改用查詢訂單確認付款結果，一樣能完成流程。

### 方法二：Node.js＋MySQL／MariaDB

需要 Node.js 20.6 以上，以及 MySQL 8 或 MariaDB 10.6 以上（XAMPP 也可以）。

```bash
# 1. 建立資料庫與帳號（XAMPP 可以在 phpMyAdmin 執行）
#    CREATE DATABASE camp5 CHARACTER SET utf8mb4;
#    CREATE DATABASE camp5_test CHARACTER SET utf8mb4;   -- 跑測試才需要
#    CREATE USER 'camp5'@'%' IDENTIFIED BY 'camp5';
#    GRANT ALL ON camp5.* TO 'camp5'@'%';
#    GRANT ALL ON camp5_test.* TO 'camp5'@'%';

# 2. 安裝與設定
npm install
cp .env.example .env        # Windows：copy .env.example .env

# 3. 啟動（API：3002、前端：5173，第一次啟動會自動建表與寫入示範資料）
npm run dev
```

開啟 http://localhost:5173 。

## 測試

| 測試 | 指令 | 內容 |
| --- | --- | --- |
| API 整合測試 | `npm test` | CSRF、登入與鎖定、訂位與超訂、優惠券、購物車點數兌換、營主審核回收、活動點數、管理者審核與出貨、綠界付款通知驗證等 13 組 |
| 前台流程 | `node e2e/flows.cjs` | 註冊、忘記密碼、收藏、日曆、訂房、取消、商城兌換、評價、營主上架與審核、手機選單（14 步） |
| 管理後台流程 | `node e2e/admin-flows.cjs` | 管理者 × 營主 × 會員：營地審核與退回、加購活動、出貨、補發點數、優惠代碼、隱藏評價、操作紀錄篩選（14 步） |
| 綠界付款 | `node e2e/ecpay.cjs` | 付款表單與檢查碼、錯誤檢查碼與金額不符被拒、模擬付款不算、重複通知只處理一次、付款失敗可重新付款、取消未付款訂位（14 步） |
| 版面檢查 | `node e2e/front-audit.cjs`、`node e2e/admin-audit.cjs` | 各頁在 320～1920px 共 10 種寬度：水平捲軸、按鈕換行、元素重疊、console 錯誤 |

端對端測試需要先 `npm run build && npm start`，並安裝 Playwright 瀏覽器（`npx playwright install chromium`）。API 測試需要 `camp5_test` 資料庫（帳密同上），或直接用 Docker 開發模式跑。

## 部署（Render＋TiDB Cloud，皆為免費方案）

1. 在 [TiDB Cloud](https://tidbcloud.com) 建立免費的 Starter 叢集，建立資料庫 `camp5`，在 Connect 取得連線字串：
   `mysql://使用者:密碼@gateway01.ap-southeast-1.prod.aws.tidbcloud.com:4000/camp5`
2. 在 [Render](https://render.com) 選 **New → Blueprint**，選這個 repo，Render 會讀 `render.yaml`。
3. 建立時填入 `DATABASE_URL`（上一步的連線字串）；`SESSION_SECRET` 會自動產生。
4. （選填）要使用真的 Google 登入：在 Google Cloud Console 建立 OAuth 用戶端 ID（已授權的 JavaScript 來源填 Render 網址），填入 `GOOGLE_CLIENT_ID`。

第一次啟動會自動建立資料表與示範資料。

### 環境變數

| 名稱 | 說明 |
| --- | --- |
| `DATABASE_URL` | MySQL／TiDB 連線字串（必填） |
| `DB_SSL` | `true`：使用 TLS 連線（TiDB Cloud 必須） |
| `SESSION_SECRET` | session 簽章用的亂數（正式環境必填） |
| `COOKIE_SECURE` | `true`：cookie 只走 HTTPS，並把 HTTP 轉到 HTTPS |
| `TRUST_PROXY`、`CLIENT_IP_HEADER` | 在反向代理後面時取得訪客真實 IP（限流用） |
| `CORS_ORIGINS` | 本機開發時前端的網址（預設 http://localhost:5173） |
| `SANDBOX_TTL_HOURS`、`MAX_SANDBOXES` | 示範環境保留時間（預設 24 小時）與同時存在的上限（預設 300） |
| `GOOGLE_CLIENT_ID` | Google 登入（選填） |
| `GEMINI_API_KEY` | 營家小幫手的 AI 回答（選填；到 Google AI Studio 免費建立。沒填就用規則式回答） |
| `GEMINI_MODEL`、`ASSISTANT_PER_DAY` | 使用的模型（可用逗號列多個，前一個不能用時換下一個）與每個示範環境每天可以問幾題（預設 30） |
| `ECPAY_MERCHANT_ID`、`ECPAY_HASH_KEY`、`ECPAY_HASH_IV` | 綠界商店代號與金鑰（選填；不填就用綠界公開的測試商店，付款網址固定是測試環境） |

## 與原始專題的差異

原始專題有 3 個前端、3 個後端專案共用同一個資料庫。這個重製版合併成 1 個前端＋1 個 API，沿用原本的元件、路由與資料表命名，補齊資料表與完整流程，並修正安全性問題。所有差異記錄在 [docs/CHANGES.md](docs/CHANGES.md)。

## 團隊與授權

原始專題由資策會 MFEE22 第五組五位成員共同企劃、設計與開發。此重製版的示範資料（營地、商品、人名）皆為虛構；照片僅供作品集展示。
