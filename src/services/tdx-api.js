/**
 * 交通部 TDX API 服務模組
 * 用於查詢台鐵列車即時動態
 */

const TDX_AUTH_URL = 'https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token';
const TDX_API_BASE = 'https://tdx.transportdata.tw/api/basic/v3/Rail/TRA';

/**
 * 取得 TDX API Access Token
 * 會先嘗試從快取取得，若過期則重新取得
 * @param {Object} env - Cloudflare 環境變數
 * @returns {Promise<string>} Access Token
 */
export async function getTdxAccessToken(env) {
  // 嘗試從快取取得 Token
  try {
    const cached = await env.DB.prepare(
      'SELECT access_token, expires_at FROM tdx_token_cache WHERE id = 1'
    ).first();
    
    if (cached && new Date(cached.expires_at) > new Date()) {
      return cached.access_token;
    }
  } catch (error) {
    console.log('Token 快取查詢失敗，將重新取得:', error.message);
  }
  
  // 重新取得 Token
  const response = await fetch(TDX_AUTH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: env.TDX_CLIENT_ID,
      client_secret: env.TDX_CLIENT_SECRET
    })
  });
  
  if (!response.ok) {
    const error = await response.text();
    console.error('TDX Auth 錯誤:', error);
    throw new Error(`TDX 認證失敗: ${response.status}`);
  }
  
  const data = await response.json();
  const accessToken = data.access_token;
  const expiresIn = data.expires_in || 86400; // 預設 24 小時
  
  // 計算過期時間 (提前 5 分鐘過期以確保安全)
  const expiresAt = new Date(Date.now() + (expiresIn - 300) * 1000).toISOString();
  
  // 儲存到快取
  try {
    await env.DB.prepare(`
      INSERT OR REPLACE INTO tdx_token_cache (id, access_token, expires_at, created_at)
      VALUES (1, ?, ?, datetime('now'))
    `).bind(accessToken, expiresAt).run();
  } catch (error) {
    console.log('Token 快取儲存失敗:', error.message);
  }
  
  return accessToken;
}

/**
 * 查詢特定車次的即時動態
 * @param {string} trainNo - 車次號碼
 * @param {Object} env - Cloudflare 環境變數
 * @returns {Promise<Object|null>} 列車動態資訊
 */
export async function getTrainLiveStatus(trainNo, env) {
  const accessToken = await getTdxAccessToken(env);
  
  // 查詢列車即時動態
  // 使用 TrainLiveBoard 即時看板 API
  const response = await fetch(
    `${TDX_API_BASE}/TrainLiveBoard?$filter=TrainNo eq '${trainNo}'&$format=JSON`,
    {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Accept': 'application/json'
      }
    }
  );
  
  if (!response.ok) {
    if (response.status === 404) {
      return null;
    }
    const error = await response.text();
    console.error('TDX API 錯誤:', error);
    throw new Error(`TDX API 錯誤: ${response.status}`);
  }
  
  const data = await response.json();
  
  // 檢查是否有資料
  if (!data.TrainLiveBoards || data.TrainLiveBoards.length === 0) {
    // 列車可能尚未發車或已到站，嘗試查詢時刻表
    return await getTrainSchedule(trainNo, env);
  }
  
  const train = data.TrainLiveBoards[0];
  
  return {
    trainNo: train.TrainNo,
    trainType: getTrainTypeName(train.TrainTypeCode),
    delayMinutes: train.DelayTime || 0,
    isDelayed: (train.DelayTime || 0) > 0,
    currentStation: train.StationName?.Zh_tw || null,
    runningStatus: train.RunningStatus,
    updateTime: train.UpdateTime
  };
}

/**
 * 查詢列車時刻表資訊
 * @param {string} trainNo - 車次號碼
 * @param {Object} env - Cloudflare 環境變數
 * @returns {Promise<Object|null>}
 */
export async function getTrainSchedule(trainNo, env) {
  const accessToken = await getTdxAccessToken(env);
  
  // 取得今天日期
  const today = new Date().toISOString().split('T')[0];
  
  // 查詢列車時刻表
  const response = await fetch(
    `${TDX_API_BASE}/DailyTrainTimetable/Today/TrainNo/${trainNo}?$format=JSON`,
    {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Accept': 'application/json'
      }
    }
  );
  
  if (!response.ok) {
    if (response.status === 404) {
      return null;
    }
    const error = await response.text();
    console.error('TDX 時刻表 API 錯誤:', error);
    return null;
  }
  
  const data = await response.json();
  
  if (!data.TrainTimetables || data.TrainTimetables.length === 0) {
    return null;
  }
  
  const timetable = data.TrainTimetables[0];
  const trainInfo = timetable.TrainInfo;
  const stopTimes = timetable.StopTimes || [];
  
  const startStation = stopTimes.length > 0 ? stopTimes[0].StationName?.Zh_tw : null;
  const endStation = stopTimes.length > 0 ? stopTimes[stopTimes.length - 1].StationName?.Zh_tw : null;
  const departureTime = stopTimes.length > 0 ? stopTimes[0].DepartureTime : null;
  
  return {
    trainNo: trainInfo.TrainNo,
    trainType: getTrainTypeName(trainInfo.TrainTypeCode),
    startStation,
    endStation,
    departureTime,
    delayMinutes: 0,
    isDelayed: false,
    status: 'scheduled', // 尚未發車或查無即時資訊
    note: '該車次目前無即時動態資訊（可能尚未發車或已到站）'
  };
}

/**
 * 取得列車類型名稱
 * @param {string} typeCode - 列車類型代碼
 * @returns {string}
 */
function getTrainTypeName(typeCode) {
  const typeMap = {
    '1': '太魯閣',
    '2': '普悠瑪',
    '3': '自強',
    '4': '莒光',
    '5': '復興',
    '6': '區間',
    '7': '普快',
    '10': '區間快',
    '1100': '自強',
    '1101': '太魯閣',
    '1102': '普悠瑪',
    '1103': '自強 (EMU3000)',
    '1107': '自強 (柴聯)',
    '1108': '自強 (機車)',
    '1110': '莒光',
    '1111': '莒光 (機車)',
    '1114': '莒光 (觀光)',
    '1115': '復興',
    '1120': '區間',
    '1121': '區間',
    '1131': '區間快',
    '1132': '區間快',
    '1140': '普快'
  };
  
  return typeMap[typeCode] || '列車';
}

/**
 * 查詢車次完整資訊（包含誤點狀態）
 * 整合即時動態和時刻表資訊
 * @param {string} trainNo - 車次號碼
 * @param {Object} env - Cloudflare 環境變數
 * @returns {Promise<Object>}
 */
export async function getTrainInfo(trainNo, env) {
  // 先嘗試取得即時動態
  const liveStatus = await getTrainLiveStatus(trainNo, env);
  
  if (!liveStatus) {
    return {
      found: false,
      trainNo,
      message: '查無此車次資訊，請確認車次號碼是否正確'
    };
  }
  
  // 如果即時資訊沒有起終站，補充時刻表資訊
  if (!liveStatus.startStation || !liveStatus.endStation) {
    const schedule = await getTrainSchedule(trainNo, env);
    if (schedule) {
      liveStatus.startStation = schedule.startStation;
      liveStatus.endStation = schedule.endStation;
      liveStatus.departureTime = schedule.departureTime;
    }
  }
  
  return {
    found: true,
    ...liveStatus
  };
}
