# 🚂 台鐵誤點通知 LINE 機器人

基於 Cloudflare Serverless 架構的台鐵誤點客製化通知系統，讓通勤族輕鬆掌握列車動態。

![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare)
![LINE Messaging API](https://img.shields.io/badge/LINE-Messaging%20API-00B900?logo=line)
![TDX API](https://img.shields.io/badge/TDX-交通部API-0066CC)

## ✨ 功能特色

- 🔔 **客製化通知** - 自訂追蹤車次與通知時間
- ⏰ **精準觸發** - 只在指定時間檢查，節省資源
- 🚨 **智慧提醒** - 僅誤點時通知，準點不打擾
- 💰 **零成本維護** - 完全利用 Cloudflare 免費額度
- 🔒 **安全可靠** - 採用 LINE 官方 API 與簽名驗證

## 🏗️ 技術架構

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│   LINE 使用者    │────▶│ Cloudflare Worker │────▶│   TDX API       │
│                 │◀────│                  │◀────│   (台鐵動態)     │
└─────────────────┘     └────────┬─────────┘     └─────────────────┘
                                 │
                                 ▼
                        ┌──────────────────┐
                        │  Cloudflare D1   │
                        │   (訂閱資料庫)    │
                        └──────────────────┘
```

| 元件 | 技術選型 | 說明 |
|------|---------|------|
| 運算核心 | Cloudflare Workers | 處理 Webhook 與排程任務 |
| 資料庫 | Cloudflare D1 (SQLite) | 儲存使用者訂閱 |
| 排程器 | Cron Triggers | 每分鐘輪詢檢查 |
| 訊息推送 | LINE Messaging API | 接收指令與推播通知 |
| 列車動態 | 交通部 TDX API | 查詢即時誤點資訊 |

## 📦 專案結構

```
taiwan-rail-delay-notifier/
├── src/
│   ├── index.js              # Worker 主入口
│   ├── handlers/
│   │   ├── line-webhook.js   # LINE Webhook 處理
│   │   └── scheduled.js      # Cron 排程處理
│   ├── services/
│   │   ├── line-api.js       # LINE API 封裝
│   │   └── tdx-api.js        # TDX API 封裝
│   └── utils/
│       ├── time.js           # 時間工具函數
│       └── parser.js         # 指令解析器
├── schema.sql                # D1 資料庫結構
├── wrangler.toml             # Cloudflare 設定
├── package.json
└── README.md
```

## 🚀 快速開始

### 前置需求

1. [Cloudflare 帳號](https://dash.cloudflare.com/sign-up)
2. [Node.js](https://nodejs.org/) 18+
3. [LINE Developers 帳號](https://developers.line.biz/)
4. [TDX 會員帳號](https://tdx.transportdata.tw/)

### 步驟 1：取得 API 憑證

#### LINE Messaging API
1. 前往 [LINE Developers Console](https://developers.line.biz/console/)
2. 建立 Provider 與 Messaging API Channel
3. 記下 `Channel Access Token` 與 `Channel Secret`
4. 設定 Webhook URL（部署後填入）

#### TDX API
1. 前往 [TDX 運輸資料流通服務平台](https://tdx.transportdata.tw/)
2. 註冊會員並建立應用程式
3. 記下 `Client ID` 與 `Client Secret`

### 步驟 2：安裝與設定

```bash
# 複製專案
git clone https://github.com/your-username/taiwan-rail-delay-notifier.git
cd taiwan-rail-delay-notifier

# 安裝依賴
npm install

# 登入 Cloudflare
npx wrangler login
```

### 步驟 3：建立 D1 資料庫

```bash
# 建立資料庫
npm run db:create

# 記下輸出的 database_id，更新 wrangler.toml
# database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"

# 執行資料庫遷移
npm run db:migrate
```

### 步驟 4：設定環境變數

```bash
# 設定 LINE 憑證
npx wrangler secret put LINE_CHANNEL_ACCESS_TOKEN
npx wrangler secret put LINE_CHANNEL_SECRET

# 設定 TDX 憑證
npx wrangler secret put TDX_CLIENT_ID
npx wrangler secret put TDX_CLIENT_SECRET
```

### 步驟 5：部署

```bash
# 部署到 Cloudflare
npm run deploy
```

部署成功後，會顯示 Worker URL（例如：`https://taiwan-rail-delay-notifier.your-subdomain.workers.dev`）

### 步驟 6：設定 LINE Webhook

1. 回到 LINE Developers Console
2. 在 Messaging API 設定中，填入 Webhook URL：
   ```
   https://taiwan-rail-delay-notifier.your-subdomain.workers.dev/webhook
   ```
3. 開啟「Use webhook」
4. 關閉「Auto-reply messages」

## 📱 使用說明

### 基本指令

| 指令 | 說明 | 範例 |
|------|------|------|
| `設定 車次 時間` | 訂閱車次通知 | `設定 408 17:30` |
| `設定 車次 時間 星期` | 指定通知日 | `設定 408 17:30 1,2,3,4,5` |
| `刪除 車次` | 刪除所有該車次訂閱 | `刪除 408` |
| `刪除 車次 時間` | 刪除特定訂閱 | `刪除 408 17:30` |
| `查詢 車次` | 查詢即時狀態 | `查詢 408` |
| `列出` | 顯示所有訂閱 | `列出` |
| `說明` | 顯示使用說明 | `說明` |

### 快速設定

直接輸入「車次 時間」也可以快速訂閱：
```
408 17:30
```

### 星期設定

星期數字對應：
- 1 = 週一
- 2 = 週二
- 3 = 週三
- 4 = 週四
- 5 = 週五
- 6 = 週六
- 7 = 週日

預設為週一到週五（`1,2,3,4,5`）

## 🔧 本地開發

```bash
# 複製環境變數範本
cp .dev.vars.example .dev.vars
# 編輯 .dev.vars 填入你的 API 憑證

# 本地資料庫遷移
npm run db:migrate:local

# 啟動開發伺服器
npm run dev
```

使用 [ngrok](https://ngrok.com/) 或類似工具將本地服務暴露到公網，以測試 LINE Webhook。

## 📊 資料庫結構

### subscriptions 表

| 欄位 | 類型 | 說明 |
|------|------|------|
| id | INTEGER | 主鍵 |
| user_id | TEXT | LINE User ID |
| train_no | TEXT | 台鐵車次號碼 |
| notify_time | TEXT | 通知時間 (HH:MM) |
| notify_days | TEXT | 通知星期 (1,2,3,4,5) |
| is_active | INTEGER | 是否啟用 |
| notify_on_time | INTEGER | 準點是否通知 |
| created_at | TEXT | 建立時間 |
| updated_at | TEXT | 更新時間 |

## 💡 系統運作流程

### 訂閱流程
```
使用者發送「設定 408 17:30」
         ↓
LINE Webhook 觸發 Worker
         ↓
解析指令並驗證車次
         ↓
寫入 D1 資料庫
         ↓
回覆確認訊息
```

### 通知流程
```
Cron 每分鐘觸發 Worker
         ↓
查詢 D1：當前時間是否有訂閱？
         ↓
    有訂閱 → 呼叫 TDX API 查詢動態
         ↓
    誤點 → 透過 LINE API 推播通知
         ↓
    記錄到 notification_logs
```

## 📝 注意事項

1. **免費額度限制**
   - Cloudflare Workers：每日 100,000 請求
   - Cloudflare D1：每日 5GB 讀取 / 每日 100,000 行寫入
   - LINE Push Message：免費方案每月 500 則

2. **TDX API 注意事項**
   - 需申請會員並建立應用程式
   - 免費額度：每日 50,000 次請求
   - Access Token 有效期限 24 小時（系統會自動快取）

3. **時區設定**
   - 系統使用台灣時區 (Asia/Taipei)
   - Cron 表達式使用 UTC 時間，但查詢會轉換為台灣時間

## 🤝 貢獻

歡迎提交 Issue 和 Pull Request！

## 📄 授權

MIT License

## 🙏 致謝

- [交通部 TDX 運輸資料流通服務](https://tdx.transportdata.tw/)
- [LINE Messaging API](https://developers.line.biz/en/services/messaging-api/)
- [Cloudflare Workers](https://workers.cloudflare.com/)
