import express from "express";
import { createServer as createViteServer } from "vite";
import { WebSocketServer, WebSocket } from "ws";
import http from "http";
import path from "path";

async function startServer() {
  const app = express();
  const PORT = 3000;
  const server = http.createServer(app);
  
  // Create the WebSocket "Phone Line"
  const wss = new WebSocketServer({ server });

  let dashboardWs: WebSocket | null = null;
  let scoutWs: WebSocket | null = null;
  let sniperWs: WebSocket | null = null;

  wss.on("connection", (ws) => {
    ws.on("message", (message) => {
      try {
        const data = JSON.parse(message.toString());
        
        if (data.action === "REGISTER_DASHBOARD") {
          dashboardWs = ws;
          console.log("Dashboard (Tab 2) connected!");
          ws.send(JSON.stringify({ status: "ok", message: "Dashboard connected" }));
        } 
        else if (data.action === "REGISTER_SCOUT") {
          scoutWs = ws;
          console.log("Scout (Tab 1) connected!");
        } 
        else if (data.action === "REGISTER_SNIPER") {
          sniperWs = ws;
          console.log("Sniper (Tab 3) connected!");
        } 
        else if (data.action === "MARKET_DATA") {
          // Scout sends price -> Forward to Dashboard
          if (dashboardWs && dashboardWs.readyState === WebSocket.OPEN) {
            dashboardWs.send(JSON.stringify(data));
          }
        } 
        else if (data.action === "TEST_CONNECTION") {
          // Dashboard asks if Sniper is alive
          if (sniperWs && sniperWs.readyState === WebSocket.OPEN) {
            if (dashboardWs) dashboardWs.send(JSON.stringify({ action: "TEST_RESULT", status: "ok" }));
          } else {
            if (dashboardWs) dashboardWs.send(JSON.stringify({ action: "TEST_RESULT", status: "error" }));
          }
        } 
        else if (data.action === "EXECUTE_TRADE") {
          // Dashboard says Trade -> Forward to Sniper
          if (sniperWs && sniperWs.readyState === WebSocket.OPEN) {
            sniperWs.send(JSON.stringify(data));
          }
        }
      } catch (e) {
        console.error("WebSocket error:", e);
      }
    });

    ws.on("close", () => {
      if (ws === dashboardWs) dashboardWs = null;
      if (ws === scoutWs) scoutWs = null;
      if (ws === sniperWs) sniperWs = null;
    });
  });

  // Vite middleware for the Web App UI
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
