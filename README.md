# 森活營家 Camp-5 Remake

環保露營平台：**預訂環保營地 → 退房交回收物、營主審核給點 → 用點數兌換環保商品**。

資策會 MFEE22 第五組畢業專題（2022）的作品集重製版。沿用原本的 React＋Node.js（Express）＋MySQL 架構與定版設計，補齊完整流程，並改成可以公開上線的動態網站。
與原始專題的所有差異（資料表、合併的後端、安全性修正）記錄在 [docs/CHANGES.md](docs/CHANGES.md)。

## 線上試用

> 網址：部署後填入（Render 免費方案，閒置 15 分鐘會休眠，第一次開啟約需 30～50 秒喚醒）

每位訪客會拿到一份**獨立的示範資料**（24 小時後自動清除），可以放心操作。登入頁已自動帶入示範帳號：

| 身分 | 帳號 | 密碼 | 可以試試看 |
| --- | --- | --- | --- |
| 一般會員 | member@example.com | Demo1234! | 訂營地、用優惠券、購物車點數兌換、取消訂位、寫評價 |
| 營主 | owner@example.com | Demo1234! | 辦理入住、審核回收核發點數（會員點數會即時增加）、上架新營地、房況日曆 |

同一個瀏覽器可以同時登入會員與營主，方便測試「營主核發點數 → 會員點數增加」的完整流程。

## 技術

| | |
| --- | --- |
| 前端 | React 18、React Router 6、axios、Vite；原生 CSS（沿用原始設計稿的色票與版型） |
| 後端 | Node.js 22、Express 5、mysql2、express-session（存在 MySQL）、express-validator、helmet、bcryptjs、multer |
| 金流 | 綠界科技 ECPay 全方位金流（**測試環境，不會實際扣款**）：SHA256 檢查碼、付款結果通知（伺服器對伺服器）、付款後導回、查詢訂單備援 |
| 資料庫 | TiDB Cloud Starter（正式環境，相容 MySQL、TLS 連線）；本機可用 Docker 的 TiDB（跟正式站一致）或 MySQL／MariaDB |
| 部署 | Docker 多階段建置、Docker Compose 開發環境（TiDB＋熱更新）、Render Blueprint（`render.yaml`） |
| 測試 | node:test＋supertest（API 整合測試）、Playwright（端對端流程） |

## 專案結構

```
apps/
  api/                 Express API（同時提供建置好的前端）
    src/
      app.js           middleware、路由掛載
      routers/         login、camplist、campDetail、product、member、campboss
      services/        沙盒、營地查詢、訂位試算
      middlewares/     沙盒、登入檢查、CSRF、限流、驗證、錯誤處理
      db/              migrations/001_schema.sql、setup.js（建表＋示範資料）
    test/flow.test.js  API 整合測試
  web/                 React 前端
    src/
      pages/           Home、CampList、CampDetail、Booking、Products、Cart、Auth、member/、campboss/
      components/      Navbar、Footer、Cards、Calendar、PayForm、Overlays、ui
      context/         AuthContext（member／campmember）、UiContext、BookingContext
e2e/flows.cjs          端對端測試
docs/CHANGES.md        與原始專題的差異
```

## 本機開發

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

### 用 Docker（資料庫用 TiDB，跟正式站相同）

正式站的資料庫是 TiDB Cloud，有些 SQL 寫法在 MySQL／MariaDB 可以、在 TiDB 不行（例如 JOIN 的 ON 條件裡放子查詢），所以 Docker 環境直接用 TiDB，本機就能測出差異。

| 用途 | 指令 | 網址 |
| --- | --- | --- |
| 開發（改程式自動更新） | `docker compose -f docker-compose.dev.yml up` | http://localhost:5173 |
| 本機跑正式版建置 | `docker compose up --build` | http://localhost:3002 |
| 在 TiDB 上跑 API 測試 | `docker compose -f docker-compose.dev.yml exec api npm test` | — |

- 開發模式：前端（Vite）存檔立即更新，後端（nodemon）存檔自動重啟；原始碼直接掛進容器，套件裝在 Docker volume。
- 資料庫設定在 `compose.db.yml`（TiDB v8.5，單機模式），第一次啟動會自動建立 `camp5`、`camp5_test` 資料庫與帳號，網站啟動時自動建表並寫入示範資料。
- 資料存在容器裡，`docker compose down` 後重新啟動會回到初始示範資料。
- 連接埠被其他專案占用時可以換：例如另一個 Vite 專案已經用了 5173，就用 `WEB_PORT=5174 docker compose -f docker-compose.dev.yml up`（Windows PowerShell：`$env:WEB_PORT=5174; docker compose -f docker-compose.dev.yml up`）。可換的有 `WEB_PORT`、`API_PORT`、`APP_PORT`、`TIDB_PORT`。
- 每次推上 GitHub 都會用 GitHub Actions 跑 Docker 測試（`.github/workflows/docker.yml`）：正式版啟動檢查，以及開發模式在 TiDB 上跑 API 測試。

### 測試

```bash
# API 整合測試（需要另一個資料庫 camp5_test，帳密同上）
npm test

# 端對端測試（需要先 npm run build && npm start，並安裝 playwright）
npx playwright install chromium
node e2e/flows.cjs
node e2e/ecpay.cjs   # 綠界測試環境付款（付款頁以假頁面代替，測試扮演綠界送出通知）
```

## 部署（Render＋TiDB Cloud）

1. 在 [TiDB Cloud](https://tidbcloud.com) 建立免費的 Starter 叢集，建立資料庫 `camp5`，在 Connect 取得連線字串：
   `mysql://使用者:密碼@gateway01.ap-southeast-1.prod.aws.tidbcloud.com:4000/camp5`
2. 在 [Render](https://render.com) 選 **New → Blueprint**，選這個 repo，Render 會讀 `render.yaml`。
3. 建立時填入 `DATABASE_URL`（上一步的連線字串）；`SESSION_SECRET` 會自動產生。
4. （選填）要使用真的 Google 登入：在 Google Cloud Console 建立 OAuth 用戶端 ID（已授權的 JavaScript 來源填 Render 網址），填入 `GOOGLE_CLIENT_ID`。

第一次啟動會自動建立資料表與示範資料。

### 環境變數

| 名稱 | 說明 |
| --- | --- |
| `DATABASE_URL` | MySQL 連線字串（必填） |
| `DB_SSL` | `true`：使用 TLS 連線（TiDB Cloud 必須） |
| `SESSION_SECRET` | session 簽章用的亂數（正式環境必填） |
| `COOKIE_SECURE` | `true`：cookie 只走 HTTPS，並把 HTTP 轉到 HTTPS |
| `TRUST_PROXY`、`CLIENT_IP_HEADER` | 在反向代理後面時取得訪客真實 IP（限流用） |
| `CORS_ORIGINS` | 本機開發時前端的網址（預設 http://localhost:5173） |
| `SANDBOX_TTL_HOURS`、`MAX_SANDBOXES` | 訪客沙盒保留時間（預設 24 小時）與上限（預設 300） |
| `GOOGLE_CLIENT_ID` | Google 登入（選填） |

## 團隊與授權

原始專題由資策會 MFEE22 第五組五位成員共同企劃、設計與開發。此重製版的示範資料（營地、商品、人名）皆為虛構；照片僅供作品集展示。
