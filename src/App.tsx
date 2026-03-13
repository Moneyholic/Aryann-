import React, { useState, useEffect, useRef } from 'react';
import { 
  Bell, Globe, Camera, Send, RefreshCw, Keyboard, 
  BarChart2, Cpu, Activity, Settings as SettingsIcon, CornerDownLeft,
  Plus, Edit2, Trash2, ChevronDown, History
} from 'lucide-react';
import { createChart, ColorType, IChartApi, ISeriesApi } from 'lightweight-charts';

type Tab = 'dashboard' | 'bots' | 'signal' | 'browser' | 'settings';

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [wsConnected, setWsConnected] = useState(false);
  const [currentPrice, setCurrentPrice] = useState<number>(60000.00);
  const wsRef = useRef<WebSocket | null>(null);

  // Chart Refs
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);

  // --- WebSocket Connection ---
  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ action: 'REGISTER_DASHBOARD' }));
      setWsConnected(true);
    };
    
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.action === 'MARKET_DATA') {
          setCurrentPrice(msg.price);
          // Update chart if it exists
          if (seriesRef.current) {
            const time = Math.floor(msg.timestamp / 1000);
            seriesRef.current.update({
              time,
              open: msg.price - 5,
              high: msg.price + 10,
              low: msg.price - 10,
              close: msg.price
            });
          }
        }
      } catch (e) {
        console.error(e);
      }
    };

    ws.onclose = () => {
      setWsConnected(false);
    };

    return () => {
      ws.close();
    };
  }, []);

  // --- Chart Initialization ---
  useEffect(() => {
    if (activeTab === 'dashboard' && chartContainerRef.current && !chartRef.current) {
      chartRef.current = createChart(chartContainerRef.current, {
        layout: {
          background: { type: ColorType.Solid, color: 'transparent' },
          textColor: '#8B95A5',
        },
        grid: {
          vertLines: { color: 'rgba(43, 43, 67, 0.5)' },
          horzLines: { color: 'rgba(43, 43, 67, 0.5)' },
        },
        timeScale: {
          timeVisible: true,
          secondsVisible: false,
        },
        height: 300,
      });

      seriesRef.current = chartRef.current.addCandlestickSeries({
        upColor: '#26a69a',
        downColor: '#ef5350',
        borderVisible: false,
        wickUpColor: '#26a69a',
        wickDownColor: '#ef5350',
      });

      // Add some dummy data
      const dummyData = [];
      let time = Math.floor(Date.now() / 1000) - 100 * 60;
      let price = 60000;
      for (let i = 0; i < 100; i++) {
        price += (Math.random() - 0.5) * 50;
        dummyData.push({
          time: time + i * 60,
          open: price - 10,
          high: price + 20,
          low: price - 20,
          close: price
        });
      }
      seriesRef.current.setData(dummyData);
    }

    return () => {
      if (chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null;
      }
    };
  }, [activeTab]);

  // --- Render Tabs ---

  const renderDashboardTab = () => (
    <div className="flex flex-col gap-6 animate-in fade-in duration-300 pb-20">
      {/* Header Info */}
      <div className="flex justify-between items-start">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-wide">Bitcoin OTC</h2>
          <p className="text-[#8B95A5] text-sm font-medium">BTC_USD</p>
        </div>
        <div className="text-right">
          <div className="text-2xl font-bold text-white font-mono">
            {currentPrice.toFixed(2)}
          </div>
          <div className="flex items-center justify-end gap-2 mt-1">
            <span className="text-[#8B95A5] text-xs font-medium uppercase tracking-wider">Live Price</span>
            <div className="flex items-center gap-1.5 bg-[#1A2030] px-2.5 py-1 rounded-full border border-[#2A3040]">
              <div className="w-2 h-2 rounded-full bg-gray-500"></div>
              <span className="text-gray-400 text-xs font-bold">IDLE</span>
            </div>
          </div>
        </div>
      </div>

      {/* Chart Controls & Area */}
      <div className="bg-[#0F1423] border border-[#1A2030] rounded-2xl p-4">
        {/* Timeframes */}
        <div className="flex bg-[#1A2030] rounded-lg p-1 mb-4 overflow-x-auto hide-scrollbar">
          {['5s', '10s', '15s', '30s', '1m', '2m', '5m'].map((tf) => (
            <button 
              key={tf}
              className={`flex-1 min-w-[40px] py-1.5 text-sm font-medium rounded-md transition-colors ${tf === '1m' ? 'bg-[#0066FF] text-white' : 'text-[#8B95A5] hover:text-white'}`}
            >
              {tf}
            </button>
          ))}
        </div>

        {/* Chart Type & Status */}
        <div className="flex justify-between items-center mb-4">
          <div className="flex bg-[#1A2030] rounded-lg p-1">
            <button className="px-4 py-1.5 text-sm font-medium rounded-md bg-[#2A3040] text-white">Candle</button>
            <button className="px-4 py-1.5 text-sm font-medium rounded-md text-[#8B95A5] hover:text-white">Area</button>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-gray-600"></div>
            <span className="text-[#8B95A5] text-sm font-medium">PAUSED</span>
          </div>
        </div>

        {/* Chart Container */}
        <div className="relative w-full h-[300px] bg-[#0A0D14] rounded-xl border border-[#1A2030] overflow-hidden">
          <div ref={chartContainerRef} className="absolute inset-0" />
          {/* Fake TradingView Logo */}
          <div className="absolute bottom-2 left-2 opacity-50">
            <svg viewBox="0 0 28 21" width="28" height="21" xmlns="http://www.w3.org/2000/svg">
              <path d="M12 0h-4v21h4v-21z" fill="#fff"></path>
              <path d="M28 0h-12v6h12v-6z" fill="#fff"></path>
              <path d="M28 7h-12v6h12v-6z" fill="#fff"></path>
              <path d="M28 14h-12v7h12v-7z" fill="#fff"></path>
            </svg>
          </div>
        </div>
      </div>

      {/* Technical Indicators */}
      <div>
        <h3 className="text-[#8B95A5] text-xs font-bold uppercase tracking-wider mb-3">Technical Indicators</h3>
        <div className="space-y-3">
          {/* RSI */}
          <div className="bg-[#0F1423] border border-[#1A2030] rounded-2xl p-4">
            <div className="flex justify-between items-center mb-6">
              <span className="text-[#8B95A5] text-sm font-medium">RSI (14)</span>
              <span className="text-white font-bold">—</span>
            </div>
            <div className="text-right text-xs text-[#8B95A5] italic mb-2">Calculating...</div>
            <div className="space-y-1.5">
              <div className="w-full border-t border-dashed border-red-500/50"></div>
              <div className="w-full border-t border-dashed border-blue-500/50"></div>
              <div className="w-full border-t border-dashed border-green-500/50"></div>
            </div>
          </div>

          {/* MACD */}
          <div className="bg-[#0F1423] border border-[#1A2030] rounded-2xl p-4">
            <div className="flex justify-between items-center mb-6">
              <span className="text-[#8B95A5] text-sm font-medium">MACD (12,26,9)</span>
              <span className="text-white font-bold"></span>
            </div>
            <div className="text-right text-xs text-[#8B95A5] italic">Calculating...</div>
          </div>

          {/* STOCH */}
          <div className="bg-[#0F1423] border border-[#1A2030] rounded-2xl p-4">
            <div className="flex justify-between items-center mb-6">
              <span className="text-[#8B95A5] text-sm font-medium">STOCH (14,3)</span>
              <span className="text-white font-bold"></span>
            </div>
            <div className="text-right text-xs text-[#8B95A5] italic mb-2">Calculating...</div>
            <div className="space-y-1.5">
              <div className="w-full border-t border-dashed border-red-500/50"></div>
              <div className="w-full border-t border-dashed border-blue-500/50"></div>
              <div className="w-full border-t border-dashed border-green-500/50"></div>
            </div>
          </div>
        </div>
      </div>

      {/* Backend Stream Log */}
      <div>
        <h3 className="text-[#8B95A5] text-xs font-bold uppercase tracking-wider mb-3">Backend Stream Log</h3>
        <div className="bg-[#0A0D14] border border-[#1A2030] rounded-xl overflow-hidden font-mono text-sm">
          <div className="bg-[#121622] px-4 py-2 flex items-center justify-between border-b border-[#1A2030]">
            <div className="flex gap-1.5">
              <div className="w-3 h-3 rounded-full bg-red-500"></div>
              <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
              <div className="w-3 h-3 rounded-full bg-green-500"></div>
            </div>
            <div className="text-green-500 text-xs flex items-center gap-2">
              <span>&gt;_ aibots — backend@ws-stream</span>
            </div>
            <div className="text-[#8B95A5] text-xs">0 lines</div>
          </div>
          <div className="p-4 text-green-500 h-32 overflow-y-auto">
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-4 bg-green-500"></div>
              <span>waiting for backend connection...</span>
              <div className="w-2 h-4 bg-green-500 animate-pulse"></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const renderBotsTab = () => (
    <div className="flex flex-col gap-8 animate-in fade-in duration-300 pb-20">
      {/* Trading Bots Section */}
      <div>
        <h2 className="text-xl font-bold text-white tracking-wide mb-4">Trading Bots</h2>
        <div className="space-y-4">
          {/* Karen Bot */}
          <div className="bg-[#0F1423] border border-[#1A2030] rounded-2xl overflow-hidden">
            <div className="p-4 flex justify-between items-center border-b border-[#1A2030]">
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-gray-500"></div>
                <span className="text-white font-bold text-lg">Karen</span>
                <span className="bg-[#1A2030] text-[#8B95A5] text-xs px-2 py-1 rounded font-medium">MACD</span>
              </div>
              <button className="bg-[#0066FF] hover:bg-blue-600 text-white px-6 py-2 rounded-lg font-medium transition-colors">
                Activate
              </button>
            </div>
            <div className="p-4 flex justify-between items-center cursor-pointer hover:bg-[#1A2030]/50 transition-colors">
              <span className="text-[#8B95A5] text-sm">Bot Parameters</span>
              <ChevronDown className="w-5 h-5 text-[#8B95A5]" />
            </div>
          </div>

          {/* Aryan Bot */}
          <div className="bg-[#0F1423] border border-[#1A2030] rounded-2xl overflow-hidden">
            <div className="p-4 flex justify-between items-center border-b border-[#1A2030]">
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-gray-500"></div>
                <span className="text-white font-bold text-lg">Aryan</span>
                <span className="bg-[#1A2030] text-[#8B95A5] text-xs px-2 py-1 rounded font-medium">RSI</span>
              </div>
              <button className="bg-[#0066FF] hover:bg-blue-600 text-white px-6 py-2 rounded-lg font-medium transition-colors">
                Activate
              </button>
            </div>
            <div className="p-4 flex justify-between items-center cursor-pointer hover:bg-[#1A2030]/50 transition-colors">
              <span className="text-[#8B95A5] text-sm">Bot Parameters</span>
              <ChevronDown className="w-5 h-5 text-[#8B95A5]" />
            </div>
          </div>
        </div>
      </div>

      {/* Pine Scripts Section */}
      <div>
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold text-white tracking-wide">Bot Pine Scripts</h2>
          <button className="bg-[#0066FF] hover:bg-blue-600 text-white px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-2">
            <Plus className="w-4 h-4" /> New Bot
          </button>
        </div>
        <div className="space-y-4">
          {/* Karen Script */}
          <div className="bg-[#0F1423] border border-[#1A2030] rounded-2xl overflow-hidden">
            <div className="p-4 flex justify-between items-center border-b border-[#1A2030]">
              <div className="flex items-center gap-3">
                <Edit2 className="w-5 h-5 text-[#0066FF]" />
                <span className="text-white font-bold text-lg">Karen</span>
              </div>
              <div className="flex items-center gap-3">
                <button className="bg-[#1A2030] hover:bg-[#2A3040] text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">
                  Edit Script
                </button>
                <button className="text-red-500 hover:bg-red-500/10 p-2 rounded-lg transition-colors">
                  <Trash2 className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-[#0A0D14] font-mono text-sm text-[#8B95A5]">
              //@version=5 (+3 lines)
            </div>
          </div>

          {/* Aryan Script */}
          <div className="bg-[#0F1423] border border-[#1A2030] rounded-2xl overflow-hidden">
            <div className="p-4 flex justify-between items-center border-b border-[#1A2030]">
              <div className="flex items-center gap-3">
                <Edit2 className="w-5 h-5 text-[#0066FF]" />
                <span className="text-white font-bold text-lg">Aryan</span>
              </div>
              <div className="flex items-center gap-3">
                <button className="bg-[#1A2030] hover:bg-[#2A3040] text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">
                  Edit Script
                </button>
                <button className="text-red-500 hover:bg-red-500/10 p-2 rounded-lg transition-colors">
                  <Trash2 className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-[#0A0D14] font-mono text-sm text-[#8B95A5]">
              //@version=5 (+3 lines)
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const renderSignalTab = () => (
    <div className="flex flex-col gap-6 animate-in fade-in duration-300 pb-20">
      {/* Top Status Card */}
      <div className="bg-[#0F1423] border border-[#1A2030] rounded-2xl p-4 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 rounded-full bg-red-500"></div>
          <div>
            <h3 className="text-white font-bold">Active: None</h3>
            <p className="text-[#8B95A5] text-sm italic">Other bots frozen</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-[#8B95A5] text-xs uppercase tracking-wider">Session</p>
            <p className="text-white font-mono font-bold text-lg">00:00</p>
          </div>
          <button className="bg-[#1A2030] p-3 rounded-xl text-white hover:bg-[#2A3040] transition-colors">
            <History className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Pills */}
      <div className="flex gap-2 overflow-x-auto hide-scrollbar">
        <div className="bg-[#0F1423] border border-[#1A2030] px-4 py-2 rounded-xl text-[#8B95A5] text-sm whitespace-nowrap">
          RSI <span className="text-white ml-1">—</span>
        </div>
        <div className="bg-[#0F1423] border border-[#1A2030] px-4 py-2 rounded-xl text-[#8B95A5] text-sm whitespace-nowrap">
          MACD hist <span className="text-white ml-1">—</span>
        </div>
        <div className="bg-[#0F1423] border border-[#1A2030] px-4 py-2 rounded-xl text-[#8B95A5] text-sm whitespace-nowrap">
          Stoch %K <span className="text-white ml-1">—</span>
        </div>
        <div className="bg-[#0F1423] border border-[#1A2030] px-4 py-2 rounded-xl text-[#8B95A5] text-sm whitespace-nowrap">
          Price <span className="text-white font-mono ml-1">{currentPrice.toFixed(2)}</span>
        </div>
      </div>

      {/* Trade Duration */}
      <div className="bg-[#0F1423] border border-[#1A2030] rounded-2xl p-4">
        <h3 className="text-[#8B95A5] text-xs font-bold uppercase tracking-wider mb-3">Trade Duration</h3>
        <div className="flex gap-3">
          <div className="bg-[#0A0D14] border border-[#1A2030] rounded-xl px-4 py-3 flex-1">
            <input 
              type="text" 
              defaultValue="60" 
              className="bg-transparent text-white font-mono text-lg w-full outline-none"
            />
          </div>
          <div className="bg-[#0A0D14] border border-[#1A2030] rounded-xl px-4 py-3 flex items-center gap-2 cursor-pointer">
            <span className="text-white">sec</span>
            <ChevronDown className="w-4 h-4 text-[#8B95A5]" />
          </div>
        </div>
      </div>

      {/* Big Circular UI */}
      <div className="flex justify-center items-center py-8">
        <div className="relative w-64 h-64 rounded-full border-[2px] border-dashed border-[#1A2030] flex items-center justify-center">
          <div className="absolute inset-2 rounded-full border-[4px] border-[#0F1423] flex items-center justify-center bg-[#0A0D14]">
            <div className="absolute inset-2 rounded-full border border-[#1A2030] flex flex-col items-center justify-center">
              <span className="text-[#8B95A5] text-xs font-bold uppercase tracking-widest mb-2">System Signal</span>
              <span className="text-4xl font-bold text-[#2A3040] tracking-wider">PAUSED</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Stats */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-[#0F1423] border border-[#1A2030] rounded-2xl p-4 flex flex-col items-center justify-center gap-2">
          <div className="flex items-center gap-2 text-[#8B95A5] text-xs font-bold uppercase tracking-wider">
            <Activity className="w-4 h-4" /> Accuracy
          </div>
          <div className="text-3xl font-bold text-[#00E676]">0%</div>
        </div>
        <div className="bg-[#0F1423] border border-[#1A2030] rounded-2xl p-4 flex flex-col items-center justify-center gap-2">
          <div className="flex items-center gap-2 text-[#8B95A5] text-xs font-bold uppercase tracking-wider">
            <BarChart2 className="w-4 h-4" /> Trades
          </div>
          <div className="text-3xl font-bold text-white">0</div>
        </div>
      </div>
    </div>
  );

  const renderBrowserTab = () => (
    <div className="flex flex-col h-full animate-in fade-in duration-300 pb-20">
      <div className="flex justify-between items-center mb-4">
        <div className="flex items-center gap-2">
          <Globe className="w-6 h-6 text-[#0066FF]" />
          <h2 className="text-xl font-bold text-white tracking-wide">Remote Browser</h2>
        </div>
        <button className="flex items-center gap-2 bg-[#1A2030] hover:bg-[#2A3040] px-3 py-2 rounded-lg text-sm font-medium transition-colors text-white">
          <Camera className="w-4 h-4" />
          Refresh Screen
        </button>
      </div>

      <div className="bg-[#0F1423] border border-[#1A2030] rounded-2xl p-4 flex-1 flex flex-col">
        <div className="bg-[#0A1930] border border-[#1A3A60] rounded-xl p-4 mb-4 flex items-start gap-3">
          <Send className="w-5 h-5 text-[#0066FF] shrink-0 mt-0.5" />
          <p className="text-[#8BA5D5] text-sm leading-relaxed">
            <span className="font-semibold text-[#0066FF]">Interactive Mode:</span> You can click directly on the image below to interact with the headless browser. Use the text box below to type into focused fields.
          </p>
        </div>

        <div className="bg-black rounded-xl flex-1 flex flex-col items-center justify-center mb-4 min-h-[300px] border border-[#1A2030]">
          <RefreshCw className={`w-10 h-10 text-gray-600 mb-4 ${wsConnected ? 'animate-spin text-[#0066FF]' : ''}`} />
          <p className="text-gray-500 italic font-serif">
            {wsConnected ? "Connected to Kiwi Extension..." : "Waiting for browser feed..."}
          </p>
        </div>

        <div className="flex gap-2">
          <div className="flex-1 bg-[#0A0D14] rounded-xl flex items-center px-3 border border-[#1A2030]">
            <Keyboard className="w-5 h-5 text-gray-500 mr-2" />
            <input 
              type="text" 
              placeholder="Type text to" 
              className="bg-transparent border-none outline-none text-white w-full placeholder-gray-600 text-sm font-serif italic"
            />
          </div>
          <button className="bg-[#0066FF] hover:bg-blue-600 text-white px-6 py-3 rounded-xl font-medium text-sm transition-colors">
            Send Text
          </button>
          <button className="bg-[#1A2030] hover:bg-[#2A3040] text-white px-6 py-3 rounded-xl font-medium text-sm transition-colors flex items-center gap-2">
            Enter <CornerDownLeft className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col h-screen bg-[#0A0D14] text-gray-100 font-sans">
      {/* Top App Bar */}
      <header className="flex justify-between items-center p-4 border-b border-[#1A2030] bg-[#0A0D14] sticky top-0 z-50">
        <div className="flex items-center gap-3">
          {/* Logo */}
          <div className="w-8 h-8 flex items-center justify-center">
            <svg viewBox="0 0 24 24" fill="none" className="w-full h-full text-[#0066FF]">
              <path d="M12 2L2 22h20L12 2z" fill="currentColor" opacity="0.2"/>
              <path d="M12 2L2 22h8l4-10 4 10h4L12 2z" fill="currentColor"/>
            </svg>
          </div>
          <h1 className="text-xl font-bold tracking-wide text-white">AIBots</h1>
        </div>
        <div className="flex items-center gap-4">
          <button className="text-[#8B95A5] hover:text-white transition-colors">
            <Bell className="w-6 h-6" />
          </button>
          <div className="w-9 h-9 rounded-full bg-[#1A2030] overflow-hidden border border-[#2A3040] flex items-center justify-center">
            <div className="w-5 h-5 text-[#8B95A5]">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                <circle cx="12" cy="7" r="4"></circle>
              </svg>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto p-4">
        {activeTab === 'dashboard' && renderDashboardTab()}
        {activeTab === 'bots' && renderBotsTab()}
        {activeTab === 'signal' && renderSignalTab()}
        {activeTab === 'browser' && renderBrowserTab()}
        {activeTab === 'settings' && (
          <div className="flex items-center justify-center h-full text-[#8B95A5]">
            <p className="capitalize">Settings Page Content</p>
          </div>
        )}
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 flex justify-around items-center p-3 border-t border-[#1A2030] bg-[#0A0D14] pb-safe z-50">
        <button onClick={() => setActiveTab('dashboard')} className={`flex flex-col items-center gap-1.5 ${activeTab === 'dashboard' ? 'text-[#0066FF]' : 'text-[#8B95A5] hover:text-gray-300'}`}>
          <BarChart2 className="w-6 h-6" />
          <span className="text-[10px] font-medium tracking-wide">Dashboard</span>
        </button>
        <button onClick={() => setActiveTab('bots')} className={`flex flex-col items-center gap-1.5 ${activeTab === 'bots' ? 'text-[#0066FF]' : 'text-[#8B95A5] hover:text-gray-300'}`}>
          <Cpu className="w-6 h-6" />
          <span className="text-[10px] font-medium tracking-wide">Bots</span>
        </button>
        <button onClick={() => setActiveTab('signal')} className={`flex flex-col items-center gap-1.5 ${activeTab === 'signal' ? 'text-[#0066FF]' : 'text-[#8B95A5] hover:text-gray-300'}`}>
          <Activity className="w-6 h-6" />
          <span className="text-[10px] font-medium tracking-wide">Signal</span>
        </button>
        <button onClick={() => setActiveTab('browser')} className={`flex flex-col items-center gap-1.5 ${activeTab === 'browser' ? 'text-[#0066FF]' : 'text-[#8B95A5] hover:text-gray-300'}`}>
          <Globe className="w-6 h-6" />
          <span className="text-[10px] font-medium tracking-wide">Browser</span>
        </button>
        <button onClick={() => setActiveTab('settings')} className={`flex flex-col items-center gap-1.5 ${activeTab === 'settings' ? 'text-[#0066FF]' : 'text-[#8B95A5] hover:text-gray-300'}`}>
          <SettingsIcon className="w-6 h-6" />
          <span className="text-[10px] font-medium tracking-wide">Settings</span>
        </button>
      </nav>
    </div>
  );
}
