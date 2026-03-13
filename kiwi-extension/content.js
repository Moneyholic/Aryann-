// Connect to the Web App's WebSocket server
// We use the shared app URL so it works from your phone's browser
const WS_URL = "wss://ais-dev-7jxqizozuusdkzoh6hr5en-505289623454.asia-southeast1.run.app";
let ws = null;
let role = null; // 'SCOUT' or 'SNIPER'

function connectWebSocket() {
  ws = new WebSocket(WS_URL);
  
  ws.onopen = () => {
    console.log("Connected to Jarvis Web App");
    if (role) {
      ws.send(JSON.stringify({ action: `REGISTER_${role}` }));
    }
  };

  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data);
      if (msg.action === 'EXECUTE_TRADE' && role === 'SNIPER') {
        console.log("RECEIVED TRADE COMMAND:", msg.direction);
        clickTradeButton(msg.direction);
      }
    } catch (e) {
      console.error(e);
    }
  };

  ws.onclose = () => {
    console.log("Disconnected. Reconnecting in 2s...");
    setTimeout(connectWebSocket, 2000);
  };
}

connectWebSocket();

// --- UI Injection ---
const container = document.createElement('div');
container.style.position = 'fixed';
container.style.bottom = '20px'; // Fixed to bottom right!
container.style.right = '20px';
container.style.zIndex = '999999';
container.style.background = '#1e1e2f';
container.style.border = '2px solid #2B2B43';
container.style.padding = '15px';
container.style.borderRadius = '10px';
container.style.color = 'white';
container.style.fontFamily = 'monospace';
container.style.boxShadow = '0 0 20px rgba(0,0,0,0.8)';

const title = document.createElement('div');
title.innerText = 'JARVIS BRIDGE';
title.style.fontWeight = 'bold';
title.style.marginBottom = '10px';
title.style.textAlign = 'center';
container.appendChild(title);

const scoutBtn = document.createElement('button');
scoutBtn.innerText = 'Set as SCOUT (Tab 1)';
scoutBtn.style.display = 'block';
scoutBtn.style.width = '100%';
scoutBtn.style.padding = '8px';
scoutBtn.style.marginBottom = '5px';
scoutBtn.style.background = '#2563eb';
scoutBtn.style.color = 'white';
scoutBtn.style.border = 'none';
scoutBtn.style.borderRadius = '5px';
scoutBtn.style.cursor = 'pointer';

const sniperBtn = document.createElement('button');
sniperBtn.innerText = 'Set as SNIPER (Tab 3)';
sniperBtn.style.display = 'block';
sniperBtn.style.width = '100%';
sniperBtn.style.padding = '8px';
sniperBtn.style.background = '#dc2626';
sniperBtn.style.color = 'white';
sniperBtn.style.border = 'none';
sniperBtn.style.borderRadius = '5px';
sniperBtn.style.cursor = 'pointer';

scoutBtn.onclick = () => {
  role = 'SCOUT';
  scoutBtn.style.background = '#16a34a';
  scoutBtn.innerText = 'SCOUT ACTIVE';
  sniperBtn.style.display = 'none';
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ action: 'REGISTER_SCOUT' }));
  }
  startScout();
};

sniperBtn.onclick = () => {
  role = 'SNIPER';
  sniperBtn.style.background = '#16a34a';
  sniperBtn.innerText = 'SNIPER ACTIVE';
  scoutBtn.style.display = 'none';
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ action: 'REGISTER_SNIPER' }));
  }
};

container.appendChild(scoutBtn);
container.appendChild(sniperBtn);
document.body.appendChild(container);

// --- Scout Logic ---
function startScout() {
  setInterval(() => {
    // Mock price extraction for now. In reality, you'd use querySelector to find the price element on Olymp Trade.
    // Example: const priceEl = document.querySelector('.price-class');
    const mockPrice = 65000 + (Math.random() - 0.5) * 100;
    
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        action: 'MARKET_DATA',
        price: mockPrice,
        timestamp: Date.now()
      }));
    }
  }, 1000);
}

// --- Sniper Logic ---
function clickTradeButton(direction) {
  // You will need to inspect Olymp Trade to get the exact class names of the Up/Down buttons
  const upButtonSelector = 'button.up-button-class'; // REPLACE THIS
  const downButtonSelector = 'button.down-button-class'; // REPLACE THIS

  if (direction === 'UP') {
    const btn = document.querySelector(upButtonSelector);
    if (btn) btn.click();
    else console.log("UP button not found! Update the selector in content.js");
  } else {
    const btn = document.querySelector(downButtonSelector);
    if (btn) btn.click();
    else console.log("DOWN button not found! Update the selector in content.js");
  }
}
