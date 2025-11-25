-- =============================================================================
-- 台鐵誤點通知 LINE 機器人 - D1 資料庫 Schema
-- =============================================================================

-- 使用者訂閱資料表
-- 儲存使用者的車次追蹤設定
CREATE TABLE IF NOT EXISTS subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,              -- LINE User ID
    train_no TEXT NOT NULL,             -- 台鐵車次號碼
    notify_time TEXT NOT NULL,          -- 通知時間 (格式: HH:MM)
    notify_days TEXT DEFAULT '1,2,3,4,5', -- 通知星期 (1=週一, 7=週日)
    is_active INTEGER DEFAULT 1,        -- 是否啟用 (1=啟用, 0=停用)
    notify_on_time INTEGER DEFAULT 0,   -- 準點時是否也通知 (1=是, 0=否)
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    UNIQUE(user_id, train_no, notify_time)
);

-- 建立索引以加速查詢
CREATE INDEX IF NOT EXISTS idx_subscriptions_notify_time 
ON subscriptions(notify_time);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id 
ON subscriptions(user_id);

CREATE INDEX IF NOT EXISTS idx_subscriptions_active_time 
ON subscriptions(is_active, notify_time);

-- 通知紀錄表
-- 記錄已發送的通知，避免重複發送
CREATE TABLE IF NOT EXISTS notification_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    subscription_id INTEGER NOT NULL,
    train_no TEXT NOT NULL,
    delay_minutes INTEGER,              -- 誤點分鐘數 (NULL 表示準點)
    notification_type TEXT NOT NULL,    -- 'delay' 或 'on_time'
    sent_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (subscription_id) REFERENCES subscriptions(id)
);

-- 建立索引以加速查詢
CREATE INDEX IF NOT EXISTS idx_notification_logs_sent_at 
ON notification_logs(sent_at);

-- TDX API Token 快取表
-- 快取 TDX API 的 Access Token，避免頻繁取得新 Token
CREATE TABLE IF NOT EXISTS tdx_token_cache (
    id INTEGER PRIMARY KEY CHECK (id = 1), -- 確保只有一筆記錄
    access_token TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
);
