import { chromium } from '@playwright/test';

(async () => {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();
  
  // Collect console logs
  const consoleLogs = [];
  page.on('console', msg => {
    const text = msg.text();
    consoleLogs.push(`[${msg.type()}] ${text}`);
    if (msg.type() === 'error' || text.includes('Error') || text.includes('error')) {
      console.log(`[BROWSER ${msg.type()}]`, text);
    }
  });
  
  page.on('pageerror', error => {
    console.error(`[PAGE ERROR]`, error.message);
  });
  
  console.log('Navigating to http://localhost:5173/Fantasy-Map-Generator/');
  await page.goto('http://localhost:5173/Fantasy-Map-Generator/');
  
  console.log('Waiting for map to load...');
  await page.waitForFunction(() => window.mapId !== undefined, { timeout: 60000 });
  console.log('✅ Map loaded');
  
  console.log('\nOpening AI Chat dialog...');
  await page.evaluate(() => window.AiChat.open());
  await page.waitForSelector('#aiChatbot', { state: 'visible', timeout: 5000 });
  console.log('✅ Dialog opened');
  
  console.log('\nWaiting for models to load...');
  await page.waitForFunction(() => {
    const select = document.getElementById('aiChatModel');
    return select && !select.disabled && select.options.length > 0 && select.value !== '';
  }, { timeout: 10000 });
  
  // Select a fast, non-vision model
  const modelInfo = await page.evaluate(() => {
    const select = document.getElementById('aiChatModel');
    const options = Array.from(select?.options || []).map(o => o.value);
    // Prefer small, fast models for testing
    const preferred = ['gemma3:12b', 'mistral-small3.2:24b'];
    const model = preferred.find(m => options.includes(m)) || options[0];
    if (select && model) {
      select.value = model;
      select.dispatchEvent(new Event('change'));
    }
    return { selected: model, available: options };
  });
  
  console.log('✅ Model selected:', modelInfo.selected);
  
  console.log('\nSending test message: "Say hello in 3 words"');
  await page.fill('#aiChatPrompt', 'Say hello in 3 words');
  await page.click('#aiChatSend');
  console.log('✅ Message sent, waiting for response...');
  
  // Wait for response with timeout
  let responseReceived = false;
  let lastContent = '';
  
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(500);
    
    const state = await page.evaluate(() => {
      const messages = document.querySelectorAll('.chat-message-assistant .chat-message-content');
      const lastMessage = messages[messages.length - 1];
      const sendBtn = document.getElementById('aiChatSend');
      
      return {
        content: lastMessage?.textContent || '',
        messageCount: messages.length,
        isLoading: sendBtn?.disabled || false,
      };
    });
    
    if (state.content && state.content !== lastContent) {
      console.log(`  Response (${state.content.length} chars): ${state.content.substring(0, 100)}...`);
      lastContent = state.content;
    }
    
    if (state.content && state.content.length > 3 && !state.isLoading) {
      responseReceived = true;
      console.log('\n✅ Full response received:', state.content);
      break;
    }
  }
  
  if (!responseReceived) {
    console.log('\n⚠️  No response received after 20 seconds');
    console.log('\nChecking for errors in console logs:');
    const errors = consoleLogs.filter(log => 
      log.includes('error') || log.includes('Error') || log.includes('failed')
    );
    if (errors.length > 0) {
      console.log('Errors found:');
      errors.forEach(err => console.log('  ', err));
    } else {
      console.log('No errors found in console');
    }
  }
  
  // Take final screenshot
  await page.screenshot({ path: 'test-ai-chat-full-screenshot.png', fullPage: true });
  console.log('\n✅ Screenshot saved to test-ai-chat-full-screenshot.png');
  
  // Wait to see the result
  console.log('\nWaiting 3 seconds for you to see the result...');
  await page.waitForTimeout(3000);
  
  await browser.close();
  console.log('\n✅ Test complete');
})();
