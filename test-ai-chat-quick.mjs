import { chromium } from '@playwright/test';

(async () => {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();
  
  // Collect console logs
  page.on('console', msg => console.log(`[BROWSER ${msg.type()}]`, msg.text()));
  page.on('pageerror', error => console.error(`[PAGE ERROR]`, error.message));
  
  console.log('Navigating to http://localhost:5173/Fantasy-Map-Generator/');
  await page.goto('http://localhost:5173/Fantasy-Map-Generator/');
  
  console.log('Waiting for map to load...');
  await page.waitForFunction(() => window.mapId !== undefined, { timeout: 60000 });
  console.log('✅ Map loaded');
  
  console.log('\nChecking if AiChat is available...');
  const result = await page.evaluate(() => {
    return {
      AiChat: typeof window.AiChat,
      AiChatOpen: typeof window.AiChat?.open,
      chatWithOllama: typeof window.chatWithOllama,
      aiChatButton: !!document.getElementById('aiChatButton'),
      aiChatDialog: !!document.getElementById('aiChatbot'),
    };
  });
  
  console.log('Globals check:', result);
  
  if (result.AiChat === 'undefined') {
    console.log('\n❌ PROBLEM FOUND: AiChat is not defined!');
    console.log('This means the TypeScript module did not load or register globally.');
  } else if (result.AiChat === 'object' && result.AiChatOpen === 'function') {
    console.log('\n✅ AiChat is available! Opening dialog...');
    
    try {
      await page.evaluate(() => window.AiChat.open());
      await page.waitForSelector('#aiChatbot', { state: 'visible', timeout: 5000 });
      console.log('✅ Dialog opened successfully!');
      
      // Wait for models to load
      console.log('\nWaiting for models to load...');
      await page.waitForTimeout(2000);
      
      const modelState = await page.evaluate(() => {
        const select = document.getElementById('aiChatModel');
        return {
          exists: !!select,
          disabled: select?.disabled,
          optionCount: select?.options?.length,
          firstOption: select?.options?.[0]?.textContent,
        };
      });
      
      console.log('Model dropdown state:', modelState);
      
      // Take screenshot
      await page.screenshot({ path: 'test-ai-chat-screenshot.png', fullPage: true });
      console.log('\n✅ Screenshot saved to test-ai-chat-screenshot.png');
      
      // Wait to see the dialog
      console.log('\nWaiting 5 seconds for you to see the dialog...');
      await page.waitForTimeout(5000);
      
    } catch (error) {
      console.error('\n❌ Error opening dialog:', error.message);
    }
  }
  
  await browser.close();
  console.log('\n✅ Test complete');
})();
