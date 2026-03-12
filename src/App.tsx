import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Menu, Bell, Cpu, Activity, BarChart2, Settings as SettingsIcon,
  Lock, Play, Square, History, RotateCcw, Plus, Trash2, Zap, X, Edit3, Save, Key,
  Camera, PauseCircle, PieChart as PieChartIcon, List, User, ChevronDown, ChevronUp, Eye, EyeOff, Check, AlertTriangle, Terminal, Globe, MousePointer2, Keyboard
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { createChart, ColorType, CrosshairMode, ISeriesApi, CandlestickSeries, AreaSeries } from 'lightweight-charts';

// --- Default Bots ---
const defaultBots = [
  { id: '1', name: 'Karen', type: 'MACD', params: { fast: 12, slow: 26, signal: 9 }, script: '//@version=5\nindicator("Karen MACD")\nplot(macd, color=color.green, title="MACD")\n// Simple MACD crossover logic' },
  { id: '2', name: 'Aryan', type: 'RSI', params: { length: 14, overbought: 70, oversold: 30 }, script: '//@version=5\nindicator("Aryan RSI")\nplot(rsi, color=color.orange, title="RSI")\n// Simple RSI logic' }
];

const timeframes = ['5s', '10s', '15s', '30s', '1m', '2m', '5m', '10m', '15m', '30m', '1h', '4h'];

const availableAssets = [
  { id: 'BTC_USD', name: 'Bitcoin OTC', basePrice: 60000 },
  { id: 'ETH_USD', name: 'Ethereum OTC', basePrice: 3000 },
  { id: 'DOGE_USD', name: 'Doge OTC', basePrice: 0.15 },
  { id: 'LTC_USD', name: 'Litecoin OTC', basePrice: 80 },
  { id: 'SOL_USD', name: 'Solana OTC', basePrice: 150 },
  { id: 'ASIA_X', name: 'Asia Composite Index', basePrice: 5771 },
];

const parseTimeframeToSeconds = (tf: string) => {
  const val = parseInt(tf);
  if (tf.includes('s')) return val;
  if (tf.includes('m')) return val * 60;
  if (tf.includes('h')) return val * 3600;
  return 60;
};

export default function App() {
  // --- Auth & Connection State ---
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [credentials, setCredentials] = useState<{email: string, password: string} | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [profilePic, setProfilePic] = useState('https://picsum.photos/seed/user/100/100');

  // --- App State ---
  const [activeTab, setActiveTab] = useState('Dashboard');
  const [activeBot, setActiveBot] = useState<string | null>(null);
  const [selectedAsset, setSelectedAsset] = useState(availableAssets[0]);
  const [showAssetSelector, setShowAssetSelector] = useState(false);
  const [sessionTime, setSessionTime] = useState(0);
  const [signal, setSignal] = useState<'BUY' | 'SELL' | 'WAIT' | 'PAUSED'>('PAUSED');
  
  // --- Chart State ---
  const [activeTimeframe, setActiveTimeframe] = useState('1m');
  const [chartType, setChartType] = useState<'area' | 'candle'>('candle');
  const [isAssetPaused, setIsAssetPaused] = useState(false);
  const [showBotOnChart, setShowBotOnChart] = useState(true);
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<any>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick" | "Area"> | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const [candleTimeLeft, setCandleTimeLeft] = useState<string>('');
  const [logs, setLogs] = useState<{level: string, message: string}[]>([]);
  const [debugScreenshot, setDebugScreenshot] = useState<string | null>(null);
  const terminalScrollRef = useRef<HTMLDivElement>(null);

  const addLog = (level: string, message: string) => {
    setLogs(prev => {
      const newLogs = [...prev, { level, message }];
      return newLogs.slice(-100); // Keep last 100 logs
    });
  };

  useEffect(() => {
    if (terminalScrollRef.current) {
      terminalScrollRef.current.scrollTop = terminalScrollRef.current.scrollHeight;
    }
  }, [logs]);

  // --- Bot Settings State ---
  const [expandedBotId, setExpandedBotId] = useState<string | null>(null);
  
  // Signal Page Config
  const [botChartTimeframe, setBotChartTimeframe] = useState('1m');
  const [tradeDurationVal, setTradeDurationVal] = useState<number>(60);
  const [tradeDurationUnit, setTradeDurationUnit] = useState<'sec'|'min'>('sec');
  
  // Draft Config for Signal Page
  const [draftConfig, setDraftConfig] = useState<{tf: string, val: number, unit: 'sec'|'min'} | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [isTrading, setIsTrading] = useState(false);
  const [activeTrade, setActiveTrade] = useState<{type: 'BUY'|'SELL', entryPrice: number, startTime: number} | null>(null);

  // --- Modals State ---
  const [showHistory, setShowHistory] = useState(false);
  const [showSessionTrades, setShowSessionTrades] = useState(false);
  const [showAccuracy, setShowAccuracy] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [editingScriptBotId, setEditingScriptBotId] = useState<string | null>(null);

  // --- Persistent State ---
  const [bots, setBots] = useState(() => {
    const saved = localStorage.getItem('trading_bots');
    return saved ? JSON.parse(saved) : defaultBots;
  });

  const [tradeHistory, setTradeHistory] = useState<any[]>(() => {
    const saved = localStorage.getItem('trade_history');
    return saved ? JSON.parse(saved) : [];
  });
  
  const [sessionTrades, setSessionTrades] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);

  // --- Data Simulation ---
  const [currentPrice, setCurrentPrice] = useState(60000);
  const [isStreamActive, setIsStreamActive] = useState(false);
  const lastDataUpdate = useRef<number>(Date.now());
  const accumulatedChartData = useRef<any[]>([]);

  useEffect(() => {
    localStorage.setItem('trading_bots', JSON.stringify(bots));
  }, [bots]);

  useEffect(() => {
    localStorage.setItem('trade_history', JSON.stringify(tradeHistory));
  }, [tradeHistory]);

  // Asset Lock Detection (1 minute straight of no data)
  useEffect(() => {
    if (!isLoggedIn) return;
    const checkLock = setInterval(() => {
      const timeSinceLastData = Date.now() - lastDataUpdate.current;
      if (timeSinceLastData > 60000) {
        setIsAssetPaused(true);
      } else {
        setIsAssetPaused(false);
      }
      
      // Update stream active state (if data received in last 5 seconds)
      setIsStreamActive(timeSinceLastData < 5000);
    }, 1000);
    return () => clearInterval(checkLock);
  }, [isLoggedIn]);

  // Lightweight Charts Initialization
  useEffect(() => {
    if (activeTab !== 'Dashboard' || !isLoggedIn || !chartContainerRef.current) return;

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#94A3B8',
      },
      grid: {
        vertLines: { color: '#1E293B' },
        horzLines: { color: '#1E293B' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
      },
      rightPriceScale: {
        borderColor: '#1E293B',
      },
      timeScale: {
        borderColor: '#1E293B',
        timeVisible: true,
        secondsVisible: true,
      },
    });

    chartRef.current = chart;

    let series: any;
    if (chartType === 'candle') {
      series = chart.addSeries(CandlestickSeries, {
        upColor: '#10B981',
        downColor: '#EF4444',
        borderVisible: false,
        wickUpColor: '#10B981',
        wickDownColor: '#EF4444',
      });
    } else {
      series = chart.addSeries(AreaSeries, {
        lineColor: '#3B82F6',
        topColor: 'rgba(59, 130, 246, 0.4)',
        bottomColor: 'rgba(59, 130, 246, 0.0)',
      });
    }
    seriesRef.current = series;

    // Generate initial historical data deterministically (No Math.random)
    const tfSeconds = parseTimeframeToSeconds(activeTimeframe);
    const now = Math.floor(Date.now() / 1000);
    
    // If we have accumulated data for the same asset and timeframe, use it
    const currentConfigKey = `${selectedAsset.id}-${activeTimeframe}`;
    if ((window as any).lastChartConfigKey !== currentConfigKey) {
      accumulatedChartData.current = [];
      (window as any).lastChartConfigKey = currentConfigKey;
    }

    if (accumulatedChartData.current.length === 0) {
      let time = now - (100 * tfSeconds);
      let lastClose = selectedAsset.basePrice;
      const initialData = [];

      for (let i = 0; i < 100; i++) {
        const open = lastClose;
        const close = lastClose;
        const high = lastClose;
        const low = lastClose;
        initialData.push({ time: time as any, open, high, low, close, value: close });
        time += tfSeconds;
      }
      accumulatedChartData.current = initialData;
    }

    series.setData(accumulatedChartData.current);
    setCurrentPrice(accumulatedChartData.current[accumulatedChartData.current.length - 1].close);

    let currentCandle: any = accumulatedChartData.current[accumulatedChartData.current.length - 1];

    (window as any).updateChartCandle = (updatedPrice: number, now: number) => {
      if (!seriesRef.current) return;
      
      const currentBarTime = Math.floor(now / tfSeconds) * tfSeconds;
      
      if (!currentCandle || currentCandle.time !== currentBarTime) {
        const openPrice = currentCandle ? currentCandle.close : updatedPrice;
        currentCandle = {
          time: currentBarTime as any,
          open: openPrice,
          high: Math.max(openPrice, updatedPrice),
          low: Math.min(openPrice, updatedPrice),
          close: updatedPrice,
          value: updatedPrice
        };
        accumulatedChartData.current.push(currentCandle);
        // Keep array size manageable
        if (accumulatedChartData.current.length > 500) {
          accumulatedChartData.current.shift();
        }
      } else {
        currentCandle.high = Math.max(currentCandle.high, updatedPrice);
        currentCandle.low = Math.min(currentCandle.low, updatedPrice);
        currentCandle.close = updatedPrice;
        currentCandle.value = updatedPrice;
        accumulatedChartData.current[accumulatedChartData.current.length - 1] = currentCandle;
      }

      try {
        seriesRef.current.update(currentCandle);
      } catch(err) {}
    };

    const handleResize = () => {
      if (chartContainerRef.current) {
        chart.applyOptions({ width: chartContainerRef.current.clientWidth });
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      (window as any).updateChartCandle = undefined;
      chart.remove();
    };
  }, [activeTab, isLoggedIn, chartType, activeTimeframe, selectedAsset]);

  // Live Data Feed & Timer (Olymp Trade WebSocket via Puppeteer Proxy)
  useEffect(() => {
    if (!isLoggedIn) return;

    let ws: WebSocket | null = null;
    let pingInterval: NodeJS.Timeout | undefined;

    try {
      // Connect to our backend proxy which handles the actual Olymp Trade connection via Puppeteer
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const proxyUrl = `${protocol}//${window.location.host}`;
      ws = new WebSocket(proxyUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log(`Connected to Puppeteer Backend`);
        addLog('info', 'Connected to backend proxy.');
        // Send connection request to start the headless browser
        try {
          ws?.send(JSON.stringify({ 
            action: 'start_stream', 
            asset: selectedAsset.id,
            email: credentials?.email,
            password: credentials?.password
          }));
        } catch (e) {}
      };

      ws.onmessage = async (event) => {
        try {
          const msg = JSON.parse(event.data);
          
          if (msg.type === 'log') {
            addLog(msg.level, msg.message);
          } else if (msg.type === 'pong') {
            // Just a keep-alive response, ignore
          } else if (msg.type === 'debug_screenshot') {
            setDebugScreenshot(msg.data);
          } else if (msg.type === 'market_data') {
            // We received raw data from Olymp Trade via Puppeteer!
            const payloadStr = msg.data;
            addLog('data', payloadStr.substring(0, 100) + '...');
            
            // Best-effort extraction of price from the newly discovered OHLCV JSON structure
            let extractedPrice: number | null = null;
            try {
              const otData = JSON.parse(payloadStr);
              const searchOHLCV = (obj: any) => {
                // Look for {"p": "ASIA_X", "close": 5771.84}
                if (obj && typeof obj === 'object') {
                  // We need to use the current selectedAsset.id, but since we are in a useEffect
                  // that doesn't depend on selectedAsset, we should use a ref or just extract any price
                  // Actually, the backend filters by asset, so any price we get is for the current asset.
                  if (typeof obj.close === 'number') {
                    extractedPrice = obj.close;
                  } else if (Array.isArray(obj)) {
                    obj.forEach(searchOHLCV);
                  } else {
                    Object.values(obj).forEach(searchOHLCV);
                  }
                }
              };
              searchOHLCV(otData);

              // Fallback: If we didn't find the exact OHLCV structure, try the old float array guess
              if (extractedPrice === null) {
                const searchFloat = (obj: any) => {
                  if (typeof obj === 'number') {
                    if (!Number.isInteger(obj) && obj > 0) {
                      extractedPrice = obj;
                    }
                  } else if (Array.isArray(obj)) {
                    obj.forEach(searchFloat);
                  } else if (typeof obj === 'object' && obj !== null) {
                    Object.values(obj).forEach(searchFloat);
                  }
                };
                searchFloat(otData);
              }
            } catch (e) {
              // Not JSON or couldn't parse
            }

            // ONLY update chart if we extracted a REAL price from Olymp Trade
            if (extractedPrice !== null) {
              lastDataUpdate.current = Date.now();
              setCurrentPrice(prev => {
                const updatedPrice = extractedPrice as number;
                
                // We'll handle chart updates in a separate effect or ref to avoid dependency issues
                if (seriesRef.current) {
                  // We need to know the current timeframe to build candles
                  // Let's just update the last candle or add a new one based on time
                  const now = Math.floor(Date.now() / 1000);
                  // We will use a ref to store the current candle to avoid stale closures
                  if ((window as any).updateChartCandle) {
                    (window as any).updateChartCandle(updatedPrice, now);
                  }
                }

                return updatedPrice;
              });
            }
          }
        } catch (err) {
          // Ignore parse errors
        }
      };

      ws.onerror = (error) => {
        console.error("Puppeteer WS Error:", error);
        addLog('error', 'WebSocket connection to backend failed.');
      };

      ws.onclose = () => {
        console.log("Puppeteer WS Closed");
        addLog('info', 'Connection to backend closed.');
      };

      // Keep-alive ping to prevent Nginx/proxy from closing idle connection
      pingInterval = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ action: 'ping' }));
        }
      }, 30000);

    } catch (error) {
      console.error("Failed to initialize Puppeteer WebSocket:", error);
    }

    return () => {
      if (ws) ws.close();
      wsRef.current = null;
      clearInterval(pingInterval);
    };
  }, [isLoggedIn, credentials]);

  // Handle Asset/Timeframe changes
  useEffect(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        action: 'start_stream',
        asset: selectedAsset.id,
        email: credentials?.email,
        password: credentials?.password
      }));
    }
  }, [selectedAsset, activeTimeframe]);

  // Timer for Candle Countdown
  useEffect(() => {
    const tfSeconds = parseTimeframeToSeconds(activeTimeframe);
    const timerInterval = setInterval(() => {
      const now = Math.floor(Date.now() / 1000);
      const currentBarTime = Math.floor(now / tfSeconds) * tfSeconds;
      const nextBarTime = currentBarTime + tfSeconds;
      const timeLeft = nextBarTime - now;
      
      const m = Math.floor(timeLeft / 60).toString().padStart(2, '0');
      const s = (timeLeft % 60).toString().padStart(2, '0');
      setCandleTimeLeft(`${m}:${s}`);
    }, 1000);
    return () => clearInterval(timerInterval);
  }, [activeTimeframe]);

  // Session Timer
  useEffect(() => {
    if (!isLoggedIn || !activeBot || isAssetPaused) return;
    const interval = setInterval(() => {
      setSessionTime(s => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isLoggedIn, activeBot, isAssetPaused]);

  // --- Core Trading Logic ---
  useEffect(() => {
    if (!isLoggedIn || !activeBot || isAssetPaused) return;

    const tradeDurationSeconds = tradeDurationUnit === 'min' ? tradeDurationVal * 60 : tradeDurationVal;

    // 1. Check if we are currently in a trade
    if (isTrading && activeTrade) {
      setSignal('WAIT'); // Bot sleeps while trade is active
      
      const timeElapsed = sessionTime - activeTrade.startTime;
      if (timeElapsed >= tradeDurationSeconds) {
        // Trade completed! Evaluate result
        const isWin = activeTrade.type === 'BUY' 
          ? currentPrice > activeTrade.entryPrice 
          : currentPrice < activeTrade.entryPrice;
        
        const profitAmount = isWin ? (Math.random() * 50 + 10).toFixed(2) : (Math.random() * 20 + 5).toFixed(2);
        
        const newTrade = {
          id: Date.now(),
          date: new Date().toLocaleTimeString(),
          type: activeTrade.type,
          profit: isWin,
          amount: isWin ? `+$${profitAmount}` : `-$${profitAmount}`,
          entryPrice: activeTrade.entryPrice.toFixed(2),
          exitPrice: currentPrice.toFixed(2)
        };

        setSessionTrades(prev => [newTrade, ...prev]);
        setTradeHistory(prev => [newTrade, ...prev]);
        
        // Reset trading state
        setIsTrading(false);
        setActiveTrade(null);
      }
      return; // Exit early, don't look for new signals
    }

    // 2. If not trading, look for signals
    const interval = setInterval(() => {
      if (isTrading) return;

      const rand = Math.random();
      let newSignal: 'BUY' | 'SELL' | 'WAIT' = 'WAIT';
      
      if (rand > 0.95) newSignal = 'BUY';
      else if (rand > 0.90) newSignal = 'SELL';
      
      if (newSignal !== 'WAIT') {
        setSignal(newSignal);
        addNotification(`${activeBot} Signal: ${newSignal}`);
        
        // Execute Trade immediately
        setIsTrading(true);
        setActiveTrade({
          type: newSignal,
          entryPrice: currentPrice,
          startTime: sessionTime
        });
      } else {
        setSignal('WAIT');
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [isLoggedIn, activeBot, isAssetPaused, isTrading, activeTrade, sessionTime, currentPrice, tradeDurationVal, tradeDurationUnit]);

  const addNotification = (message: string) => {
    // Only notify for BUY and SELL signals
    if (!message.includes('BUY') && !message.includes('SELL')) return;
    
    const newNotif = { id: Date.now(), message, time: new Date().toLocaleTimeString() };
    setNotifications(prev => [newNotif, ...prev].slice(0, 50));
    if (Notification.permission === 'granted') {
      new Notification('AIBots', { body: message });
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoggingIn(true);
    
    if (Notification.permission !== 'granted' && Notification.permission !== 'denied') {
      Notification.requestPermission();
    }
    
    setTimeout(() => {
      setCredentials({ email, password });
      setIsLoggedIn(true);
      setIsLoggingIn(false);
    }, 1000);
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const activateBot = (botName: string) => {
    if (isAssetPaused) {
      alert(`Cannot activate bot. ${selectedAsset.name} is currently paused. Please select another asset from the Dashboard.`);
      return;
    }
    setActiveBot(botName);
    setSessionTime(0);
    setSessionTrades([]);
    setIsTrading(false);
    setActiveTrade(null);
    setSignal('WAIT');
    setActiveTab('Signal');
  };

  const freezeAllBots = () => {
    setActiveBot(null);
    setSessionTime(0);
    setIsTrading(false);
    setActiveTrade(null);
    setSignal('PAUSED');
  };

  const handleSaveConfig = () => {
    if (draftConfig) {
      setIsRefreshing(true);
      setTimeout(() => {
        setBotChartTimeframe(draftConfig.tf);
        setTradeDurationVal(draftConfig.val);
        setTradeDurationUnit(draftConfig.unit);
        setDraftConfig(null);
        
        // Reset session
        setSessionTime(0);
        setSessionTrades([]);
        setIsTrading(false);
        setActiveTrade(null);
        setSignal('WAIT');
        setIsRefreshing(false);
      }, 1000);
    }
  };

  const handleScriptEdit = (botId: string, newScript: string) => {
    const newBots = bots.map((b: any) => b.id === botId ? { ...b, script: newScript } : b);
    setBots(newBots);
    
    const editedBot = bots.find((b:any) => b.id === botId);
    if (editedBot && editedBot.name === activeBot) {
      // Reset session if active bot is edited
      setSessionTime(0);
      setSessionTrades([]);
      setIsTrading(false);
      setActiveTrade(null);
      setSignal('WAIT');
    }
  };

  const activeBotData = bots.find((b: any) => b.name === activeBot);
  const shouldPlotOnMain = activeBotData?.script.toLowerCase().includes('plot(');

  // --- Render Functions ---

  const [browserInput, setBrowserInput] = useState('');

  const handleBrowserClick = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // Calculate percentages
    const percentX = (x / rect.width) * 100;
    const percentY = (y / rect.height) * 100;
    
    wsRef.current.send(JSON.stringify({
      action: 'browser_click',
      x: percentX,
      y: percentY
    }));
    
    addLog('info', `Clicked browser at ${percentX.toFixed(1)}%, ${percentY.toFixed(1)}%`);
  };

  const handleBrowserType = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN || !browserInput) return;
    
    wsRef.current.send(JSON.stringify({
      action: 'browser_type',
      text: browserInput
    }));
    
    addLog('info', `Typed text into browser: ${browserInput}`);
    setBrowserInput('');
  };

  const requestScreenshot = () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ action: 'request_screenshot' }));
  };

  const renderBrowser = () => (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Globe className="w-6 h-6 text-blue-500" />
          Remote Browser
        </h2>
        <button 
          onClick={requestScreenshot}
          className="bg-[#1E293B] hover:bg-slate-700 text-white px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-colors"
        >
          <Camera className="w-4 h-4" />
          Refresh Screen
        </button>
      </div>
      
      <div className="bg-[#0A1128] border border-[#1E293B] rounded-2xl p-4">
        <div className="text-sm text-slate-400 mb-4 flex items-start gap-2 bg-blue-500/10 p-3 rounded-lg border border-blue-500/20">
          <MousePointer2 className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
          <p>
            <strong className="text-blue-400">Interactive Mode:</strong> You can click directly on the image below to interact with the headless browser. Use the text box below to type into focused fields.
          </p>
        </div>

        <div className="relative border border-slate-700 rounded-lg overflow-hidden bg-black flex items-center justify-center min-h-[300px]">
          {debugScreenshot ? (
            <img 
              src={debugScreenshot} 
              alt="Live Browser Feed" 
              className="w-full h-auto cursor-crosshair"
              onClick={handleBrowserClick}
            />
          ) : (
            <div className="text-slate-500 flex flex-col items-center">
              <RotateCcw className="w-8 h-8 animate-spin mb-2" />
              <p>Waiting for browser feed...</p>
            </div>
          )}
        </div>

        <form onSubmit={handleBrowserType} className="mt-4 flex gap-2">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Keyboard className="w-4 h-4 text-slate-500" />
            </div>
            <input
              type="text"
              value={browserInput}
              onChange={(e) => setBrowserInput(e.target.value)}
              placeholder="Type text to send to browser..."
              className="w-full bg-[#060A18] border border-[#1E293B] rounded-xl pl-10 pr-4 py-3 text-white focus:border-blue-500 outline-none transition-colors"
            />
          </div>
          <button 
            type="submit"
            disabled={!browserInput}
            className="bg-blue-600 hover:bg-blue-700 disabled:bg-blue-600/50 text-white px-6 py-3 rounded-xl font-bold transition-colors"
          >
            Send Text
          </button>
          <button 
            type="button"
            onClick={() => {
              if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                wsRef.current.send(JSON.stringify({ action: 'browser_type', text: '\n' }));
                addLog('info', 'Pressed Enter key');
              }
            }}
            className="bg-slate-700 hover:bg-slate-600 text-white px-6 py-3 rounded-xl font-bold transition-colors"
          >
            Enter ↵
          </button>
        </form>
      </div>
    </div>
  );

  const renderDashboard = () => (
    <div className="space-y-4">
      <div className="flex justify-between items-center relative z-30">
        <div className="relative">
          <button onClick={() => setShowAssetSelector(!showAssetSelector)} className="flex items-center gap-2 hover:bg-[#1E293B] p-2 -ml-2 rounded-lg transition-colors">
            <h2 className="text-xl font-bold">{selectedAsset.name}</h2>
            <ChevronDown className={`w-5 h-5 text-slate-400 transition-transform ${showAssetSelector ? 'rotate-180' : ''}`} />
          </button>
          
          {showAssetSelector && (
            <div className="absolute top-full left-0 mt-1 w-64 bg-[#0A1128] border border-[#1E293B] rounded-xl shadow-2xl overflow-hidden z-50">
              <div className="p-2 text-xs font-bold text-slate-500 uppercase tracking-wider border-b border-[#1E293B]">Select Asset</div>
              {availableAssets.map(asset => (
                <button
                  key={asset.id}
                  onClick={() => { setSelectedAsset(asset); setShowAssetSelector(false); }}
                  className={`w-full text-left px-4 py-3 hover:bg-[#1E293B] transition-colors flex justify-between items-center ${selectedAsset.id === asset.id ? 'bg-[#1E293B] text-blue-400' : 'text-white'}`}
                >
                  {asset.name}
                  {selectedAsset.id === asset.id && <Check className="w-4 h-4" />}
                </button>
              ))}
            </div>
          )}
        </div>
        {isLoggedIn && (
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded-full border border-emerald-500/20">
            <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            WSS Connected
          </div>
        )}
      </div>

      {!isLoggedIn ? (
        <div className="bg-[#0A1128] border border-[#1E293B] rounded-2xl p-8 text-center relative overflow-hidden min-h-[500px] flex items-center justify-center">
          <div className="absolute inset-0 backdrop-blur-md bg-[#060A18]/60 z-10 flex flex-col items-center justify-center p-4">
            <div className="bg-[#0A1128] border border-[#1E293B] p-8 rounded-2xl shadow-2xl w-full max-w-md">
              <Lock className="w-12 h-12 text-blue-500 mb-4 mx-auto" />
              <h3 className="text-xl font-bold mb-2">Connect to Olymp Trade</h3>
              <p className="text-slate-400 mb-6 text-sm">Enter your credentials to connect to the live websocket.</p>
              
              <form onSubmit={handleLogin} className="space-y-4 text-left">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Email</label>
                  <input type="email" className="w-full bg-[#060A18] border border-[#1E293B] rounded-xl px-4 py-3 text-white focus:border-blue-500 outline-none transition-colors" value={email} onChange={e => setEmail(e.target.value)} />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Password</label>
                  <input type="password" className="w-full bg-[#060A18] border border-[#1E293B] rounded-xl px-4 py-3 text-white focus:border-blue-500 outline-none transition-colors" value={password} onChange={e => setPassword(e.target.value)} />
                </div>

                <button type="submit" disabled={isLoggingIn} className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-600/50 text-white px-8 py-3 rounded-xl font-bold transition-colors flex items-center justify-center gap-2 mt-4">
                  {isLoggingIn ? <RotateCcw className="w-5 h-5 animate-spin" /> : 'Connect & Extract Data'}
                </button>
              </form>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-[#0A1128] border border-[#1E293B] rounded-2xl p-5 relative overflow-hidden">
          <div className="flex flex-col gap-4 mb-6">
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
              {timeframes.map(tf => (
                <button key={tf} onClick={() => setActiveTimeframe(tf)} className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${activeTimeframe === tf ? 'bg-blue-600 text-white' : 'bg-[#1E293B] text-slate-400 hover:text-white'}`}>
                  {tf}
                </button>
              ))}
            </div>
            <div className="flex justify-between items-center">
              <div className="flex gap-2 bg-[#1E293B] p-1 rounded-lg">
                <button onClick={() => setChartType('candle')} className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors ${chartType === 'candle' ? 'bg-[#0A1128] text-white shadow' : 'text-slate-400 hover:text-white'}`}>Candle</button>
                <button onClick={() => setChartType('area')} className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors ${chartType === 'area' ? 'bg-[#0A1128] text-white shadow' : 'text-slate-400 hover:text-white'}`}>Area</button>
              </div>
              {activeBot && shouldPlotOnMain && (
                <button 
                  onClick={() => setShowBotOnChart(!showBotOnChart)}
                  className={`text-[10px] px-2 py-1 rounded uppercase font-bold flex items-center gap-1 transition-colors ${showBotOnChart ? 'bg-purple-500/20 text-purple-400' : 'bg-slate-800 text-slate-500'}`}
                >
                  {showBotOnChart ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  {activeBot} Plot
                </button>
              )}
            </div>
          </div>

          <div className="relative h-[400px] w-full">
            {isAssetPaused && (
              <div className="absolute inset-0 z-20 bg-[#0A1128]/80 backdrop-blur-sm flex flex-col items-center justify-center rounded-lg">
                <PauseCircle className="w-12 h-12 text-slate-400 mb-4" />
                <h3 className="text-xl font-bold text-white mb-2">Asset Paused</h3>
                <p className="text-slate-400">Waiting for live data from Olymp Trade...</p>
              </div>
            )}
            <div ref={chartContainerRef} className="absolute inset-0" />
            
            {/* Custom Timer Overlay */}
            {chartType === 'candle' && isStreamActive && (
              <div className="absolute right-16 top-1/2 -translate-y-1/2 pointer-events-none z-10 flex items-center gap-2">
                 <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                 <div className="bg-[#1E293B] text-white text-xs font-mono px-2 py-1 rounded shadow-lg border border-slate-700">
                   {candleTimeLeft}
                 </div>
              </div>
            )}
            {chartType === 'candle' && !isStreamActive && (
              <div className="absolute right-16 top-1/2 -translate-y-1/2 pointer-events-none z-10 flex items-center gap-2">
                 <div className="w-2 h-2 rounded-full bg-red-500" />
                 <div className="bg-[#1E293B] text-slate-400 text-xs font-mono px-2 py-1 rounded shadow-lg border border-slate-700">
                   PAUSED
                 </div>
              </div>
            )}
          </div>
          
          <div className="mt-8 bg-[#0A1128] border-2 border-slate-700 rounded-xl p-4 text-xs text-slate-400 font-mono h-64 overflow-hidden shadow-2xl flex flex-col">
            <div className="flex justify-between items-center mb-3 border-b border-slate-700 pb-3">
              <span className="text-emerald-400 font-bold tracking-wider uppercase flex items-center gap-2 text-[10px] whitespace-nowrap overflow-hidden text-ellipsis">
                <Terminal className="w-3 h-3 flex-shrink-0" /> Live OT Stream Debug (Raw Data)
              </span>
              {isStreamActive && (
                <span className="text-[10px] uppercase font-bold text-emerald-500 bg-emerald-500/10 px-2 py-1 rounded flex-shrink-0 ml-2">
                  Receiving
                </span>
              )}
            </div>
            <div ref={terminalScrollRef} className="flex-1 overflow-y-auto font-mono text-[10px] space-y-1 pr-2">
              {logs.length === 0 ? (
                <span className="text-slate-500">Waiting for connection and live data packets from Olymp Trade...</span>
              ) : (
                logs.map((log, idx) => {
                  let prefixColor = 'text-yellow-500';
                  let prefixText = '[INFO]';
                  if (log.level === 'success') {
                    prefixColor = 'text-green-500';
                    prefixText = '[SUCCESS]';
                  } else if (log.level === 'error') {
                    prefixColor = 'text-red-500';
                    prefixText = '[ERROR]';
                  } else if (log.level === 'data') {
                    prefixColor = 'text-blue-400';
                    prefixText = '[DATA]';
                  }

                  return (
                    <div key={idx} className="break-all">
                      <span className={`font-bold ${prefixColor}`}>{prefixText}</span>{' '}
                      <span className={log.level === 'error' ? 'text-red-400' : 'text-slate-300'}>
                        {log.message}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const renderBots = () => (
    <div className="space-y-6">
      {isAssetPaused && (
        <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-4 rounded-xl flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-bold text-sm">Asset Paused</h4>
            <p className="text-xs mt-1">The currently selected asset ({selectedAsset.name}) is paused or locked. Please select another active asset from the Dashboard to run bots.</p>
          </div>
        </div>
      )}
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold">My Trading Bots</h2>
        <button 
          onClick={freezeAllBots} 
          className={`flex items-center gap-2 text-sm px-4 py-2 rounded-lg transition-colors font-medium border ${
            !activeBot 
              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' 
              : 'bg-red-500/10 hover:bg-red-500/20 text-red-400 border-red-500/20'
          }`}
        >
          {!activeBot ? <><Check className="w-4 h-4" /> Freezed</> : <><Square className="w-4 h-4" /> Freeze All</>}
        </button>
      </div>
      <div className="grid gap-6">
        {bots.map((bot: any) => (
          <div key={bot.id} className="bg-[#0A1128] border border-[#1E293B] rounded-2xl overflow-hidden">
            <div className="p-6">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <Cpu className="w-5 h-5 text-blue-500" /> {bot.name}
                  </h3>
                  <p className="text-sm text-slate-400">Uses {bot.type} Strategy</p>
                </div>
                <button 
                  onClick={() => activateBot(bot.name)}
                  disabled={isAssetPaused && activeBot !== bot.name}
                  className={`px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-colors ${
                    activeBot === bot.name ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/50' : 
                    isAssetPaused ? 'bg-slate-700 text-slate-500 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700 text-white'
                  }`}
                >
                  {activeBot === bot.name ? <><Play className="w-4 h-4" /> Active</> : 'Activate'}
                </button>
              </div>
              
              <button 
                onClick={() => setExpandedBotId(expandedBotId === bot.id ? null : bot.id)}
                className="w-full flex items-center justify-between text-xs font-medium text-slate-400 hover:text-white transition-colors py-2 border-t border-[#1E293B] mt-2"
              >
                <span>Bot Parameters</span>
                {expandedBotId === bot.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {expandedBotId === bot.id && (
                <div className="bg-[#060A18] rounded-xl p-4 border border-[#1E293B] mt-2 animate-in slide-in-from-top-2">
                  <div className="grid grid-cols-3 gap-4">
                    {Object.entries(bot.params).map(([key, val]) => (
                      <div key={key}>
                        <label className="block text-xs text-slate-400 mb-1 capitalize">{key}</label>
                        <input 
                          type="number" 
                          value={val as number} 
                          onChange={(e) => {
                            const newBots = bots.map((b: any) => b.id === bot.id ? { ...b, params: { ...b.params, [key]: Number(e.target.value) } } : b);
                            setBots(newBots);
                          }}
                          className="w-full bg-[#0A1128] border border-[#1E293B] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 transition-colors" 
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const renderSignal = () => {
    const isPaused = !activeBot || signal === 'PAUSED';
    const color = isPaused ? 'text-slate-500 border-slate-600 shadow-none' :
                  signal === 'BUY' ? 'text-emerald-400 border-emerald-500 shadow-emerald-500/50' :
                  signal === 'SELL' ? 'text-red-400 border-red-500 shadow-red-500/50' :
                  'text-blue-400 border-blue-500 shadow-blue-500/50';

    const wins = sessionTrades.filter(t => t.profit).length;
    const total = sessionTrades.length;
    const accuracy = total > 0 ? Math.round((wins / total) * 100) : 0;

    return (
      <div className="space-y-6 relative">
        {isRefreshing && (
          <div className="absolute inset-0 z-50 bg-[#060A18]/80 backdrop-blur-sm flex items-center justify-center rounded-2xl">
            <RotateCcw className="w-8 h-8 text-blue-500 animate-spin" />
          </div>
        )}

        {/* Top Bar */}
        <div className="flex justify-between items-center bg-[#0A1128] border border-[#1E293B] rounded-2xl p-4">
          <div className="flex items-center gap-3">
            <div className={`w-3 h-3 rounded-full ${activeBot ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`} />
            <div>
              <div className="text-sm font-bold text-white">Active: {activeBot || 'None'}</div>
              <div className="text-xs text-slate-400">Other bots frozen</div>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-xs text-slate-400">Session Time</div>
              <div className="text-sm font-mono text-white">{formatTime(sessionTime)}</div>
            </div>
            <button onClick={() => setShowHistory(true)} className="p-2 bg-[#1E293B] rounded-lg hover:bg-slate-700 transition-colors relative">
              <History className="w-5 h-5 text-slate-300" />
            </button>
          </div>
        </div>

        {/* Bot Configuration for Signal */}
        <div className="bg-[#0A1128] border border-[#1E293B] rounded-2xl p-4">
          <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
            <div className="flex flex-wrap items-center gap-4 w-full sm:w-auto">
              <div>
                <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1">Bot Chart Timeframe</label>
                <select 
                  value={draftConfig ? draftConfig.tf : botChartTimeframe}
                  onChange={(e) => setDraftConfig({
                    tf: e.target.value, 
                    val: draftConfig ? draftConfig.val : tradeDurationVal, 
                    unit: draftConfig ? draftConfig.unit : tradeDurationUnit
                  })}
                  className="bg-[#060A18] border border-[#1E293B] rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-blue-500"
                >
                  {timeframes.map(tf => <option key={tf} value={tf}>{tf}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1">Trade Duration</label>
                <div className="flex gap-2">
                  <input 
                    type="number" 
                    value={draftConfig ? draftConfig.val : tradeDurationVal}
                    onChange={(e) => setDraftConfig({
                      tf: draftConfig ? draftConfig.tf : botChartTimeframe, 
                      val: Number(e.target.value), 
                      unit: draftConfig ? draftConfig.unit : tradeDurationUnit
                    })}
                    className="w-20 bg-[#060A18] border border-[#1E293B] rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                  <select 
                    value={draftConfig ? draftConfig.unit : tradeDurationUnit}
                    onChange={(e) => setDraftConfig({
                      tf: draftConfig ? draftConfig.tf : botChartTimeframe, 
                      val: draftConfig ? draftConfig.val : tradeDurationVal, 
                      unit: e.target.value as 'sec'|'min'
                    })}
                    className="bg-[#060A18] border border-[#1E293B] rounded-lg px-2 py-1.5 text-sm text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="sec">sec</option>
                    <option value="min">min</option>
                  </select>
                </div>
              </div>
            </div>

            {draftConfig && (
              <div className="flex items-center gap-2 mt-4 sm:mt-0">
                <button onClick={() => setDraftConfig(null)} className="px-3 py-1.5 text-xs text-slate-400 hover:text-white transition-colors">Discard</button>
                <button onClick={handleSaveConfig} className="px-4 py-1.5 text-xs bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors font-medium">Save & Reset</button>
              </div>
            )}

            {!draftConfig && isTrading && activeTrade && (
               <div className="text-right w-full sm:w-auto mt-4 sm:mt-0">
                 <div className="text-[10px] text-slate-400 uppercase tracking-wider mb-1">Trade in Progress</div>
                 <div className={`text-sm font-bold ${activeTrade.type === 'BUY' ? 'text-emerald-400' : 'text-red-400'}`}>
                   {activeTrade.type} @ ${activeTrade.entryPrice.toFixed(2)}
                 </div>
                 <div className="text-xs text-blue-400">
                   Time left: {Math.max(0, (tradeDurationUnit === 'min' ? tradeDurationVal * 60 : tradeDurationVal) - (sessionTime - activeTrade.startTime))}s
                 </div>
               </div>
            )}
          </div>
        </div>

        {/* Tony Stark UI Signal */}
        <div className="py-8 flex flex-col items-center justify-center">
          <div className="relative flex items-center justify-center w-64 h-64">
            <div className={`absolute inset-0 rounded-full border-4 border-dashed ${color.split(' ')[1]} ${!isPaused ? 'animate-spin-slow' : ''} opacity-30`}></div>
            <div className={`absolute inset-4 rounded-full border-2 ${color.split(' ')[1]} ${!isPaused ? 'animate-spin-reverse-slow' : ''} opacity-50`}></div>
            <div className={`absolute inset-8 rounded-full border border-solid ${color.split(' ')[1]} ${!isPaused ? 'shadow-[0_0_30px_rgba(0,0,0,0.3)]' : ''} flex items-center justify-center bg-[#0A1128]/80 backdrop-blur-sm transition-all duration-500`}>
              <div className="text-center">
                <div className="text-[10px] text-slate-400 tracking-[0.2em] mb-2">SYSTEM SIGNAL</div>
                <div className={`text-5xl font-black tracking-wider ${color.split(' ')[0]} transition-colors duration-500`}>
                  {isPaused ? 'PAUSED' : signal}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Accuracy & Stats */}
        <div className="grid grid-cols-2 gap-4">
          <button onClick={() => setShowAccuracy(true)} className="bg-[#0A1128] border border-[#1E293B] rounded-2xl p-4 text-center hover:bg-[#1E293B] transition-colors">
            <div className="text-xs text-slate-400 uppercase tracking-wider mb-1 flex items-center justify-center gap-1"><PieChartIcon className="w-3 h-3"/> Accuracy</div>
            <div className="text-2xl font-bold text-emerald-400">{accuracy}%</div>
          </button>
          <button onClick={() => setShowSessionTrades(true)} className="bg-[#0A1128] border border-[#1E293B] rounded-2xl p-4 text-center hover:bg-[#1E293B] transition-colors">
            <div className="text-xs text-slate-400 uppercase tracking-wider mb-1 flex items-center justify-center gap-1"><List className="w-3 h-3"/> Total Trades</div>
            <div className="text-2xl font-bold text-white">{total}</div>
          </button>
        </div>

        {/* Modals for Signal Page */}
        {showHistory && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-[#0A1128] border border-[#1E293B] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
              <div className="flex justify-between items-center p-4 border-b border-[#1E293B]">
                <h3 className="font-bold text-lg flex items-center gap-2"><History className="w-5 h-5" /> Permanent History</h3>
                <div className="flex items-center gap-2">
                  <button onClick={() => {if(confirm('Clear all permanent history?')) setTradeHistory([])}} className="text-red-400 hover:text-red-300 p-1"><Trash2 className="w-4 h-4"/></button>
                  <button onClick={() => setShowHistory(false)} className="text-slate-400 hover:text-white p-1"><X className="w-5 h-5" /></button>
                </div>
              </div>
              <div className="p-4 max-h-80 overflow-y-auto space-y-3">
                {tradeHistory.length === 0 ? (
                  <div className="text-center text-slate-500 py-8">No trade history available.</div>
                ) : tradeHistory.map(trade => (
                  <div key={trade.id} className="flex justify-between items-center bg-[#060A18] p-3 rounded-xl border border-[#1E293B]">
                    <div>
                      <div className="text-xs text-slate-500 mb-1">{trade.date}</div>
                      <div className={`text-sm font-bold ${trade.type === 'BUY' ? 'text-emerald-400' : 'text-red-400'}`}>{trade.type}</div>
                    </div>
                    <div className="text-right">
                      <div className={`text-sm font-bold ${trade.profit ? 'text-emerald-400' : 'text-red-400'}`}>{trade.amount}</div>
                      <div className="text-[10px] text-slate-500">{trade.entryPrice} → {trade.exitPrice}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {showSessionTrades && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-[#0A1128] border border-[#1E293B] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
              <div className="flex justify-between items-center p-4 border-b border-[#1E293B]">
                <h3 className="font-bold text-lg flex items-center gap-2"><List className="w-5 h-5" /> Session Trades</h3>
                <button onClick={() => setShowSessionTrades(false)} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-4 max-h-80 overflow-y-auto space-y-3">
                {sessionTrades.length === 0 ? (
                  <div className="text-center text-slate-500 py-8">No trades placed in this session yet.</div>
                ) : sessionTrades.map(trade => (
                  <div key={trade.id} className="flex justify-between items-center bg-[#060A18] p-3 rounded-xl border border-[#1E293B]">
                    <div>
                      <div className="text-xs text-slate-500 mb-1">{trade.date}</div>
                      <div className={`text-sm font-bold ${trade.type === 'BUY' ? 'text-emerald-400' : 'text-red-400'}`}>{trade.type}</div>
                    </div>
                    <div className="text-right">
                      <div className={`text-sm font-bold ${trade.profit ? 'text-emerald-400' : 'text-red-400'}`}>{trade.amount}</div>
                      <div className="text-[10px] text-slate-500">{trade.entryPrice} → {trade.exitPrice}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {showAccuracy && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-[#0A1128] border border-[#1E293B] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl p-6 relative">
              <button onClick={() => setShowAccuracy(false)} className="absolute top-4 right-4 text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
              <h3 className="font-bold text-lg mb-6">Session Accuracy</h3>
              
              <div className="h-48 w-full relative mb-8">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={[{name: 'Wins', value: wins || 1}, {name: 'Losses', value: (total - wins) || 0}]} innerRadius={60} outerRadius={80} dataKey="value" stroke="none">
                      <Cell fill={wins > 0 ? '#10B981' : '#1E293B'} />
                      <Cell fill={total > 0 ? '#EF4444' : '#1E293B'} />
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-3xl font-bold">{accuracy}%</span>
                  <span className="text-xs text-slate-400 uppercase tracking-widest mt-1">
                    {wins >= (total - wins) ? <span className="text-emerald-400">Profit</span> : <span className="text-red-400">Loss</span>}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-[#060A18] rounded-xl p-4 border border-[#1E293B] text-center">
                  <div className="text-xs text-slate-400 mb-2">BUY Accuracy</div>
                  <div className="text-lg font-bold text-emerald-400">
                    {sessionTrades.filter(t => t.type === 'BUY').length > 0 
                      ? Math.round((sessionTrades.filter(t => t.type === 'BUY' && t.profit).length / sessionTrades.filter(t => t.type === 'BUY').length) * 100) 
                      : 0}%
                  </div>
                </div>
                <div className="bg-[#060A18] rounded-xl p-4 border border-[#1E293B] text-center">
                  <div className="text-xs text-slate-400 mb-2">SELL Accuracy</div>
                  <div className="text-lg font-bold text-red-400">
                    {sessionTrades.filter(t => t.type === 'SELL').length > 0 
                      ? Math.round((sessionTrades.filter(t => t.type === 'SELL' && t.profit).length / sessionTrades.filter(t => t.type === 'SELL').length) * 100) 
                      : 0}%
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderSettings = () => (
    <div className="space-y-6">
      <div className="flex justify-between items-center pt-4">
        <h2 className="text-xl font-bold">Bot Pine Scripts</h2>
        <button onClick={() => {
          const newBot = { id: Date.now().toString(), name: `New Bot ${bots.length + 1}`, type: 'CUSTOM', params: { length: 14 }, script: '//@version=5\nindicator("Custom Bot")\nplot(custom, color=color.purple, title="Custom")\n// Add your logic here' };
          setBots([...bots, newBot]);
        }} className="flex items-center gap-2 text-sm bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition-colors">
          <Plus className="w-4 h-4" /> New Bot
        </button>
      </div>
      
      <div className="space-y-4">
        {bots.map((bot: any) => (
          <div key={bot.id} className="bg-[#0A1128] border border-[#1E293B] rounded-2xl overflow-hidden">
            <div className="flex justify-between items-center p-4 bg-[#060A18]">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-blue-500" />
                <input 
                  value={bot.name}
                  onChange={(e) => setBots(bots.map((b: any) => b.id === bot.id ? { ...b, name: e.target.value } : b))}
                  className="font-bold text-white bg-transparent border-none focus:outline-none focus:ring-1 focus:ring-blue-500 rounded px-2 py-1 w-32"
                />
              </div>
              <div className="flex gap-2">
                <button 
                  onClick={() => setEditingScriptBotId(editingScriptBotId === bot.id ? null : bot.id)}
                  className="px-3 py-1 text-xs bg-[#1E293B] hover:bg-slate-700 rounded-lg transition-colors"
                >
                  {editingScriptBotId === bot.id ? 'Close Editor' : 'Edit Script'}
                </button>
                <button onClick={() => {
                  setBots(bots.filter((b: any) => b.id !== bot.id));
                  if (activeBot === bot.name) setActiveBot(null);
                }} className="p-2 text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-colors" title="Delete Bot">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
            
            {/* Compressed view when not editing */}
            {editingScriptBotId !== bot.id && (
              <div className="px-4 pb-4 pt-2 border-t border-[#1E293B]">
                <div className="text-xs font-mono text-slate-500 truncate">
                  {bot.script.split('\n')[0]} ... {bot.script.split('\n').length > 1 ? `(+${bot.script.split('\n').length - 1} lines)` : ''}
                </div>
              </div>
            )}

            {/* Full Editor */}
            {editingScriptBotId === bot.id && (
              <div className="p-4 border-t border-[#1E293B]">
                <textarea 
                  value={bot.script}
                  onChange={(e) => handleScriptEdit(bot.id, e.target.value)}
                  className="w-full h-64 bg-[#060A18] border border-[#1E293B] rounded-xl p-4 text-sm font-mono text-emerald-400 focus:outline-none focus:border-blue-500 transition-colors resize-none"
                  spellCheck="false"
                />
                <div className="mt-4 flex justify-between items-center">
                  <span className="text-xs text-slate-500">
                    {bot.script.includes('plot(') ? 'Plotting enabled on dashboard' : 'Use plot() to show on dashboard'}
                  </span>
                  <div className="flex items-center gap-2 text-emerald-500 text-sm font-medium">
                    <Save className="w-4 h-4" /> Auto-saved
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#060A18] text-slate-200 font-sans pb-20 md:pb-0">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-[#0A1128]/80 backdrop-blur-md border-b border-[#1E293B] px-4 md:px-6 py-3 md:py-4 flex items-center justify-between">
        <div className="flex items-center gap-3 md:gap-8">
          <div className="flex items-center gap-2">
            {/* Custom Logo SVG resembling 'AK' */}
            <svg width="32" height="32" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="text-blue-500">
              <path d="M20 80 L50 20 L65 50 L45 50 L55 70 L35 70 Z" fill="currentColor"/>
              <path d="M60 20 L80 20 L60 50 L85 80 L65 80 L50 55 Z" fill="currentColor"/>
            </svg>
            <span className="font-bold text-lg md:text-xl tracking-wide">AIBots</span>
          </div>
          <nav className="hidden md:flex items-center gap-6">
            {[
              { id: 'Dashboard', icon: BarChart2 },
              { id: 'Bots', icon: Cpu },
              { id: 'Signal', icon: Activity },
              { id: 'Browser', icon: Globe },
              { id: 'Settings', icon: SettingsIcon }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 text-sm font-medium transition-colors ${
                  activeTab === tab.id ? 'text-blue-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <tab.icon className="w-4 h-4" /> {tab.id}
              </button>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-4">
          <button onClick={() => setShowNotifications(true)} className="relative p-2 text-slate-400 hover:text-white transition-colors">
            <Bell className="w-5 h-5" />
            {notifications.length > 0 && <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full"></span>}
          </button>
          <button onClick={() => setShowProfile(true)} className="w-8 h-8 rounded-full bg-slate-700 overflow-hidden border border-[#1E293B] hover:border-blue-500 transition-colors">
            <img src={profilePic} alt="Profile" className="w-full h-full object-cover" />
          </button>
        </div>
      </header>

      {/* Notifications Modal */}
      {showNotifications && (
        <div className="fixed inset-0 z-[60] flex items-start justify-end p-4 bg-black/20 backdrop-blur-sm sm:p-6">
          <div className="bg-[#0A1128] border border-[#1E293B] rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl flex flex-col max-h-[80vh]">
            <div className="flex justify-between items-center p-4 border-b border-[#1E293B]">
              <h3 className="font-bold flex items-center gap-2"><Bell className="w-4 h-4" /> Notifications</h3>
              <button onClick={() => setShowNotifications(false)} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="overflow-y-auto p-2 flex-1">
              {notifications.length === 0 ? (
                <div className="text-center text-slate-500 py-8 text-sm">No notifications yet.</div>
              ) : (
                notifications.map(n => (
                  <div key={n.id} className="p-3 border-b border-[#1E293B]/50 last:border-0 hover:bg-[#060A18] transition-colors rounded-lg">
                    <div className="text-xs text-slate-500 mb-1">{n.time}</div>
                    <div className="text-sm text-slate-200">{n.message}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Profile Modal */}
      {showProfile && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-[#0A1128] border border-[#1E293B] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl p-6 relative">
            <button onClick={() => setShowProfile(false)} className="absolute top-4 right-4 text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
            
            <div className="flex flex-col items-center mb-6">
              <div className="relative w-24 h-24 rounded-full overflow-hidden border-4 border-[#1E293B] mb-4 group">
                <img src={profilePic} alt="Profile" className="w-full h-full object-cover" />
                <label className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 cursor-pointer transition-opacity">
                  <Camera className="w-6 h-6 text-white" />
                  <input type="file" className="hidden" accept="image/*" onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      setProfilePic(URL.createObjectURL(e.target.files[0]));
                    }
                  }} />
                </label>
              </div>
              <h3 className="text-xl font-bold">User Profile</h3>
            </div>

            <div className="space-y-4">
              <div className="bg-[#060A18] border border-[#1E293B] rounded-xl p-4">
                <h4 className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-2"><User className="w-3 h-3"/> Account Details</h4>
                <div className="text-sm text-slate-300 mb-1">Email: <span className="text-white">{email || 'Not logged in'}</span></div>
                <div className="text-sm text-slate-300">Password: <span className="text-white">{password ? '••••••••' : 'Not logged in'}</span></div>
              </div>

              <div className="bg-[#060A18] border border-[#1E293B] rounded-xl p-4">
                <h4 className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-2"><Key className="w-3 h-3"/> Credentials</h4>
                <div className="font-mono text-[10px] text-emerald-400 break-all bg-[#0A1128] p-2 rounded border border-[#1E293B]">
                  {credentials?.email ? `Email: ${credentials.email}` : 'No credentials provided.'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="p-4 md:p-6 lg:p-8 max-w-5xl mx-auto">
        {activeTab === 'Dashboard' && renderDashboard()}
        {activeTab === 'Bots' && renderBots()}
        {activeTab === 'Signal' && renderSignal()}
        {activeTab === 'Browser' && renderBrowser()}
        {activeTab === 'Settings' && renderSettings()}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-[#0A1128]/90 backdrop-blur-lg border-t border-[#1E293B] px-6 py-3 flex items-center justify-between z-40 pb-safe">
        {[
          { id: 'Dashboard', icon: BarChart2 },
          { id: 'Bots', icon: Cpu },
          { id: 'Signal', icon: Activity },
          { id: 'Browser', icon: Globe },
          { id: 'Settings', icon: SettingsIcon }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex flex-col items-center gap-1 transition-colors ${
              activeTab === tab.id ? 'text-blue-400' : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            <tab.icon className="w-5 h-5" />
            <span className="text-[10px] font-medium">{tab.id}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}