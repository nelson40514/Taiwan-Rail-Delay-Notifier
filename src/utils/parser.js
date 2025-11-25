/**
 * 使用者指令解析器
 */

import { isValidTimeFormat, normalizeTime } from './time.js';

/**
 * 指令類型
 */
export const CommandType = {
  SET: 'set',           // 設定訂閱
  DELETE: 'delete',     // 刪除訂閱
  LIST: 'list',         // 列出訂閱
  HELP: 'help',         // 說明
  STATUS: 'status',     // 查詢車次狀態
  UNKNOWN: 'unknown'    // 未知指令
};

/**
 * 解析使用者輸入的指令
 * @param {string} text - 使用者輸入的文字
 * @returns {Object} 解析結果
 */
export function parseCommand(text) {
  const trimmedText = text.trim();
  const lowerText = trimmedText.toLowerCase();
  
  // 說明指令
  if (lowerText === '說明' || lowerText === 'help' || lowerText === '幫助' || lowerText === '?') {
    return { type: CommandType.HELP };
  }
  
  // 列出訂閱指令
  if (lowerText === '列出' || lowerText === 'list' || lowerText === '查詢訂閱' || lowerText === '我的訂閱') {
    return { type: CommandType.LIST };
  }
  
  // 設定訂閱指令: "設定 408 17:30" 或 "訂閱 408 17:30"
  const setMatch = trimmedText.match(/^(設定|訂閱|set|add)\s+(\d+)\s+(\d{1,2}:\d{2})(?:\s+([1-7,]+))?$/i);
  if (setMatch) {
    const trainNo = setMatch[2];
    const time = normalizeTime(setMatch[3]);
    const days = setMatch[4] || '1,2,3,4,5'; // 預設週一到週五
    
    if (!time || !isValidTimeFormat(time)) {
      return { 
        type: CommandType.UNKNOWN, 
        error: '時間格式錯誤，請使用 HH:MM 格式（如 17:30）' 
      };
    }
    
    // 驗證車次號碼
    if (trainNo.length > 6 || parseInt(trainNo) <= 0) {
      return { 
        type: CommandType.UNKNOWN, 
        error: '車次號碼格式錯誤，請輸入有效的車次號碼' 
      };
    }
    
    return {
      type: CommandType.SET,
      trainNo,
      notifyTime: time,
      notifyDays: days
    };
  }
  
  // 刪除訂閱指令: "刪除 408 17:30" 或 "取消 408"
  const deleteMatch = trimmedText.match(/^(刪除|取消|delete|remove)\s+(\d+)(?:\s+(\d{1,2}:\d{2}))?$/i);
  if (deleteMatch) {
    const trainNo = deleteMatch[2];
    const time = deleteMatch[3] ? normalizeTime(deleteMatch[3]) : null;
    
    return {
      type: CommandType.DELETE,
      trainNo,
      notifyTime: time
    };
  }
  
  // 查詢車次狀態: "查詢 408" 或 "狀態 408"
  const statusMatch = trimmedText.match(/^(查詢|狀態|status|check)\s+(\d+)$/i);
  if (statusMatch) {
    return {
      type: CommandType.STATUS,
      trainNo: statusMatch[2]
    };
  }
  
  // 簡易設定格式: "408 17:30"
  const simpleMatch = trimmedText.match(/^(\d+)\s+(\d{1,2}:\d{2})$/);
  if (simpleMatch) {
    const trainNo = simpleMatch[1];
    const time = normalizeTime(simpleMatch[2]);
    
    if (!time || !isValidTimeFormat(time)) {
      return { 
        type: CommandType.UNKNOWN, 
        error: '時間格式錯誤，請使用 HH:MM 格式（如 17:30）' 
      };
    }
    
    return {
      type: CommandType.SET,
      trainNo,
      notifyTime: time,
      notifyDays: '1,2,3,4,5'
    };
  }
  
  // 未知指令
  return { type: CommandType.UNKNOWN };
}

/**
 * 產生說明訊息
 * @returns {string}
 */
export function getHelpMessage() {
  return `🚂 台鐵誤點通知機器人 使用說明

📝 設定通知：
• 設定 車次 時間
  例：設定 408 17:30
  
• 設定 車次 時間 星期
  例：設定 408 17:30 1,2,3,4,5
  （1=週一, 7=週日）

📋 查詢訂閱：
• 列出 或 我的訂閱

🔍 查詢車次即時狀態：
• 查詢 車次
  例：查詢 408

❌ 刪除訂閱：
• 刪除 車次
  例：刪除 408
  
• 刪除 車次 時間
  例：刪除 408 17:30

❓ 顯示說明：
• 說明 或 help

💡 小提示：
• 時間格式為 24 小時制
• 預設只在週一到週五通知
• 只有誤點時才會收到通知`;
}
