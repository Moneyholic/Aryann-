import express from "express";
import { createServer as createViteServer } from "vite";
import { WebSocketServer, WebSocket } from "ws";
import http from "http";
import puppeteer from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";

// Add stealth plugin and use defaults (all evasion techniques)
puppeteer.use(StealthPlugin());

let globalBrowserInstance: any = null;
let globalActivePage: any = null;
let currentAssetFilter: string = '';
const activeWsConnections: Set<WebSocket> = new Set();

const broadcastLog = (message: string, type: 'info' | 'error' | 'success' | 'data' = 'info') => {
  const payload = JSON.stringify({ type: 'log', level: type, message });
  activeWsConnections.forEach(ws => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  });
};

const broadcastData = (data: any) => {
  const payload = JSON.stringify({ type: 'market_data', data });
  activeWsConnections.forEach(ws => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  });
};

const broadcastScreenshot = (screenshotBase64: string) => {
  const payload = JSON.stringify({ type: 'debug_screenshot', data: `data:image/jpeg;base64,${screenshotBase64}` });
  activeWsConnections.forEach(ws => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  });
};

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const PORT = 3000;

  // Initialize WebSocket server instance
  const wss = new WebSocketServer({ server });

  // API routes FIRST
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // WebSocket connection handler
  wss.on("connection", (ws: WebSocket) => {
    console.log("Frontend connected to backend WebSocket");
    activeWsConnections.add(ws);

    ws.on("message", async (message: string) => {
      try {
        const parsed = JSON.parse(message);
        
        if (parsed.action === "start_stream") {
          const { email, password, asset, cookie } = parsed;
          
          if (globalBrowserInstance && globalActivePage) {
            if (currentAssetFilter !== asset) {
              currentAssetFilter = asset;
              broadcastLog(`Browser already running. Switching asset filter to ${currentAssetFilter}`, "info");
              // We could try to automate clicking the asset dropdown here, 
              // but for now we just update the filter and let the user know.
              // If the user wants to change the asset, they might need to do it manually via the debug view,
              // or we can try to find the asset selector and click it.
              try {
                broadcastLog(`Attempting to select asset ${asset} in the browser...`, "info");
                // Click the asset selector (usually at the top left)
                await globalActivePage.evaluate(() => {
                  // Find the asset selector button (this is a heuristic, might need adjustment)
                  const buttons = Array.from(document.querySelectorAll('button'));
                  const assetBtn = buttons.find(b => b.textContent && b.textContent.includes('%')); // Usually has payout %
                  if (assetBtn) (assetBtn as HTMLElement).click();
                });
                await new Promise(r => setTimeout(r, 1000));
                
                // Type the asset name
                await globalActivePage.keyboard.type(asset.replace('_', ' '));
                await new Promise(r => setTimeout(r, 1000));
                
                // Click the first result
                await globalActivePage.evaluate(() => {
                  const items = Array.from(document.querySelectorAll('[role="button"], .asset-item, li'));
                  // Just click the first likely candidate after typing
                  if (items.length > 0) {
                    (items[0] as HTMLElement).click();
                  }
                });
                broadcastLog(`Asset selection attempted.`, "success");
              } catch (e: any) {
                broadcastLog(`Failed to automate asset selection: ${e.message}`, "error");
              }
            } else {
              broadcastLog("Browser already running with this asset. Attached to existing session.", "info");
            }
            return;
          }

          currentAssetFilter = asset;
          broadcastLog("Received start request. Initializing headless browser...", "info");
          
          try {
            broadcastLog("Launching Puppeteer with Stealth Plugin...", "info");
            globalBrowserInstance = await puppeteer.launch({
              headless: true,
              args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--window-size=1280,800',
                '--disable-blink-features=AutomationControlled'
              ]
            });

            const page = await globalBrowserInstance.newPage();
            globalActivePage = page;
            broadcastLog("Browser launched successfully. Setting up interception...", "success");

            // Set a realistic User-Agent to prevent basic blocks
            await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36');

            // Set viewport
            await page.setViewport({ width: 1280, height: 800 });

            // We can intercept WebSocket frames using Chrome DevTools Protocol (CDP)
            // Attach to all targets to catch Web Workers
            const client = await page.target().createCDPSession();
            await client.send('Target.setAutoAttach', {
              autoAttach: true,
              waitForDebuggerOnStart: false,
              flatten: true
            });

            let frameCounter = 0;
            
            // Listen for attached targets and enable Network on them
            client.on('Target.attachedToTarget', async (event: any) => {
              const targetId = event.targetInfo.targetId;
              const sessionId = event.sessionId;
              
              try {
                // Send Network.enable to the attached target
                await client.send('Network.enable', {}, sessionId);
              } catch (e) {}
            });

            // Enable Network on the main browser target as well
            await client.send('Network.enable');

            client.on('Network.webSocketFrameReceived', ({ response }: any) => {
              const payload = response.payloadData;
              if (typeof payload === 'string') {
                if (payload.includes(currentAssetFilter)) {
                  broadcastData(payload);
                } else {
                  // Log all other frames, truncated to avoid flooding
                  broadcastLog(`WS [Main]: ${payload.substring(0, 150)}${payload.length > 150 ? '...' : ''}`, "info");
                }
              } else {
                broadcastLog(`WS [Main]: Received binary data of length ${payload.length || 'unknown'}`, "info");
              }
            });

            // Handle frames from attached targets (like Web Workers)
            client.on('Target.receivedMessageFromTarget', (event: any) => {
              try {
                const message = JSON.parse(event.message);
                if (message.method === 'Network.webSocketFrameReceived') {
                  const payload = message.params.response.payloadData;
                  if (typeof payload === 'string') {
                    if (payload.includes(currentAssetFilter)) {
                      broadcastData(payload);
                    } else {
                      broadcastLog(`WS [Worker]: ${payload.substring(0, 150)}${payload.length > 150 ? '...' : ''}`, "info");
                    }
                  } else {
                    broadcastLog(`WS [Worker]: Received binary data`, "info");
                  }
                } else if (message.method === 'Network.webSocketCreated') {
                  if (message.params.url.includes('olymptrade.com')) {
                    broadcastLog(`WebSocket connection established (Worker).`, "success");
                  }
                }
              } catch (e) {}
            });

            client.on('Network.webSocketCreated', ({ url }: any) => {
              if (url.includes('olymptrade.com')) {
                broadcastLog(`WebSocket connection established with Olymp Trade.`, "success");
              }
            });

            client.on('Network.webSocketClosed', () => {
              broadcastLog("Olymp Trade WebSocket closed.", "error");
            });

            broadcastLog("Navigating to Olymp Trade platform...", "info");
            // Use domcontentloaded instead of networkidle2 because WebSockets keep the network busy
            await page.goto('https://olymptrade.com/platform', { waitUntil: 'domcontentloaded', timeout: 60000 });
            
            broadcastLog("Page loaded. Waiting for React to mount the UI...", "info");
            // Wait for the body to exist and give the SPA time to render
            await page.waitForSelector('body', { timeout: 10000 }).catch(() => {});
            await new Promise(resolve => setTimeout(resolve, 5000)); // 5 second hard wait for rendering

            const currentUrl = page.url();
            broadcastLog(`Current URL after load: ${currentUrl}`, "info");

            if (cookie) {
              broadcastLog("Session cookie provided. Injecting to bypass Captcha...", "info");
              try {
                const cookiePairs = cookie.split(';');
                const cookiesToSet = cookiePairs.map((pair: string) => {
                  const [name, ...rest] = pair.split('=');
                  return {
                    name: name.trim(),
                    value: rest.join('=').trim(),
                    domain: '.olymptrade.com'
                  };
                }).filter((c: any) => c.name);
                
                if (cookiesToSet.length > 0) {
                  await page.setCookie(...cookiesToSet);
                  broadcastLog("Cookies injected successfully. Navigating to platform...", "success");
                  await page.goto('https://olymptrade.com/platform', { waitUntil: 'domcontentloaded', timeout: 60000 });
                  await new Promise(resolve => setTimeout(resolve, 5000));
                  broadcastLog("Platform loaded with injected session.", "success");
                } else {
                  broadcastLog("Provided cookie string was invalid or empty.", "error");
                }
              } catch (e: any) {
                broadcastLog(`Failed to inject cookies: ${e.message}`, "error");
              }
            } else if (email && password) {
              // Basic login automation attempt
              try {
                broadcastLog("Waiting for login fields to appear...", "info");
                
                // First, try to click the "Log in" button to ensure we are on the login form, not registration
                const clickedLoginTab = await page.evaluate(() => {
                  const elements = Array.from(document.querySelectorAll('button, a, div'));
                  const loginEl = elements.find(el => {
                    const text = el.textContent?.toLowerCase().trim();
                    return text === 'log in' || text === 'login' || text === 'sign in';
                  });
                  if (loginEl) {
                    (loginEl as HTMLElement).click();
                    return true;
                  }
                  return false;
                });
                
                if (clickedLoginTab) {
                  broadcastLog("Clicked a login button/tab. Waiting for form...", "info");
                  await new Promise(resolve => setTimeout(resolve, 2000));
                }

                const emailSelector = 'input[type="email"], input[name="email"], input[placeholder*="email" i], input[placeholder*="E-mail" i]';
                
                let emailInput = await page.$(emailSelector);
                
                if (!emailInput) {
                  broadcastLog("Email input not immediately visible. Looking for a 'Login' button to click...", "info");
                  const clicked = await page.evaluate(() => {
                    const elements = Array.from(document.querySelectorAll('button, a, div'));
                    const loginEl = elements.find(el => {
                      const text = el.textContent?.toLowerCase().trim();
                      return text === 'log in' || text === 'login' || text === 'sign in';
                    });
                    if (loginEl) {
                      (loginEl as HTMLElement).click();
                      return true;
                    }
                    return false;
                  });
                  
                  if (clicked) {
                    broadcastLog("Clicked a login button. Waiting for form...", "info");
                    await page.waitForSelector(emailSelector, { timeout: 10000 }).catch(() => {});
                    emailInput = await page.$(emailSelector);
                  }
                }
                
                if (emailInput) {
                  broadcastLog("Found login form. Injecting credentials...", "info");
                  await emailInput.type(email, { delay: 50 });
                  
                  const passwordInput = await page.$('input[type="password"], input[name="password"]');
                  if (passwordInput) {
                    await passwordInput.type(password, { delay: 50 });
                  }

                  // Press Enter to submit
                  await page.keyboard.press('Enter');
                  broadcastLog("Credentials submitted. Waiting for authentication...", "info");
                  broadcastLog("If a CAPTCHA appears, please use the Browser tab to solve it manually.", "info");
                  
                  // Wait a bit for login to process
                  await new Promise(resolve => setTimeout(resolve, 10000));
                  broadcastLog("Authentication phase complete. Taking a screenshot of the current state...", "info");
                  
                  try {
                    const screenshot = await page.screenshot({ encoding: 'base64' });
                    broadcastScreenshot(screenshot);
                  } catch (ssErr) {
                    broadcastLog("Failed to take screenshot.", "error");
                  }
                  
                  broadcastLog("Waiting for WebSocket data...", "success");
                } else {
                  throw new Error("Could not find email input or login button on the page.");
                }
              } catch (loginErr: any) {
                broadcastLog(`Login automation error: ${loginErr.message}`, "error");
                broadcastLog("Taking a screenshot of what the bot sees...", "info");
                try {
                  const screenshot = await page.screenshot({ encoding: 'base64' });
                  broadcastScreenshot(screenshot);
                } catch (ssErr) {
                  broadcastLog("Failed to take screenshot.", "error");
                }
              }
            } else {
               broadcastLog("No credentials or cookies provided. Waiting for WebSocket data as guest...", "info");
            }

            // Set up a periodic screenshot interval so we can monitor the bot's state
            const screenshotInterval = setInterval(async () => {
              if (globalBrowserInstance && globalActivePage && !globalActivePage.isClosed()) {
                try {
                  const screenshot = await globalActivePage.screenshot({ encoding: 'base64', quality: 50, type: 'jpeg' });
                  broadcastScreenshot(screenshot);
                } catch (e) {
                  // Ignore screenshot errors on interval
                }
              } else {
                clearInterval(screenshotInterval);
              }
            }, 10000); // Every 10 seconds

          } catch (error: any) {
            broadcastLog(`Browser Error: ${error.message}`, "error");
            console.error(error);
          }
        } else if (parsed.action === "browser_click") {
          if (globalActivePage && !globalActivePage.isClosed()) {
            try {
              const { x, y } = parsed;
              const viewport = globalActivePage.viewport();
              if (viewport) {
                const clickX = (x / 100) * viewport.width;
                const clickY = (y / 100) * viewport.height;
                await globalActivePage.mouse.click(clickX, clickY);
                
                // Immediately send a new screenshot after click
                setTimeout(async () => {
                  try {
                    const screenshot = await globalActivePage.screenshot({ encoding: 'base64', quality: 50, type: 'jpeg' });
                    broadcastScreenshot(screenshot);
                  } catch (e) {}
                }, 1000);
              }
            } catch (e: any) {
              broadcastLog(`Click error: ${e.message}`, "error");
            }
          }
        } else if (parsed.action === "browser_type") {
          if (globalActivePage && !globalActivePage.isClosed()) {
            try {
              const { text } = parsed;
              if (text === '\n') {
                await globalActivePage.keyboard.press('Enter');
              } else {
                await globalActivePage.keyboard.type(text, { delay: 50 });
              }
              
              // Immediately send a new screenshot after typing
              setTimeout(async () => {
                try {
                  const screenshot = await globalActivePage.screenshot({ encoding: 'base64', quality: 50, type: 'jpeg' });
                  broadcastScreenshot(screenshot);
                } catch (e) {}
              }, 500);
            } catch (e: any) {
              broadcastLog(`Type error: ${e.message}`, "error");
            }
          }
        } else if (parsed.action === "request_screenshot") {
          if (globalActivePage && !globalActivePage.isClosed()) {
            try {
              const screenshot = await globalActivePage.screenshot({ encoding: 'base64', quality: 50, type: 'jpeg' });
              broadcastScreenshot(screenshot);
            } catch (e: any) {}
          }
        } else if (parsed.action === "ping") {
          ws.send(JSON.stringify({ type: 'pong' }));
        } else if (parsed.action === "stop_stream") {
          if (globalBrowserInstance) {
            broadcastLog("Stopping stream and closing browser...", "info");
            await globalBrowserInstance.close();
            globalBrowserInstance = null;
            globalActivePage = null;
            broadcastLog("Browser closed.", "success");
          }
        }
      } catch (e) {
        console.error("Error processing message:", e);
      }
    });

    ws.on("close", async () => {
      console.log("Frontend disconnected");
      activeWsConnections.delete(ws);
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
