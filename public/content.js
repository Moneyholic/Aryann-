// The Scout and Sniper (Content Script)

let isScout = false;
let isSniper = false;
let scoutInterval = null;

// Inject UI
function injectUI() {
  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.top = '10px';
  container.style.right = '10px';
  container.style.zIndex = '999999';
  container.style.background = 'rgba(0, 0, 0, 0.8)';
  container.style.color = '#00ff00';
  container.style.padding = '10px';
  container.style.borderRadius = '8px';
  container.style.fontFamily = 'monospace';
  container.style.border = '1px solid #00ff00';
  container.style.boxShadow = '0 0 10px #00ff00';
  container.style.display = 'flex';
  container.style.flexDirection = 'column';
  container.style.gap = '5px';

  const title = document.createElement('div');
  title.innerText = 'JARVIS PROTOCOL';
  title.style.fontWeight = 'bold';
  title.style.textAlign = 'center';
  title.style.marginBottom = '5px';
  container.appendChild(title);

  const scoutBtn = document.createElement('button');
  scoutBtn.innerText = 'Set as SCOUT (Tab 1)';
  scoutBtn.style.background = '#333';
  scoutBtn.style.color = '#fff';
  scoutBtn.style.border = '1px solid #555';
  scoutBtn.style.padding = '5px';
  scoutBtn.style.cursor = 'pointer';
  
  const sniperBtn = document.createElement('button');
  sniperBtn.innerText = 'Set as SNIPER (Tab 3)';
  sniperBtn.style.background = '#333';
  sniperBtn.style.color = '#fff';
  sniperBtn.style.border = '1px solid #555';
  sniperBtn.style.padding = '5px';
  sniperBtn.style.cursor = 'pointer';

  const status = document.createElement('div');
  status.innerText = 'Status: Idle';
  status.style.fontSize = '10px';
  status.style.marginTop = '5px';

  scoutBtn.onclick = () => {
    isScout = true;
    isSniper = false;
    scoutBtn.style.background = '#00ff00';
    scoutBtn.style.color = '#000';
    sniperBtn.style.background = '#333';
    sniperBtn.style.color = '#fff';
    status.innerText = 'Status: SCOUT ACTIVE';
    startScout();
  };

  sniperBtn.onclick = () => {
    isSniper = true;
    isScout = false;
    sniperBtn.style.background = '#ff0000';
    sniperBtn.style.color = '#fff';
    scoutBtn.style.background = '#333';
    scoutBtn.style.color = '#fff';
    status.innerText = 'Status: SNIPER ARMED';
    startSniper();
  };

  container.appendChild(scoutBtn);
  container.appendChild(sniperBtn);
  container.appendChild(status);
  document.body.appendChild(container);
}

// Scout Logic
function startScout() {
  chrome.runtime.sendMessage({ action: 'REGISTER_SCOUT' });
  
  if (scoutInterval) clearInterval(scoutInterval);
  
  // Create a dummy price generator for now, but in reality, it would read the DOM.
  // Since Olymp Trade obfuscates the DOM, we'll simulate the price reading for the prototype.
  let currentPrice = 65000;
  
  scoutInterval = setInterval(() => {
    // Simulate price fluctuation
    const change = (Math.random() - 0.5) * 10;
    currentPrice += change;
    
    // Send to Radio Tower
    chrome.runtime.sendMessage({
      action: 'MARKET_DATA',
      asset: 'Bitcoin OTC',
      price: currentPrice,
      timestamp: Date.now()
    }).catch(() => {}); // Ignore errors if dashboard is closed
  }, 1000); // 1-second interval
}

// Sniper Logic
function startSniper() {
  chrome.runtime.sendMessage({ action: 'REGISTER_SNIPER' });
}

// Listen for signals from the Radio Tower
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (isSniper) {
    if (message.action === 'PING_SNIPER') {
      sendResponse({ status: 'ok' });
    } 
    else if (message.action === 'EXECUTE_TRADE') {
      console.log('SNIPER RECEIVED SIGNAL:', message.direction);
      
      // Simulate Human Touch on the Buy/Sell buttons
      const direction = message.direction.toLowerCase(); // 'up' or 'down'
      
      // Find the button (Olymp Trade uses specific classes, but we'll use a generic selector for the prototype)
      // In reality, you'd inspect the exact class of the Up/Down buttons.
      const buttons = Array.from(document.querySelectorAll('button, div[role="button"]'));
      let targetBtn = null;
      
      if (direction === 'up') {
        targetBtn = buttons.find(b => b.textContent.toLowerCase().includes('up') || b.style.backgroundColor === 'rgb(0, 190, 10)'); // Green button
      } else {
        targetBtn = buttons.find(b => b.textContent.toLowerCase().includes('down') || b.style.backgroundColor === 'rgb(255, 98, 0)'); // Red button
      }

      if (targetBtn) {
        // Human Touch Simulator
        const rect = targetBtn.getBoundingClientRect();
        const x = rect.left + (rect.width / 2);
        const y = rect.top + (rect.height / 2);

        const touchStart = new PointerEvent('pointerdown', { clientX: x, clientY: y, bubbles: true, isPrimary: true });
        const mouseDown = new MouseEvent('mousedown', { clientX: x, clientY: y, bubbles: true });
        const mouseUp = new MouseEvent('mouseup', { clientX: x, clientY: y, bubbles: true });
        const touchEnd = new PointerEvent('pointerup', { clientX: x, clientY: y, bubbles: true, isPrimary: true });
        const click = new MouseEvent('click', { clientX: x, clientY: y, bubbles: true });

        targetBtn.dispatchEvent(touchStart);
        targetBtn.dispatchEvent(mouseDown);
        setTimeout(() => {
          targetBtn.dispatchEvent(mouseUp);
          targetBtn.dispatchEvent(touchEnd);
          targetBtn.dispatchEvent(click);
          console.log('SNIPER FIRED:', direction);
        }, 50); // 50ms human tap duration
      } else {
        console.error('Sniper could not find the ' + direction + ' button!');
      }
    }
  }
  return true;
});

// Initialize
setTimeout(injectUI, 2000);
