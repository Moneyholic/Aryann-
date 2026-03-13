// The Radio Tower (Background Service Worker)

let scoutTabId = null;
let sniperTabId = null;
let dashboardTabId = null;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // 1. Registration
  if (message.action === 'REGISTER_SCOUT') {
    scoutTabId = sender.tab.id;
    console.log('Scout registered:', scoutTabId);
    sendResponse({ status: 'ok' });
  } 
  else if (message.action === 'REGISTER_SNIPER') {
    sniperTabId = sender.tab.id;
    console.log('Sniper registered:', sniperTabId);
    sendResponse({ status: 'ok' });
  }
  else if (message.action === 'REGISTER_DASHBOARD') {
    dashboardTabId = sender.tab ? sender.tab.id : null;
    console.log('Dashboard registered:', dashboardTabId);
    sendResponse({ status: 'ok' });
  }

  // 2. Data Flow (Scout -> Dashboard)
  else if (message.action === 'MARKET_DATA') {
    if (dashboardTabId) {
      chrome.tabs.sendMessage(dashboardTabId, message).catch(() => {});
    }
    // Also broadcast to popup if open
    chrome.runtime.sendMessage(message).catch(() => {});
  }

  // 3. Signal Flow (Dashboard -> Sniper)
  else if (message.action === 'EXECUTE_TRADE') {
    if (sniperTabId) {
      chrome.tabs.sendMessage(sniperTabId, message).catch(() => {});
    } else {
      console.error('Sniper not registered!');
    }
  }

  // 4. Test Connection (Dashboard -> Sniper -> Dashboard)
  else if (message.action === 'TEST_CONNECTION') {
    if (sniperTabId) {
      chrome.tabs.sendMessage(sniperTabId, { action: 'PING_SNIPER' }, (response) => {
        if (chrome.runtime.lastError || !response) {
          sendResponse({ status: 'error', message: 'Sniper not responding' });
        } else {
          sendResponse({ status: 'ok', message: 'Sniper Armed and Ready' });
        }
      });
      return true; // Keep channel open for async response
    } else {
      sendResponse({ status: 'error', message: 'Sniper not found' });
    }
  }

  return true;
});

// Keep-alive pulse for Android/Kiwi
setInterval(() => {
  console.log("Heartbeat pulse to keep service worker alive");
}, 20000);
