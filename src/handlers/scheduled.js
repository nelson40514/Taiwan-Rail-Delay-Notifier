/**
 * 排程任務處理模組
 * 每分鐘執行，檢查是否有需要通知的訂閱
 */

import { pushMessage, createDelayNotification, createOnTimeNotification } from '../services/line-api.js';
import { getTrainInfo } from '../services/tdx-api.js';
import { getCurrentTimeHHMM, getTodayDayOfWeek, formatDateTime } from '../utils/time.js';

/**
 * 處理排程任務
 * @param {Object} env - Cloudflare 環境變數
 */
export async function handleScheduled(env) {
  const currentTime = getCurrentTimeHHMM();
  const currentDay = getTodayDayOfWeek();
  
  console.log(`排程執行: 時間=${currentTime}, 星期=${currentDay}`);
  
  // 查詢當前時間需要通知的訂閱
  const { results: subscriptions } = await env.DB.prepare(`
    SELECT id, user_id, train_no, notify_time, notify_days, notify_on_time
    FROM subscriptions
    WHERE is_active = 1 
      AND notify_time = ?
      AND notify_days LIKE ?
  `).bind(currentTime, `%${currentDay}%`).all();
  
  if (!subscriptions || subscriptions.length === 0) {
    console.log('當前時間無待處理任務');
    return;
  }
  
  console.log(`找到 ${subscriptions.length} 筆待處理訂閱`);
  
  // 快取查詢結果，避免相同車次重複查詢
  const trainInfoCache = new Map();
  
  // 處理每個訂閱
  for (const subscription of subscriptions) {
    try {
      await processSubscription(subscription, trainInfoCache, env);
    } catch (error) {
      console.error(`處理訂閱 ${subscription.id} 錯誤:`, error);
    }
  }
}

/**
 * 處理單一訂閱
 * @param {Object} subscription - 訂閱資料
 * @param {Map} trainInfoCache - 車次資訊快取
 * @param {Object} env - Cloudflare 環境變數
 */
async function processSubscription(subscription, trainInfoCache, env) {
  const { id, user_id, train_no, notify_on_time } = subscription;
  
  // 檢查是否已經通知過（避免重複通知）
  const alreadyNotified = await checkIfNotifiedToday(id, env);
  if (alreadyNotified) {
    console.log(`訂閱 ${id} 今日已通知，跳過`);
    return;
  }
  
  // 取得車次資訊（優先從快取取得）
  let trainInfo;
  if (trainInfoCache.has(train_no)) {
    trainInfo = trainInfoCache.get(train_no);
  } else {
    trainInfo = await getTrainInfo(train_no, env);
    trainInfoCache.set(train_no, trainInfo);
  }
  
  if (!trainInfo.found) {
    console.log(`車次 ${train_no} 查無資訊，跳過通知`);
    return;
  }
  
  // 判斷是否需要通知
  const shouldNotify = trainInfo.isDelayed || (notify_on_time && !trainInfo.isDelayed);
  
  if (!shouldNotify) {
    console.log(`車次 ${train_no} 準點，不通知`);
    return;
  }
  
  // 建立通知訊息
  let message;
  let notificationType;
  
  if (trainInfo.isDelayed) {
    message = createDelayNotification(train_no, {
      delayMinutes: trainInfo.delayMinutes,
      trainType: trainInfo.trainType,
      startStation: trainInfo.startStation,
      endStation: trainInfo.endStation,
      scheduledTime: trainInfo.departureTime
    });
    notificationType = 'delay';
    console.log(`車次 ${train_no} 誤點 ${trainInfo.delayMinutes} 分鐘，發送通知`);
  } else {
    message = createOnTimeNotification(train_no, trainInfo);
    notificationType = 'on_time';
    console.log(`車次 ${train_no} 準點，發送準點通知`);
  }
  
  // 發送推播通知
  try {
    await pushMessage(user_id, message, env.LINE_CHANNEL_ACCESS_TOKEN);
    
    // 記錄通知
    await recordNotification(id, train_no, trainInfo.delayMinutes, notificationType, env);
    
    console.log(`訂閱 ${id} 通知發送成功`);
  } catch (error) {
    console.error(`訂閱 ${id} 通知發送失敗:`, error);
  }
}

/**
 * 檢查今日是否已通知
 * @param {number} subscriptionId - 訂閱 ID
 * @param {Object} env - Cloudflare 環境變數
 * @returns {Promise<boolean>}
 */
async function checkIfNotifiedToday(subscriptionId, env) {
  const result = await env.DB.prepare(`
    SELECT 1 FROM notification_logs
    WHERE subscription_id = ?
      AND date(sent_at) = date('now')
    LIMIT 1
  `).bind(subscriptionId).first();
  
  return result !== null;
}

/**
 * 記錄通知
 * @param {number} subscriptionId - 訂閱 ID
 * @param {string} trainNo - 車次號碼
 * @param {number|null} delayMinutes - 誤點分鐘數
 * @param {string} notificationType - 通知類型
 * @param {Object} env - Cloudflare 環境變數
 */
async function recordNotification(subscriptionId, trainNo, delayMinutes, notificationType, env) {
  await env.DB.prepare(`
    INSERT INTO notification_logs (subscription_id, train_no, delay_minutes, notification_type, sent_at)
    VALUES (?, ?, ?, ?, datetime('now'))
  `).bind(subscriptionId, trainNo, delayMinutes || null, notificationType).run();
}
