import { chromium } from '@playwright/test';

(async () => {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();
  
  // Track all network requests
  const networkLogs = [];
  
  page.on('request', request => {
    if (request.url().includes('localhost:11434')) {
      networkLogs.push({
        type: 'request',
        url: request.url(),
        method: request.method(),
      });
    }
  });
  
  page.on('response', async response => {
    if (response.url().includes('localhost:11434')) {
      const log = {
        type: 'response',
        url: response.url(),
        status: response.status(),
        statusText: response.statusText(),
      };
      
      // Try to get response body for errors
      if (response.status() >= 400) {
        try {
          const text = await response.text();
          log.body = text.substring(0, 500);
        } catch (e) {
          log.bodyError = e.message;
        }
      }
      
      networkLogs.push(log);
    }
  });
  
  page.on('requestfailed', request => {
    if (request.url().includes('localhost:11434')) {
      networkLogs.push({
        type: 'failed',
        url: request.url(),
        error: request.failure()?.errorText,
      });
    }
  });
  
  // Collect console logs
  const consoleLogs = [];
  page.on('console', msg => {
    consoleLogs.push(`[${msg.type()}] ${msg.text()}`);
  });
  
  console.log('Navigating to http://localhost:5173/Fantasy-Map-Generator/');
  await page.goto('http://localhost:5173/Fantasy-Map-Generator/');
  
  console.log('Waiting for map to load...');
  await page.waitForFunction(() => window.mapId !== undefined, { timeout: 60000 });
  console.log('✅ Map loaded\n');
  
  console.log('Opening AI Chat dialog...');
  await page.evaluate(() => window.AiChat.open());
  await page.waitForSelector('#aiChatbot', { state: 'visible' });
  console.log('✅ Dialog opened\n');
  
  console.log('Waiting for models to load...');
  await page.waitForFunction(() => {
    const select = document.getElementById('aiChatModel');
    return select && !select.disabled && select.options.length > 0 && select.value !== '';
  }, { timeout: 10000 });
  
  await page.evaluate(() => {
    const select = document.getElementById('aiChatModel');
    const preferred = ['gemma3:12b'];
    const options = Array.from(select?.options || []).map(o => o.value);
    const model = preferred.find(m => options.includes(m)) || options[0];
    if (select && model) {
      select.value = model;
      select.dispatchEvent(new Event('change'));
    }
  });
  console.log('✅ Model selected\n');
  
  console.log('Sending test message...');
  await page.fill('#aiChatPrompt', 'Say hello');
  await page.click('#aiChatSend');
  console.log('✅ Message sent\n');
  
  // Wait for response
  await page.waitForTimeout(8000);
  
  console.log('\n========== NETWORK LOGS ==========');
  networkLogs.forEach((log, i) => {
    console.log(`\n[${i + 1}] ${log.type.toUpperCase()}`);
    console.log(`  URL: ${log.url}`);
    if (log.method) console.log(`  Method: ${log.method}`);
    if (log.status) console.log(`  Status: ${log.status} ${log.statusText}`);
    if (log.body) console.log(`  Body: ${log.body}`);
    if (log.error) console.log(`  Error: ${log.error}`);
    if (log.bodyError) console.log(`  Body Error: ${log.bodyError}`);
  });
  
  console.log('\n========== CONSOLE ERRORS ==========');
  const errors = consoleLogs.filter(log => 
    log.includes('[error]') || log.toLowerCase().includes('failed')
  );
  errors.forEach(err => console.log(err));
  
  console.log('\n========== FINAL STATE ==========');
  const finalState = await page.evaluate(() => {
    const messages = document.querySelectorAll('.chat-message');
    const userMessages = document.querySelectorAll('.chat-message-user');
    const assistantMessages = document.querySelectorAll('.chat-message-assistant');
    
    return {
      totalMessages: messages.length,
      userMessages: userMessages.length,
      assistantMessages: assistantMessages.length,
      lastUserMessage: userMessages[userMessages.length - 1]?.textContent || '',
      lastAssistantMessage: assistantMessages[assistantMessages.length - 1]?.textContent || '',
    };
  });
  
  console.log(JSON.stringify(finalState, null, 2));
  
  await page.screenshot({ path: 'test-ai-chat-debug-screenshot.png', fullPage: true });
  console.log('\n✅ Screenshot saved\n');
  
  await page.waitForTimeout(2000);
  await browser.close();
})();
