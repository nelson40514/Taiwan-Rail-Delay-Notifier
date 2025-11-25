/**
 * LINE Messaging API 服務模組
 */

const LINE_API_BASE = 'https://api.line.me/v2/bot';

/**
 * 驗證 LINE Webhook 簽名
 * @param {string} body - 請求 body
 * @param {string} signature - X-Line-Signature header
 * @param {string} channelSecret - LINE Channel Secret
 * @returns {Promise<boolean>}
 */
export async function verifySignature(body, signature, channelSecret) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(channelSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  
  const signatureBuffer = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(body)
  );
  
  const expectedSignature = btoa(
    String.fromCharCode(...new Uint8Array(signatureBuffer))
  );
  
  return signature === expectedSignature;
}

/**
 * 回覆訊息給使用者
 * @param {string} replyToken - LINE Reply Token
 * @param {string|Object|Array} messages - 訊息內容
 * @param {string} accessToken - LINE Channel Access Token
 */
export async function replyMessage(replyToken, messages, accessToken) {
  const messageArray = Array.isArray(messages) 
    ? messages 
    : [typeof messages === 'string' ? { type: 'text', text: messages } : messages];
  
  const response = await fetch(`${LINE_API_BASE}/message/reply`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${accessToken}`
    },
    body: JSON.stringify({
      replyToken,
      messages: messageArray.slice(0, 5) // LINE 限制最多 5 則訊息
    })
  });
  
  if (!response.ok) {
    const error = await response.text();
    console.error('LINE Reply API 錯誤:', error);
    throw new Error(`LINE Reply API 錯誤: ${response.status}`);
  }
  
  return response.json();
}

/**
 * 主動推播訊息給使用者
 * @param {string} userId - LINE User ID
 * @param {string|Object|Array} messages - 訊息內容
 * @param {string} accessToken - LINE Channel Access Token
 */
export async function pushMessage(userId, messages, accessToken) {
  const messageArray = Array.isArray(messages) 
    ? messages 
    : [typeof messages === 'string' ? { type: 'text', text: messages } : messages];
  
  const response = await fetch(`${LINE_API_BASE}/message/push`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${accessToken}`
    },
    body: JSON.stringify({
      to: userId,
      messages: messageArray.slice(0, 5)
    })
  });
  
  if (!response.ok) {
    const error = await response.text();
    console.error('LINE Push API 錯誤:', error);
    throw new Error(`LINE Push API 錯誤: ${response.status}`);
  }
  
  return response.json();
}

/**
 * 建立誤點通知訊息
 * @param {string} trainNo - 車次號碼
 * @param {Object} delayInfo - 誤點資訊
 * @returns {Object} LINE Flex Message
 */
export function createDelayNotification(trainNo, delayInfo) {
  const { delayMinutes, trainType, startStation, endStation, scheduledTime } = delayInfo;
  
  // 根據誤點程度選擇顏色
  let statusColor = '#FF6B6B'; // 紅色 - 嚴重誤點
  let statusText = '嚴重誤點';
  
  if (delayMinutes <= 5) {
    statusColor = '#FFA94D'; // 橘色 - 輕微誤點
    statusText = '輕微誤點';
  } else if (delayMinutes <= 15) {
    statusColor = '#FF8787'; // 淺紅 - 中度誤點
    statusText = '中度誤點';
  }
  
  return {
    type: 'flex',
    altText: `🚨 ${trainNo} 次列車誤點 ${delayMinutes} 分鐘`,
    contents: {
      type: 'bubble',
      size: 'kilo',
      header: {
        type: 'box',
        layout: 'vertical',
        contents: [
          {
            type: 'box',
            layout: 'horizontal',
            contents: [
              {
                type: 'text',
                text: '🚨 誤點通知',
                color: '#FFFFFF',
                size: 'lg',
                weight: 'bold'
              },
              {
                type: 'text',
                text: statusText,
                color: '#FFFFFF',
                size: 'sm',
                align: 'end'
              }
            ]
          }
        ],
        backgroundColor: statusColor,
        paddingAll: '15px'
      },
      body: {
        type: 'box',
        layout: 'vertical',
        contents: [
          {
            type: 'box',
            layout: 'horizontal',
            contents: [
              {
                type: 'text',
                text: trainNo,
                size: '3xl',
                weight: 'bold',
                color: '#333333'
              },
              {
                type: 'text',
                text: trainType || '列車',
                size: 'md',
                color: '#666666',
                align: 'end',
                gravity: 'bottom'
              }
            ]
          },
          {
            type: 'separator',
            margin: 'lg'
          },
          {
            type: 'box',
            layout: 'vertical',
            margin: 'lg',
            contents: [
              {
                type: 'box',
                layout: 'horizontal',
                contents: [
                  {
                    type: 'text',
                    text: '誤點時間',
                    color: '#666666',
                    size: 'sm',
                    flex: 1
                  },
                  {
                    type: 'text',
                    text: `${delayMinutes} 分鐘`,
                    color: statusColor,
                    size: 'sm',
                    weight: 'bold',
                    flex: 2,
                    align: 'end'
                  }
                ]
              },
              {
                type: 'box',
                layout: 'horizontal',
                margin: 'md',
                contents: [
                  {
                    type: 'text',
                    text: '行駛區間',
                    color: '#666666',
                    size: 'sm',
                    flex: 1
                  },
                  {
                    type: 'text',
                    text: `${startStation || '起站'} → ${endStation || '終站'}`,
                    color: '#333333',
                    size: 'sm',
                    flex: 2,
                    align: 'end'
                  }
                ]
              },
              ...(scheduledTime ? [{
                type: 'box',
                layout: 'horizontal',
                margin: 'md',
                contents: [
                  {
                    type: 'text',
                    text: '原定時間',
                    color: '#666666',
                    size: 'sm',
                    flex: 1
                  },
                  {
                    type: 'text',
                    text: scheduledTime,
                    color: '#333333',
                    size: 'sm',
                    flex: 2,
                    align: 'end'
                  }
                ]
              }] : [])
            ]
          }
        ],
        paddingAll: '15px'
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        contents: [
          {
            type: 'text',
            text: `更新時間：${new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' })}`,
            color: '#999999',
            size: 'xs',
            align: 'center'
          }
        ],
        paddingAll: '10px'
      }
    }
  };
}

/**
 * 建立準點通知訊息
 * @param {string} trainNo - 車次號碼
 * @param {Object} trainInfo - 列車資訊
 * @returns {Object} LINE Message
 */
export function createOnTimeNotification(trainNo, trainInfo) {
  return {
    type: 'text',
    text: `✅ ${trainNo} 次列車目前準點運行\n\n🚂 ${trainInfo.trainType || '列車'}\n📍 ${trainInfo.startStation || '起站'} → ${trainInfo.endStation || '終站'}\n\n祝您旅途愉快！`
  };
}

/**
 * 建立訂閱確認訊息
 * @param {string} trainNo - 車次號碼
 * @param {string} notifyTime - 通知時間
 * @param {string} notifyDays - 通知星期
 * @returns {Object} LINE Message
 */
export function createSubscriptionConfirmation(trainNo, notifyTime, notifyDays) {
  const daysMap = {
    '1': '一', '2': '二', '3': '三', '4': '四',
    '5': '五', '6': '六', '7': '日'
  };
  
  const daysText = notifyDays.split(',')
    .map(d => daysMap[d.trim()])
    .filter(Boolean)
    .join('、');
  
  return {
    type: 'text',
    text: `✅ 訂閱設定成功！\n\n🚂 車次：${trainNo}\n⏰ 通知時間：${notifyTime}\n📅 通知日：週${daysText}\n\n系統將在指定時間檢查該車次是否誤點，若有誤點會立即通知您。`
  };
}
