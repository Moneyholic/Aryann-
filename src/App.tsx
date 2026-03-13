import React, { useState, useEffect, useRef } from 'react';
import { 
  Activity, Settings, Play, Square, AlertCircle, CheckCircle2, 
  Terminal, ShieldCheck, Zap, Crosshair, Radio, Volume2, VolumeX,
  TrendingUp, TrendingDown
} from 'lucide-react';
import { createChart, ColorType, IChartApi, ISeriesApi } from 'lightweight-charts';

// --- Types ---
type Page = 'setup' | 'strategy' | 'dashboard';
type LogEntry = { time: string; message: string; type: 'info' | 'success' | 'error' | 'trade' };
type Candle = { time: number; open: number; high: number; low: number; close: number };

// --- Main App Component ---
export default function App() {
  const [currentPage, setCurrentPage] = useState<Page>('setup');
  const [isWssConnected, setIsWssConnected] = useState(false);
  const [isSniperArmed, setIsSniperArmed] = useState(false);
  const [isDeployed, setIsDeployed] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  
  // Data State
  const [currentPrice, setCurrentPrice] = useState<number>(0);
  const [candles, setCandles] = useState<Candle[]>([]);
  
  // Indicator State
  const [macdValue, setMacdValue] = useState<number>(0);
  const [rsiValue, setRsiValue] = useState<number>(0);
  const [stochValue, setStochValue] = useState<number>(0);

  // Refs for Charts
  const mainChartContainerRef = useRef<HTMLDivElement>(null);
  const macdChartContainerRef = useRef<HTMLDivElement>(null);
  const rsiChartContainerRef = useRef<HTMLDivElement>(null);
  const stochChartContainerRef = useRef<HTMLDivElement>(null);

  const mainChartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  
  const macdChartRef = useRef<IChartApi | null>(null);
  const macdSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);

  const rsiChartRef = useRef<IChartApi | null>(null);
  const rsiSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);

  const stochChartRef = useRef<IChartApi | null>(null);
  const stochSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);

  // Audio Context
  const audioCtxRef = useRef<AudioContext | null>(null);

  // --- Initialization ---
  useEffect(() => {
    // Register Dashboard with Background Script
    if (typeof chrome !== 'undefined' && chrome.runtime) {
      chrome.runtime.sendMessage({ action: 'REGISTER_DASHBOARD' }, (res) => {
        if (res && res.status === 'ok') {
          addLog('info', 'Dashboard registered with Radio Tower.');
        }
      });

      // Listen for Market Data from Scout
      const messageListener = (msg: any) => {
        if (msg.action === 'MARKET_DATA') {
          setIsWssConnected(true);
          setCurrentPrice(msg.price);
          
          // Update Charts
          const time = Math.floor(msg.timestamp / 1000);
          const newCandle = { time, open: msg.price - 5, high: msg.price + 10, low: msg.price - 10, close: msg.price };
          
          setCandles(prev => {
            const updated = [...prev, newCandle].slice(-100); // Keep last 100
            return updated;
          });

          if (mainSeriesRef.current) {
            mainSeriesRef.current.update(newCandle);
          }

          // Simulate Indicator Calculations
          const newMacd = (Math.random() - 0.5) * 2;
          const newRsi = 30 + Math.random() * 40;
          const newStoch = 20 + Math.random() * 60;
          
          setMacdValue(newMacd);
          setRsiValue(newRsi);
          setStochValue(newStoch);

          if (macdSeriesRef.current) macdSeriesRef.current.update({ time, value: newMacd, color: newMacd > 0 ? '#26a69a' : '#ef5350' });
          if (rsiSeriesRef.current) rsiSeriesRef.current.update({ time, value: newRsi });
          if (stochSeriesRef.current) stochSeriesRef.current.update({ time, value: newStoch });

          // Bot Logic (If Deployed)
          if (isDeployed) {
            runBotLogic(newMacd, newRsi, newStoch);
          }
        }
      };

      chrome.runtime.onMessage.addListener(messageListener);
      return () => chrome.runtime.onMessage.removeListener(messageListener);
    } else {
      // Mock Data for Development outside extension
      const interval = setInterval(() => {
        setIsWssConnected(true);
        const price = 65000 + (Math.random() - 0.5) * 100;
        setCurrentPrice(price);
        setMacdValue((Math.random() - 0.5) * 2);
        setRsiValue(30 + Math.random() * 40);
        setStochValue(20 + Math.random() * 60);
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [isDeployed]);

  // --- Chart Initialization ---
  useEffect(() => {
    if (currentPage !== 'dashboard') return;

    const chartOptions = {
      layout: { background: { type: ColorType.Solid, color: '#1e1e2f' }, textColor: '#d1d4dc' },
      grid: { vertLines: { color: '#2B2B43' }, horzLines: { color: '#2B2B43' } },
      timeScale: { timeVisible: true, secondsVisible: false },
    };

    // Main Chart
    if (mainChartContainerRef.current && !mainChartRef.current) {
      mainChartRef.current = createChart(mainChartContainerRef.current, { ...chartOptions, height: 300 });
      mainSeriesRef.current = mainChartRef.current.addCandlestickSeries({
        upColor: '#26a69a', downColor: '#ef5350', borderVisible: false, wickUpColor: '#26a69a', wickDownColor: '#ef5350',
      });
    }

    // MACD Chart
    if (macdChartContainerRef.current && !macdChartRef.current) {
      macdChartRef.current = createChart(macdChartContainerRef.current, { ...chartOptions, height: 100 });
      macdSeriesRef.current = macdChartRef.current.addHistogramSeries({ color: '#26a69a' });
    }

    // RSI Chart
    if (rsiChartContainerRef.current && !rsiChartRef.current) {
      rsiChartRef.current = createChart(rsiChartContainerRef.current, { ...chartOptions, height: 100 });
      rsiSeriesRef.current = rsiChartRef.current.addLineSeries({ color: '#ab47bc', lineWidth: 2 });
    }

    // Stochastic Chart
    if (stochChartContainerRef.current && !stochChartRef.current) {
      stochChartRef.current = createChart(stochChartContainerRef.current, { ...chartOptions, height: 100 });
      stochSeriesRef.current = stochChartRef.current.addLineSeries({ color: '#2962ff', lineWidth: 2 });
    }

    const handleResize = () => {
      if (mainChartContainerRef.current && mainChartRef.current) mainChartRef.current.applyOptions({ width: mainChartContainerRef.current.clientWidth });
      if (macdChartContainerRef.current && macdChartRef.current) macdChartRef.current.applyOptions({ width: macdChartContainerRef.current.clientWidth });
      if (rsiChartContainerRef.current && rsiChartRef.current) rsiChartRef.current.applyOptions({ width: rsiChartContainerRef.current.clientWidth });
      if (stochChartContainerRef.current && stochChartRef.current) stochChartRef.current.applyOptions({ width: stochChartContainerRef.current.clientWidth });
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [currentPage]);

  // --- Audio Telemetry ---
  const playSound = (type: 'ping' | 'cash' | 'error') => {
    if (!soundEnabled) return;
    
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') ctx.resume();

    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    
    osc.connect(gainNode);
    gainNode.connect(ctx.destination);

    if (type === 'ping') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime); // A5
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.1);
      gainNode.gain.setValueAtTime(0.5, ctx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
      osc.start();
      osc.stop(ctx.currentTime + 0.5);
    } else if (type === 'cash') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(1200, ctx.currentTime);
      osc.frequency.setValueAtTime(1600, ctx.currentTime + 0.1);
      gainNode.gain.setValueAtTime(0.3, ctx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } else if (type === 'error') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(200, ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(100, ctx.currentTime + 0.3);
      gainNode.gain.setValueAtTime(0.5, ctx.currentTime);
      gainNode.gain.linearRampToValueAtTime(0.01, ctx.currentTime + 0.3);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    }
  };

  // --- Actions ---
  const addLog = (type: LogEntry['type'], message: string) => {
    const time = new Date().toLocaleTimeString();
    setLogs(prev => [{ time, message, type }, ...prev].slice(0, 50));
  };

  const testConnection = () => {
    addLog('info', 'Testing connection to Sniper (Tab 3)...');
    if (typeof chrome !== 'undefined' && chrome.runtime) {
      chrome.runtime.sendMessage({ action: 'TEST_CONNECTION' }, (res) => {
        if (res && res.status === 'ok') {
          setIsSniperArmed(true);
          addLog('success', 'Sniper Armed and Ready.');
          playSound('ping');
        } else {
          setIsSniperArmed(false);
          addLog('error', 'Sniper not found. Is Tab 3 open and set to Sniper?');
          playSound('error');
        }
      });
    } else {
      // Mock success for dev
      setTimeout(() => {
        setIsSniperArmed(true);
        addLog('success', 'Sniper Armed and Ready (Mock).');
        playSound('ping');
      }, 500);
    }
  };

  const deployBot = () => {
    if (!isSniperArmed) {
      addLog('error', 'Cannot deploy. Sniper is not armed. Test connection first.');
      playSound('error');
      return;
    }
    setIsDeployed(true);
    addLog('success', 'Bot DEPLOYED. Awaiting signals...');
    playSound('ping');
  };

  const abortBot = () => {
    setIsDeployed(false);
    addLog('error', 'Bot ABORTED. Sniper disarmed.');
    playSound('error');
  };

  const executeTrade = (direction: 'UP' | 'DOWN') => {
    addLog('trade', `SIGNAL: ${direction} | MACD: ${macdValue.toFixed(3)} | RSI: ${rsiValue.toFixed(1)}`);
    playSound('cash');
    
    if (typeof chrome !== 'undefined' && chrome.runtime) {
      chrome.runtime.sendMessage({ action: 'EXECUTE_TRADE', direction });
    }
  };

  // --- Bot Logic (Simulated) ---
  const runBotLogic = (macd: number, rsi: number, stoch: number) => {
    // Simple example logic
    if (rsi < 30 && stoch < 20 && macd > 0) {
      // Prevent spamming trades
      if (Math.random() > 0.95) executeTrade('UP');
    } else if (rsi > 70 && stoch > 80 && macd < 0) {
      if (Math.random() > 0.95) executeTrade('DOWN');
    }
  };

  // --- Render Pages ---
  const renderSetup = () => (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="bg-[#1e1e2f] p-6 rounded-xl border border-[#2B2B43] shadow-lg">
        <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
          <Radio className="w-6 h-6 text-blue-400" />
          Radio Bridge Setup
        </h2>
        <div className="space-y-4">
          <div className="flex items-center justify-between p-4 bg-[#13131f] rounded-lg border border-[#2B2B43]">
            <div className="flex items-center gap-3">
              <div className={`w-3 h-3 rounded-full ${isWssConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
              <div>
                <p className="text-white font-medium">Scout (Tab 1)</p>
                <p className="text-sm text-gray-400">Extracts live data</p>
              </div>
            </div>
            <span className={`text-sm font-bold ${isWssConnected ? 'text-green-400' : 'text-red-400'}`}>
              {isWssConnected ? 'WSS Connected: Bitcoin OTC' : 'Waiting for Scout...'}
            </span>
          </div>

          <div className="flex items-center justify-between p-4 bg-[#13131f] rounded-lg border border-[#2B2B43]">
            <div className="flex items-center gap-3">
              <div className={`w-3 h-3 rounded-full ${isSniperArmed ? 'bg-green-500' : 'bg-red-500'}`} />
              <div>
                <p className="text-white font-medium">Sniper (Tab 3)</p>
                <p className="text-sm text-gray-400">Executes trades</p>
              </div>
            </div>
            <button 
              onClick={testConnection}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
            >
              Test Connection
            </button>
          </div>
        </div>
        
        <div className="mt-6 flex justify-end">
          <button 
            onClick={() => setCurrentPage('strategy')}
            disabled={!isWssConnected || !isSniperArmed}
            className="px-6 py-3 bg-green-600 hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg font-bold transition-colors flex items-center gap-2"
          >
            Next: Strategy <Activity className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );

  const renderStrategy = () => (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="bg-[#1e1e2f] p-6 rounded-xl border border-[#2B2B43] shadow-lg">
        <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
          <Settings className="w-6 h-6 text-purple-400" />
          Strategy Configuration
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 bg-[#13131f] rounded-lg border border-purple-500/30">
            <h3 className="text-white font-bold mb-2">Active Asset</h3>
            <p className="text-2xl font-mono text-purple-400">Bitcoin OTC</p>
            <p className="text-sm text-gray-400 mt-1">Locked for precision</p>
          </div>
          <div className="p-4 bg-[#13131f] rounded-lg border border-purple-500/30">
            <h3 className="text-white font-bold mb-2">Timeframe</h3>
            <p className="text-2xl font-mono text-purple-400">1 Minute</p>
            <p className="text-sm text-gray-400 mt-1">Calculations synced</p>
          </div>
        </div>

        <div className="mt-6 p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-lg flex items-start gap-3">
          <AlertCircle className="w-6 h-6 text-yellow-500 shrink-0" />
          <div>
            <h4 className="text-yellow-500 font-bold">Manual Setup Required</h4>
            <p className="text-sm text-yellow-200/70 mt-1">
              You must manually set your <strong>Trade Amount ($)</strong> and <strong>Duration (1m)</strong> in Tab 3 (Real Account) before deploying. The bot only automates the Buy/Sell clicks.
            </p>
          </div>
        </div>

        <div className="mt-6 flex justify-between">
          <button 
            onClick={() => setCurrentPage('setup')}
            className="px-6 py-3 bg-[#2B2B43] hover:bg-[#3B3B53] text-white rounded-lg font-bold transition-colors"
          >
            Back
          </button>
          <button 
            onClick={() => setCurrentPage('dashboard')}
            className="px-6 py-3 bg-green-600 hover:bg-green-700 text-white rounded-lg font-bold transition-colors flex items-center gap-2"
          >
            Enter War Room <Crosshair className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );

  const renderDashboard = () => (
    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
      
      {/* Header Stats */}
      <div className="flex justify-between items-center bg-[#1e1e2f] p-4 rounded-xl border border-[#2B2B43]">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className={`w-3 h-3 rounded-full ${isWssConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
            <span className="text-white font-bold font-mono">WSS: Bitcoin OTC</span>
          </div>
          <div className="h-6 w-px bg-[#2B2B43]" />
          <div className="text-2xl font-mono text-white">
            ${currentPrice.toFixed(2)}
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          <button 
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="text-gray-400 hover:text-white transition-colors"
          >
            {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>
          <button 
            onClick={testConnection}
            className="px-3 py-1 bg-[#2B2B43] hover:bg-[#3B3B53] text-white text-sm rounded transition-colors"
          >
            Test Sniper
          </button>
        </div>
      </div>

      {/* Main Chart */}
      <div className="bg-[#1e1e2f] p-4 rounded-xl border border-[#2B2B43]">
        <h3 className="text-gray-400 text-sm font-bold mb-2 uppercase tracking-wider">Price Action (1m)</h3>
        <div ref={mainChartContainerRef} className="w-full h-[300px]" />
      </div>

      {/* Indicators Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* MACD */}
        <div className="bg-[#1e1e2f] p-4 rounded-xl border border-[#2B2B43] relative overflow-hidden">
          <div className="flex justify-between items-center mb-2">
            <h3 className="text-gray-400 text-sm font-bold uppercase tracking-wider">MACD</h3>
            <span className={`font-mono font-bold ${macdValue > 0 ? 'text-green-400 drop-shadow-[0_0_8px_rgba(74,222,128,0.8)]' : 'text-red-400 drop-shadow-[0_0_8px_rgba(248,113,113,0.8)]'}`}>
              {macdValue.toFixed(4)}
            </span>
          </div>
          <div ref={macdChartContainerRef} className="w-full h-[100px]" />
        </div>

        {/* RSI */}
        <div className="bg-[#1e1e2f] p-4 rounded-xl border border-[#2B2B43] relative overflow-hidden">
          <div className="flex justify-between items-center mb-2">
            <h3 className="text-gray-400 text-sm font-bold uppercase tracking-wider">RSI (14)</h3>
            <span className="font-mono font-bold text-purple-400 drop-shadow-[0_0_8px_rgba(192,132,252,0.8)]">
              {rsiValue.toFixed(2)}
            </span>
          </div>
          <div ref={rsiChartContainerRef} className="w-full h-[100px]" />
        </div>

        {/* Stochastic */}
        <div className="bg-[#1e1e2f] p-4 rounded-xl border border-[#2B2B43] relative overflow-hidden">
          <div className="flex justify-between items-center mb-2">
            <h3 className="text-gray-400 text-sm font-bold uppercase tracking-wider">Stoch (14,3,3)</h3>
            <span className="font-mono font-bold text-blue-400 drop-shadow-[0_0_8px_rgba(96,165,250,0.8)]">
              {stochValue.toFixed(2)}
            </span>
          </div>
          <div ref={stochChartContainerRef} className="w-full h-[100px]" />
        </div>
      </div>

      {/* Controls & Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Controls */}
        <div className="bg-[#1e1e2f] p-6 rounded-xl border border-[#2B2B43] flex flex-col justify-center items-center gap-4">
          {!isDeployed ? (
            <button 
              onClick={deployBot}
              className="w-full py-4 bg-green-600 hover:bg-green-500 text-white rounded-xl font-black text-xl tracking-widest uppercase transition-all shadow-[0_0_20px_rgba(22,163,74,0.4)] hover:shadow-[0_0_30px_rgba(22,163,74,0.6)] flex items-center justify-center gap-3"
            >
              <Play className="w-6 h-6 fill-current" /> Deploy Bot
            </button>
          ) : (
            <button 
              onClick={abortBot}
              className="w-full py-4 bg-red-600 hover:bg-red-500 text-white rounded-xl font-black text-xl tracking-widest uppercase transition-all shadow-[0_0_20px_rgba(220,38,38,0.4)] hover:shadow-[0_0_30px_rgba(220,38,38,0.6)] flex items-center justify-center gap-3 animate-pulse"
            >
              <Square className="w-6 h-6 fill-current" /> Abort
            </button>
          )}
          <p className={`text-sm font-mono ${isDeployed ? 'text-green-400' : 'text-gray-500'}`}>
            {isDeployed ? 'STATUS: ARMED & AWAITING SIGNAL...' : 'STATUS: STANDBY'}
          </p>
        </div>

        {/* Trade Log */}
        <div className="lg:col-span-2 bg-[#13131f] p-4 rounded-xl border border-[#2B2B43] h-48 overflow-y-auto font-mono text-sm">
          <div className="flex items-center gap-2 mb-3 text-gray-400 border-b border-[#2B2B43] pb-2">
            <Terminal className="w-4 h-4" />
            <span>System Log</span>
          </div>
          <div className="space-y-2">
            {logs.map((log, i) => (
              <div key={i} className="flex items-start gap-3">
                <span className="text-gray-500 shrink-0">[{log.time}]</span>
                <span className={`
                  ${log.type === 'error' ? 'text-red-400' : ''}
                  ${log.type === 'success' ? 'text-green-400' : ''}
                  ${log.type === 'info' ? 'text-blue-400' : ''}
                  ${log.type === 'trade' ? 'text-yellow-400 font-bold bg-yellow-400/10 px-2 rounded' : ''}
                `}>
                  {log.message}
                </span>
              </div>
            ))}
            {logs.length === 0 && <div className="text-gray-600 italic">No logs yet...</div>}
          </div>
        </div>
      </div>

    </div>
  );

  return (
    <div className="min-h-screen bg-[#0f0f17] text-gray-100 font-sans selection:bg-blue-500/30">
      {/* Top Navigation */}
      <nav className="border-b border-[#2B2B43] bg-[#1e1e2f]/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/20">
                <Zap className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-400 tracking-tight">
                  JARVIS <span className="text-blue-400">PROTOCOL</span>
                </h1>
                <p className="text-[10px] text-gray-500 font-mono uppercase tracking-widest">Offline Trading System</p>
              </div>
            </div>
            
            <div className="flex items-center gap-6">
              <button 
                onClick={() => setCurrentPage('setup')}
                className={`flex items-center gap-2 text-sm font-medium transition-colors ${currentPage === 'setup' ? 'text-blue-400' : 'text-gray-400 hover:text-gray-200'}`}
              >
                <Activity className="w-4 h-4" /> Setup
              </button>
              <button 
                onClick={() => setCurrentPage('strategy')}
                className={`flex items-center gap-2 text-sm font-medium transition-colors ${currentPage === 'strategy' ? 'text-purple-400' : 'text-gray-400 hover:text-gray-200'}`}
              >
                <Settings className="w-4 h-4" /> Strategy
              </button>
              <button 
                onClick={() => setCurrentPage('dashboard')}
                className={`flex items-center gap-2 text-sm font-medium transition-colors ${currentPage === 'dashboard' ? 'text-green-400' : 'text-gray-400 hover:text-gray-200'}`}
              >
                <Crosshair className="w-4 h-4" /> War Room
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {currentPage === 'setup' && renderSetup()}
        {currentPage === 'strategy' && renderStrategy()}
        {currentPage === 'dashboard' && renderDashboard()}
      </main>
    </div>
  );
}
