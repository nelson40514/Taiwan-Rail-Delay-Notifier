/**
 * LINE Webhook 處理模組
 * 處理使用者透過 LINE 發送的指令
 */

import { verifySignature, replyMessage, createSubscriptionConfirmation } from '../services/line-api.js';
import { getTrainInfo } from '../services/tdx-api.js';
import { parseCommand, CommandType, getHelpMessage } from '../utils/parser.js';

/**
 * 處理 LINE Webhook 請求
 * @param {Request} request - HTTP Request
 * @param {Object} env - Cloudflare 環境變數
 * @returns {Response}
 */
export async function handleLineWebhook(request, env) {
  const body = await request.text();
  const signature = request.headers.get('X-Line-Signature');
  
  // 驗證簽名
  if (!signature || !await verifySignature(body, signature, env.LINE_CHANNEL_SECRET)) {
    console.warn('LINE 簽名驗證失敗');
    return new Response('Unauthorized', { status: 401 });
  }
  
  const data = JSON.parse(body);
  const events = data.events || [];
  
  // 處理每個事件
  for (const event of events) {
    try {
      await handleEvent(event, env);
    } catch (error) {
      console.error('事件處理錯誤:', error);
    }
  }
  
  return new Response('OK', { status: 200 });
}

/**
 * 處理單一 LINE 事件
 * @param {Object} event - LINE Event
 * @param {Object} env - Cloudflare 環境變數
 */
async function handleEvent(event, env) {
  // 只處理文字訊息
  if (event.type !== 'message' || event.message.type !== 'text') {
    // 如果是追蹤事件，發送歡迎訊息
    if (event.type === 'follow') {
      await sendWelcomeMessage(event.replyToken, env);
    }
    return;
  }
  
  const userId = event.source.userId;
  const text = event.message.text;
  const replyToken = event.replyToken;
  
  console.log(`收到使用者訊息: userId=${userId}, text="${text}"`);
  
  // 解析指令
  const command = parseCommand(text);
  
  switch (command.type) {
    case CommandType.HELP:
      await replyMessage(replyToken, getHelpMessage(), env.LINE_CHANNEL_ACCESS_TOKEN);
      break;
      
    case CommandType.SET:
      await handleSetSubscription(userId, command, replyToken, env);
      break;
      
    case CommandType.DELETE:
      await handleDeleteSubscription(userId, command, replyToken, env);
      break;
      
    case CommandType.LIST:
      await handleListSubscriptions(userId, replyToken, env);
      break;
      
    case CommandType.STATUS:
      await handleStatusQuery(command.trainNo, replyToken, env);
      break;
      
    case CommandType.UNKNOWN:
    default:
      const errorMsg = command.error || '無法識別的指令，請輸入「說明」查看使用方式。';
      await replyMessage(replyToken, errorMsg, env.LINE_CHANNEL_ACCESS_TOKEN);
      break;
  }
}

/**
 * 發送歡迎訊息
 */
async function sendWelcomeMessage(replyToken, env) {
  const welcomeMsg = `🚂 歡迎使用台鐵誤點通知機器人！

我可以幫您追蹤台鐵班次，在誤點時主動通知您。

快速開始：
• 輸入「設定 408 17:30」訂閱車次
• 輸入「說明」查看完整功能

讓我們一起掌握行程，不再錯過列車！`;
  
  await replyMessage(replyToken, welcomeMsg, env.LINE_CHANNEL_ACCESS_TOKEN);
}

/**
 * 處理設定訂閱指令
 */
async function handleSetSubscription(userId, command, replyToken, env) {
  const { trainNo, notifyTime, notifyDays } = command;
  
  try {
    // 先驗證車次是否存在
    const trainInfo = await getTrainInfo(trainNo, env);
    if (!trainInfo.found) {
      await replyMessage(
        replyToken, 
        `❌ 查無 ${trainNo} 次列車資訊，請確認車次號碼是否正確。`,
        env.LINE_CHANNEL_ACCESS_TOKEN
      );
      return;
    }
    
    // 新增或更新訂閱
    await env.DB.prepare(`
      INSERT INTO subscriptions (user_id, train_no, notify_time, notify_days, is_active, updated_at)
      VALUES (?, ?, ?, ?, 1, datetime('now'))
      ON CONFLICT(user_id, train_no, notify_time) 
      DO UPDATE SET notify_days = ?, is_active = 1, updated_at = datetime('now')
    `).bind(userId, trainNo, notifyTime, notifyDays, notifyDays).run();
    
    // 回覆確認訊息
    const confirmMsg = createSubscriptionConfirmation(trainNo, notifyTime, notifyDays);
    
    // 加入列車資訊
    const extraInfo = `\n📍 ${trainInfo.trainType || '列車'}：${trainInfo.startStation || '起站'} → ${trainInfo.endStation || '終站'}`;
    confirmMsg.text += extraInfo;
    
    await replyMessage(replyToken, confirmMsg, env.LINE_CHANNEL_ACCESS_TOKEN);
    
  } catch (error) {
    console.error('設定訂閱錯誤:', error);
    await replyMessage(
      replyToken,
      '❌ 設定失敗，請稍後再試。',
      env.LINE_CHANNEL_ACCESS_TOKEN
    );
  }
}

/**
 * 處理刪除訂閱指令
 */
async function handleDeleteSubscription(userId, command, replyToken, env) {
  const { trainNo, notifyTime } = command;
  
  try {
    let result;
    
    if (notifyTime) {
      // 刪除特定時間的訂閱
      result = await env.DB.prepare(`
        DELETE FROM subscriptions 
        WHERE user_id = ? AND train_no = ? AND notify_time = ?
      `).bind(userId, trainNo, notifyTime).run();
    } else {
      // 刪除該車次所有訂閱
      result = await env.DB.prepare(`
        DELETE FROM subscriptions 
        WHERE user_id = ? AND train_no = ?
      `).bind(userId, trainNo).run();
    }
    
    if (result.meta.changes > 0) {
      const timeMsg = notifyTime ? ` (${notifyTime})` : '';
      await replyMessage(
        replyToken,
        `✅ 已刪除 ${trainNo} 次列車${timeMsg}的訂閱通知。`,
        env.LINE_CHANNEL_ACCESS_TOKEN
      );
    } else {
      await replyMessage(
        replyToken,
        `⚠️ 找不到 ${trainNo} 次列車的訂閱記錄。`,
        env.LINE_CHANNEL_ACCESS_TOKEN
      );
    }
    
  } catch (error) {
    console.error('刪除訂閱錯誤:', error);
    await replyMessage(
      replyToken,
      '❌ 刪除失敗，請稍後再試。',
      env.LINE_CHANNEL_ACCESS_TOKEN
    );
  }
}

/**
 * 處理列出訂閱指令
 */
async function handleListSubscriptions(userId, replyToken, env) {
  try {
    const { results } = await env.DB.prepare(`
      SELECT train_no, notify_time, notify_days, is_active
      FROM subscriptions
      WHERE user_id = ?
      ORDER BY notify_time
    `).bind(userId).all();
    
    if (!results || results.length === 0) {
      await replyMessage(
        replyToken,
        '📋 您目前沒有任何訂閱。\n\n輸入「設定 車次 時間」開始訂閱，例如：\n設定 408 17:30',
        env.LINE_CHANNEL_ACCESS_TOKEN
      );
      return;
    }
    
    const daysMap = {
      '1': '一', '2': '二', '3': '三', '4': '四',
      '5': '五', '6': '六', '7': '日'
    };
    
    let listMsg = '📋 您的訂閱列表：\n\n';
    
    results.forEach((sub, index) => {
      const daysText = sub.notify_days.split(',')
        .map(d => daysMap[d.trim()])
        .filter(Boolean)
        .join('');
      
      const status = sub.is_active ? '✅' : '⏸️';
      listMsg += `${status} ${sub.train_no} 次 | ${sub.notify_time} | 週${daysText}\n`;
    });
    
    listMsg += `\n共 ${results.length} 筆訂閱`;
    
    await replyMessage(replyToken, listMsg, env.LINE_CHANNEL_ACCESS_TOKEN);
    
  } catch (error) {
    console.error('列出訂閱錯誤:', error);
    await replyMessage(
      replyToken,
      '❌ 查詢失敗，請稍後再試。',
      env.LINE_CHANNEL_ACCESS_TOKEN
    );
  }
}

/**
 * 處理查詢車次狀態指令
 */
async function handleStatusQuery(trainNo, replyToken, env) {
  try {
    const trainInfo = await getTrainInfo(trainNo, env);
    
    if (!trainInfo.found) {
      await replyMessage(
        replyToken,
        `❌ 查無 ${trainNo} 次列車資訊，請確認車次號碼是否正確。`,
        env.LINE_CHANNEL_ACCESS_TOKEN
      );
      return;
    }
    
    let statusMsg = '';
    
    if (trainInfo.isDelayed) {
      statusMsg = `🚨 ${trainNo} 次列車 - 誤點中\n\n`;
      statusMsg += `🚂 ${trainInfo.trainType || '列車'}\n`;
      statusMsg += `📍 ${trainInfo.startStation || '起站'} → ${trainInfo.endStation || '終站'}\n`;
      statusMsg += `⏱️ 誤點：${trainInfo.delayMinutes} 分鐘\n`;
      if (trainInfo.currentStation) {
        statusMsg += `📌 目前位置：${trainInfo.currentStation}\n`;
      }
    } else {
      statusMsg = `✅ ${trainNo} 次列車 - 準點運行\n\n`;
      statusMsg += `🚂 ${trainInfo.trainType || '列車'}\n`;
      statusMsg += `📍 ${trainInfo.startStation || '起站'} → ${trainInfo.endStation || '終站'}\n`;
      if (trainInfo.note) {
        statusMsg += `\n💡 ${trainInfo.note}`;
      }
    }
    
    statusMsg += `\n\n更新時間：${new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' })}`;
    
    await replyMessage(replyToken, statusMsg, env.LINE_CHANNEL_ACCESS_TOKEN);
    
  } catch (error) {
    console.error('查詢狀態錯誤:', error);
    await replyMessage(
      replyToken,
      '❌ 查詢失敗，請稍後再試。',
      env.LINE_CHANNEL_ACCESS_TOKEN
    );
  }
}
