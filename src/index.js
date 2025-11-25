/**
 * 台鐵誤點通知 LINE 機器人 - 主要入口點
 * 
 * 這個 Cloudflare Worker 負責:
 * 1. 處理 LINE Webhook 請求 (使用者指令)
 * 2. 執行 Cron 排程任務 (檢查誤點並通知)
 */

import { handleLineWebhook } from './handlers/line-webhook.js';
import { handleScheduled } from './handlers/scheduled.js';

export default {
  /**
   * HTTP 請求處理 - 主要用於 LINE Webhook
   */
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    
    // 健康檢查端點
    if (url.pathname === '/health') {
      return new Response(JSON.stringify({ 
        status: 'ok', 
        timestamp: new Date().toISOString(),
        service: 'taiwan-rail-delay-notifier'
      }), {
        headers: { 'Content-Type': 'application/json' }
      });
    }
    
    // LINE Webhook 端點
    if (url.pathname === '/webhook' && request.method === 'POST') {
      try {
        return await handleLineWebhook(request, env);
      } catch (error) {
        console.error('Webhook 處理錯誤:', error);
        return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }
    
    // 404 - 未知路徑
    return new Response(JSON.stringify({ error: 'Not Found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' }
    });
  },

  /**
   * Cron 排程處理 - 每分鐘執行
   * 檢查是否有需要通知的訂閱，並發送誤點通知
   */
  async scheduled(event, env, ctx) {
    console.log('Cron 觸發時間:', new Date().toISOString());
    
    try {
      await handleScheduled(env);
    } catch (error) {
      console.error('排程任務錯誤:', error);
    }
  }
};
