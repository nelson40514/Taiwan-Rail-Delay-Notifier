/**
 * 時間處理工具函數
 */

/**
 * 取得台灣時區的當前時間
 * @returns {Date} 台灣時區的 Date 物件
 */
export function getTaiwanTime() {
  return new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Taipei' }));
}

/**
 * 取得當前時間的 HH:MM 格式字串 (台灣時區)
 * @returns {string} 格式如 "17:30"
 */
export function getCurrentTimeHHMM() {
  const now = getTaiwanTime();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

/**
 * 取得今天是星期幾 (1=週一, 7=週日)
 * @returns {number} 1-7
 */
export function getTodayDayOfWeek() {
  const now = getTaiwanTime();
  const day = now.getDay();
  return day === 0 ? 7 : day; // 將週日從 0 改為 7
}

/**
 * 驗證時間格式是否為 HH:MM
 * @param {string} time - 時間字串
 * @returns {boolean}
 */
export function isValidTimeFormat(time) {
  const regex = /^([01]?[0-9]|2[0-3]):([0-5][0-9])$/;
  return regex.test(time);
}

/**
 * 標準化時間格式為 HH:MM
 * @param {string} time - 時間字串
 * @returns {string} 標準化後的時間字串
 */
export function normalizeTime(time) {
  const match = time.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  
  const hours = String(parseInt(match[1], 10)).padStart(2, '0');
  const minutes = match[2];
  return `${hours}:${minutes}`;
}

/**
 * 格式化日期時間為易讀格式
 * @param {Date} date - Date 物件
 * @returns {string} 格式化後的字串
 */
export function formatDateTime(date) {
  const options = {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  };
  return new Intl.DateTimeFormat('zh-TW', options).format(date);
}
