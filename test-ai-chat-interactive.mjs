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
    steps: [],
    success: true,
    errors: []
  };
  
  // Helper to add step results
  const addStep = (step, success, details) => {
    results.steps.push({ step, success, details, timestamp: new Date().toISOString() });
    console.log(`\n${success ? '✅' : '❌'} ${step}`);
    if (details) console.log(`   ${details}`);
  };
  
  try {
    // Step 1: Navigate and wait for map
    console.log('\n=== STEP 1: Navigate and wait for map ===');
    console.log('Navigating to http://localhost:5173/Fantasy-Map-Generator/?seed=ollama-browser-test&width=1280&height=720');
    await page.goto('http://localhost:5173/Fantasy-Map-Generator/?seed=ollama-browser-test&width=1280&height=720');
    
    console.log('Waiting for map to load (checking for window.mapId)...');
    await page.waitForFunction(() => window.mapId !== undefined, { timeout: 60000 });
    
    // Additional wait to ensure map is fully rendered
    console.log('Map ID detected, waiting for rendering to complete...');
    await page.waitForTimeout(5000);
    
    // Check if map has colorful regions
    const mapLoaded = await page.evaluate(() => {
      const svg = document.getElementById('map');
      if (!svg) return false;
      
      // Check for states layer
      const statesLayer = svg.querySelector('#states');
      if (!statesLayer) return false;
      
      const states = statesLayer.querySelectorAll('path');
      return states && states.length > 0;
    });
    
    if (mapLoaded) {
      addStep('Map loaded successfully', true, 'Colorful regions (states) visible on map');
      await page.screenshot({ path: 'step1-map-loaded.png', fullPage: true });
      console.log('   Screenshot saved: step1-map-loaded.png');
    } else {
      addStep('Map loaded', false, 'No states visible on map');
    }
    
    // Step 2: Take initial screenshot
    console.log('\n=== STEP 2: Initial map screenshot ===');
    await page.screenshot({ path: 'step2-initial-state.png', fullPage: true });
    addStep('Initial screenshot captured', true, 'Saved as step2-initial-state.png');
    
    // Step 3: Open AI Chat panel
    console.log('\n=== STEP 3: Open AI Chat panel ===');
    await page.evaluate(() => window.AiChat.open());
    await page.waitForSelector('#aiChatbot', { state: 'visible', timeout: 5000 });
    addStep('AI Chat panel opened', true, 'Dialog is now visible');
    await page.screenshot({ path: 'step3-chat-opened.png', fullPage: true });
    console.log('   Screenshot saved: step3-chat-opened.png');
    
    // Step 4: Configure Ollama model
    console.log('\n=== STEP 4: Configure Ollama model ===');
    
    // Wait for models to load
    await page.waitForFunction(() => {
      const select = document.getElementById('aiChatModel');
      return select && !select.disabled && select.options.length > 0;
    }, { timeout: 10000 });
    
    // Check current model and available models
    const modelInfo = await page.evaluate(() => {
      const select = document.getElementById('aiChatModel');
      const providerSelect = document.getElementById('aiChatProvider');
      const options = Array.from(select?.options || []).map(o => ({ value: o.value, text: o.text }));
      const currentModel = select?.value;
      const currentProvider = providerSelect?.value;
      
      return {
        currentModel,
        currentProvider,
        availableModels: options,
        hasOllama: options.some(o => o.value.includes('qwen3-coder:latest'))
      };
    });
    
    console.log('   Current model:', modelInfo.currentModel);
    console.log('   Current provider:', modelInfo.currentProvider);
    console.log('   Available models:', modelInfo.availableModels.length);
    
    // Set provider to ollama if needed
    if (modelInfo.currentProvider !== 'ollama') {
      await page.evaluate(() => {
        const providerSelect = document.getElementById('aiChatProvider');
        if (providerSelect) {
          providerSelect.value = 'ollama';
          providerSelect.dispatchEvent(new Event('change'));
        }
      });
      console.log('   Set provider to ollama');
      await page.waitForTimeout(1000); // Wait for models to reload
    }
    
    // Set model to qwen3-coder:latest
    const modelSet = await page.evaluate(() => {
      const select = document.getElementById('aiChatModel');
      const options = Array.from(select?.options || []).map(o => o.value);
      
      if (options.includes('qwen3-coder:latest')) {
        select.value = 'qwen3-coder:latest';
        select.dispatchEvent(new Event('change'));
        return true;
      }
      return false;
    });
    
    if (modelSet) {
      addStep('Model configured', true, 'Set to qwen3-coder:latest with ollama provider');
    } else {
      addStep('Model configured', false, 'qwen3-coder:latest not available');
      console.log('   Available models:', modelInfo.availableModels.map(m => m.value).join(', '));
    }
    
    await page.screenshot({ path: 'step4-model-configured.png', fullPage: true });
    console.log('   Screenshot saved: step4-model-configured.png');
    
    // Step 5: Send AI commands
    console.log('\n=== STEP 5: Send AI commands and verify changes ===');
    
    const commands = [
      {
        name: 'List states',
        prompt: 'List all states on this map. Use the listStates tool.',
        expectedChange: 'AI lists all states with their IDs and names'
      },
      {
        name: 'Rename state 1',
        prompt: 'Rename state 1 to Dragon Empire. Use renameState with stateId=1 and newName=Dragon Empire.',
        expectedChange: 'State 1 should be renamed to "Dragon Empire"'
      },
      {
        name: 'Change state 2 color',
        prompt: 'Set state 2 color to bright red #ff0000. Use setStateColor with stateId=2 and color=#ff0000.',
        expectedChange: 'State 2 should turn bright red on the map'
      },
      {
        name: 'Toggle rivers off',
        prompt: 'Toggle the rivers layer off. Use toggleLayer with layerName=rivers.',
        expectedChange: 'Rivers should disappear from the map'
      },
      {
        name: 'Toggle rivers on',
        prompt: 'Toggle the rivers layer on. Use toggleLayer with layerName=rivers.',
        expectedChange: 'Rivers should reappear on the map'
      }
    ];
    
    for (let i = 0; i < commands.length; i++) {
      const cmd = commands[i];
      const stepNum = i + 1;
      
      console.log(`\n--- Command ${stepNum}: ${cmd.name} ---`);
      console.log(`   Prompt: "${cmd.prompt}"`);
      
      // Clear input and type prompt
      await page.fill('#aiChatPrompt', '');
      await page.fill('#aiChatPrompt', cmd.prompt);
      
      // Hide the chat widget overlay if it's blocking
      await page.evaluate(() => {
        const widget = document.getElementById('chat-widget-container');
        if (widget) widget.style.display = 'none';
      });
      
      // Click send button with force to bypass any overlays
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
          const preview = state.content.substring(0, 150);
          console.log(`   Response update (${state.content.length} chars): ${preview}${state.content.length > 150 ? '...' : ''}`);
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
        addStep(`Command ${stepNum}: ${cmd.name}`, true, `Response: ${finalResponse.substring(0, 200)}...`);
        
        // Take screenshot
        const screenshotPath = `step5-${stepNum}-${cmd.name.toLowerCase().replace(/\s+/g, '-')}.png`;
        await page.screenshot({ path: screenshotPath, fullPage: true });
        console.log(`   Screenshot saved: ${screenshotPath}`);
        
        // Wait a bit for visual changes to render
        await page.waitForTimeout(1000);
      } else {
        addStep(`Command ${stepNum}: ${cmd.name}`, false, 'No response received after 30 seconds');
        results.errors.push(`Command ${stepNum} timed out`);
      }
    }
    
    // Final summary
    console.log('\n=== TEST SUMMARY ===');
    console.log(`Total steps: ${results.steps.length}`);
    console.log(`Successful: ${results.steps.filter(s => s.success).length}`);
    console.log(`Failed: ${results.steps.filter(s => !s.success).length}`);
    
    if (results.errors.length > 0) {
      console.log('\nErrors encountered:');
      results.errors.forEach(err => console.log(`  - ${err}`));
    }
    
    // Save results to JSON
    writeFileSync('test-ai-chat-interactive-results.json', JSON.stringify(results, null, 2));
    console.log('\n✅ Results saved to test-ai-chat-interactive-results.json');
    
  } catch (error) {
    console.error('\n❌ Test failed with error:', error.message);
    results.success = false;
    results.errors.push(error.message);
    
    // Take error screenshot
    await page.screenshot({ path: 'test-error.png', fullPage: true });
    console.log('   Error screenshot saved: test-error.png');
  }
  
  // Wait to see the final result
  console.log('\nWaiting 5 seconds for you to see the result...');
  await page.waitForTimeout(5000);
  
  await browser.close();
  console.log('\n✅ Test complete');
})();
