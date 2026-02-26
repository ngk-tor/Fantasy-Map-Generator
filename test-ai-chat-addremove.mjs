import { chromium } from '@playwright/test';
import { writeFileSync } from 'fs';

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
  
  const results = {
    tests: [],
    success: true,
    errors: []
  };
  
  // Helper to add test results
  const addTest = (testNum, name, success, prompt, response, details) => {
    results.tests.push({ 
      testNum, 
      name, 
      success, 
      prompt, 
      response: response?.substring(0, 500), 
      details, 
      timestamp: new Date().toISOString() 
    });
    console.log(`\n${success ? '✅' : '❌'} Test ${testNum}: ${name}`);
    if (details) console.log(`   ${details}`);
  };
  
  // Helper to send AI command and wait for response
  const sendCommand = async (prompt, testNum, testName) => {
    console.log(`\n--- Test ${testNum}: ${testName} ---`);
    console.log(`   Prompt: "${prompt}"`);
    
    // Clear input and type prompt
    await page.fill('#aiChatPrompt', '');
    await page.fill('#aiChatPrompt', prompt);
    
    // Click send button with force
    await page.click('#aiChatSend', { force: true });
    console.log('   ✅ Message sent, waiting for response...');
    
    // Wait for response
    let responseReceived = false;
    let lastContent = '';
    let finalResponse = '';
    
    for (let j = 0; j < 60; j++) { // 30 seconds max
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
        const preview = state.content.substring(0, 100);
        console.log(`   Response update (${state.content.length} chars): ${preview}${state.content.length > 100 ? '...' : ''}`);
        lastContent = state.content;
      }
      
      if (state.content && state.content.length > 3 && !state.isLoading) {
        responseReceived = true;
        finalResponse = state.content;
        console.log(`\n   ✅ Full response received (${state.content.length} chars)`);
        break;
      }
    }
    
    if (responseReceived) {
      // Take screenshot
      const screenshotPath = `test-addremove-${testNum}-${testName.toLowerCase().replace(/\s+/g, '-')}.png`;
      await page.screenshot({ path: screenshotPath, fullPage: true });
      console.log(`   Screenshot saved: ${screenshotPath}`);
      
      // Wait a bit for visual changes to render
      await page.waitForTimeout(1000);
      
      return { success: true, response: finalResponse };
    } else {
      console.log('   ❌ No response received after 30 seconds');
      return { success: false, response: 'Timeout - no response' };
    }
  };
  
  try {
    // Setup: Navigate and wait for map
    console.log('\n=== SETUP: Navigate and wait for map ===');
    console.log('Navigating to http://localhost:5173/Fantasy-Map-Generator/?seed=ollama-addremove-test&width=1280&height=720');
    await page.goto('http://localhost:5173/Fantasy-Map-Generator/?seed=ollama-addremove-test&width=1280&height=720');
    
    console.log('Waiting for map to load (checking for window.mapId)...');
    await page.waitForFunction(() => window.mapId !== undefined, { timeout: 60000 });
    
    // Additional wait to ensure map is fully rendered
    console.log('Map ID detected, waiting for rendering to complete...');
    await page.waitForTimeout(5000);
    console.log('✅ Map loaded');
    
    // Setup: Remove chat widget overlay
    console.log('\n=== SETUP: Remove chat widget overlay ===');
    await page.evaluate(() => {
      document.getElementById('chat-widget-container')?.remove();
    });
    console.log('✅ Chat widget overlay removed');
    
    // Setup: Auto-accept confirmation dialogs
    console.log('\n=== SETUP: Auto-accept confirmation dialogs ===');
    await page.evaluate(() => {
      window.confirmationDialog = function(opts) { 
        if (opts && typeof opts.onConfirm === 'function') opts.onConfirm(); 
      };
    });
    console.log('✅ Confirmation dialog auto-accept enabled');
    
    // Setup: Open AI chat
    console.log('\n=== SETUP: Open AI Chat ===');
    await page.evaluate(() => window.AiChat.open());
    await page.waitForSelector('#aiChatbot', { state: 'visible', timeout: 5000 });
    console.log('✅ AI Chat panel opened');
    
    // Setup: Configure model
    console.log('\n=== SETUP: Configure Ollama model ===');
    
    // Wait for models to load
    await page.waitForFunction(() => {
      const select = document.getElementById('aiChatModel');
      return select && !select.disabled && select.options.length > 0;
    }, { timeout: 10000 });
    
    // Set model using both dropdown and controller
    await page.evaluate(async () => {
      // Set dropdown
      const modelSelect = document.getElementById('aiChatModel');
      if (modelSelect) {
        modelSelect.value = 'qwen3-coder:latest';
        modelSelect.dispatchEvent(new Event('change'));
      }
      
      // Set via controller
      try {
        const scripts = Array.from(document.querySelectorAll('script[src]'));
        const v = scripts.find(s => s.getAttribute('src')?.includes('@vite/client'));
        const base = v ? v.getAttribute('src').replace('@vite/client', '') : '/';
        const m = await import(base + 'modules/ai-chat-controller.ts');
        m.chatController.setConfig({provider: 'ollama', modelName: 'qwen3-coder:latest'});
      } catch (e) {
        console.log('Controller config error:', e.message);
      }
    });
    
    console.log('✅ Model configured: qwen3-coder:latest with ollama');
    
    // Take initial screenshot
    console.log('\n=== INITIAL STATE ===');
    await page.screenshot({ path: 'test-addremove-0-initial.png', fullPage: true });
    console.log('✅ Initial screenshot saved: test-addremove-0-initial.png');
    
    // Test 1: Count initial burgs
    const test1 = await sendCommand(
      'How many burgs/cities are on this map? Use the listBurgs tool.',
      1,
      'Count initial burgs'
    );
    addTest(1, 'Count initial burgs', test1.success, test1.prompt, test1.response, 
      test1.success ? 'Counted burgs successfully' : 'Failed to count burgs');
    
    // Test 2: Count initial cultures
    const test2 = await sendCommand(
      'List all cultures on this map. Use getEntityList with entityType=cultures.',
      2,
      'List initial cultures'
    );
    addTest(2, 'List initial cultures', test2.success, test2.prompt, test2.response,
      test2.success ? 'Listed cultures successfully' : 'Failed to list cultures');
    
    // Test 3: Add a new city (Crystalhaven)
    console.log('\n--- Getting valid land coordinates for Crystalhaven ---');
    const coord1 = await page.evaluate(() => {
      const p = window.pack;
      let coord = null;
      for (let i = 0; i < p.cells.i.length; i++) {
        if (p.cells.h[i] >= 20 && !p.cells.burg[i]) { 
          coord = {x: Math.round(p.cells.p[i][0]), y: Math.round(p.cells.p[i][1])}; 
          break; 
        }
      }
      return coord;
    });
    console.log(`   Found coordinates: (${coord1.x}, ${coord1.y})`);
    
    const test3 = await sendCommand(
      `Add a new city called Crystalhaven at coordinates (${coord1.x}, ${coord1.y}). Use the addBurg tool with x=${coord1.x}, y=${coord1.y}, name=Crystalhaven.`,
      3,
      'Add city Crystalhaven'
    );
    addTest(3, 'Add city Crystalhaven', test3.success, test3.prompt, test3.response,
      test3.success ? `Added Crystalhaven at (${coord1.x}, ${coord1.y})` : 'Failed to add city');
    
    // Test 4: Verify Crystalhaven was added
    const test4 = await sendCommand(
      'Find the burg named Crystalhaven. Use the findBurg tool with name=Crystalhaven.',
      4,
      'Verify Crystalhaven added'
    );
    
    // Extract burg ID from response
    let crystalhavenId = null;
    if (test4.success && test4.response) {
      const idMatch = test4.response.match(/ID[:\s]+(\d+)/i) || test4.response.match(/\((\d+)\)/);
      if (idMatch) {
        crystalhavenId = parseInt(idMatch[1]);
        console.log(`   Extracted Crystalhaven ID: ${crystalhavenId}`);
      }
    }
    
    addTest(4, 'Verify Crystalhaven added', test4.success, test4.prompt, test4.response,
      test4.success && crystalhavenId ? `Found Crystalhaven with ID ${crystalhavenId}` : 'Failed to find Crystalhaven');
    
    // Test 5: Add a second city (Dragonspire)
    console.log('\n--- Getting valid land coordinates for Dragonspire ---');
    const coord2 = await page.evaluate(() => {
      const p = window.pack;
      let coord2 = null;
      let skip = 0;
      for (let i = 0; i < p.cells.i.length; i++) {
        if (p.cells.h[i] >= 20 && !p.cells.burg[i]) { 
          skip++; 
          if (skip > 100) { 
            coord2 = {x: Math.round(p.cells.p[i][0]), y: Math.round(p.cells.p[i][1])}; 
            break; 
          } 
        }
      }
      return coord2;
    });
    console.log(`   Found coordinates: (${coord2.x}, ${coord2.y})`);
    
    const test5 = await sendCommand(
      `Add a new city called Dragonspire at coordinates (${coord2.x}, ${coord2.y}). Use the addBurg tool with x=${coord2.x}, y=${coord2.y}, name=Dragonspire.`,
      5,
      'Add city Dragonspire'
    );
    addTest(5, 'Add city Dragonspire', test5.success, test5.prompt, test5.response,
      test5.success ? `Added Dragonspire at (${coord2.x}, ${coord2.y})` : 'Failed to add city');
    
    // Test 6: Remove Crystalhaven
    if (crystalhavenId) {
      const test6 = await sendCommand(
        `Remove the burg Crystalhaven (ID: ${crystalhavenId}). Use the removeBurg tool with burgId=${crystalhavenId}.`,
        6,
        'Remove Crystalhaven'
      );
      addTest(6, 'Remove Crystalhaven', test6.success, test6.prompt, test6.response,
        test6.success ? `Removed Crystalhaven (ID ${crystalhavenId})` : 'Failed to remove city');
    } else {
      console.log('\n⚠️  Skipping Test 6: No Crystalhaven ID available');
      addTest(6, 'Remove Crystalhaven', false, 'N/A', 'N/A', 'Skipped - no burg ID from Test 4');
    }
    
    // Test 7: Verify Crystalhaven was removed
    const test7 = await sendCommand(
      'Find the burg named Crystalhaven. Use findBurg with name=Crystalhaven.',
      7,
      'Verify Crystalhaven removed'
    );
    const notFound = test7.response && (test7.response.toLowerCase().includes('not found') || 
                                        test7.response.toLowerCase().includes('no burg') ||
                                        test7.response.toLowerCase().includes('doesn\'t exist'));
    addTest(7, 'Verify Crystalhaven removed', test7.success && notFound, test7.prompt, test7.response,
      notFound ? 'Crystalhaven not found (correctly removed)' : 'Crystalhaven still exists or error');
    
    // Test 8: Rename a culture
    const test8 = await sendCommand(
      'Rename culture 1 to Ancient Dwarven. Use renameCulture with cultureId=1 and newName=Ancient Dwarven.',
      8,
      'Rename culture 1'
    );
    addTest(8, 'Rename culture 1', test8.success, test8.prompt, test8.response,
      test8.success ? 'Renamed culture 1 to Ancient Dwarven' : 'Failed to rename culture');
    
    // Test 9: Verify culture rename
    const test9 = await sendCommand(
      'List all cultures again. Use getEntityList with entityType=cultures.',
      9,
      'Verify culture rename'
    );
    const hasAncientDwarven = test9.response && test9.response.includes('Ancient Dwarven');
    addTest(9, 'Verify culture rename', test9.success && hasAncientDwarven, test9.prompt, test9.response,
      hasAncientDwarven ? 'Culture list shows Ancient Dwarven' : 'Ancient Dwarven not found in list');
    
    // Test 10: Regenerate culture names
    const test10 = await sendCommand(
      'Execute the cultures.regenerateNames action. Use executeAction with action=cultures.regenerateNames.',
      10,
      'Regenerate culture names'
    );
    addTest(10, 'Regenerate culture names', test10.success, test10.prompt, test10.response,
      test10.success ? 'Culture names regenerated' : 'Failed to regenerate names');
    
    // Final summary
    console.log('\n=== TEST SUMMARY ===');
    console.log(`Total tests: ${results.tests.length}`);
    console.log(`Successful: ${results.tests.filter(t => t.success).length}`);
    console.log(`Failed: ${results.tests.filter(t => !t.success).length}`);
    
    if (results.errors.length > 0) {
      console.log('\nErrors encountered:');
      results.errors.forEach(err => console.log(`  - ${err}`));
    }
    
    // Save results to JSON
    writeFileSync('test-ai-chat-addremove-results.json', JSON.stringify(results, null, 2));
    console.log('\n✅ Results saved to test-ai-chat-addremove-results.json');
    
    // Generate summary table
    console.log('\n=== RESULTS TABLE ===');
    console.log('| Test | Name | Status | Details |');
    console.log('|------|------|--------|---------|');
    results.tests.forEach(t => {
      const status = t.success ? '✅' : '❌';
      const details = t.details?.substring(0, 50) || 'N/A';
      console.log(`| ${t.testNum} | ${t.name} | ${status} | ${details} |`);
    });
    
  } catch (error) {
    console.error('\n❌ Test failed with error:', error.message);
    results.success = false;
    results.errors.push(error.message);
    
    // Take error screenshot
    await page.screenshot({ path: 'test-addremove-error.png', fullPage: true });
    console.log('   Error screenshot saved: test-addremove-error.png');
  }
  
  // Wait to see the final result
  console.log('\nWaiting 5 seconds for you to see the result...');
  await page.waitForTimeout(5000);
  
  await browser.close();
  console.log('\n✅ Test complete');
})();
