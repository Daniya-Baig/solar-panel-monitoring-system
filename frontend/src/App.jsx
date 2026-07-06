import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Sun, Zap, LayoutGrid, BarChart3, Bell, Settings, Activity, LogOut, Download, TrendingUp } from 'lucide-react';
import MetricCard from './components/MetricCard.jsx';
import SolarGrid from './components/SolarGrid.jsx';
import { PowerChart, PanelDetailChart, ForecastChart } from './components/TelemetryCharts.jsx';
import AlertConsole from './components/AlertConsole.jsx';
import ControlPanel from './components/ControlPanel.jsx';
import Login from './components/Login.jsx';
import {
  fetchPanels,
  fetchSummary,
  fetchHistorical,
  fetchAlerts,
  fetchPanelHistory,
  fetchForecast,
  createWebSocket,
  verifyToken,
  logout,
} from './api.js';

const weatherEmojis = {
  sunny: '☀️',
  cloudy: '⛅',
  rainy: '🌧️',
  night: '🌙',
};

function formatSimTime(hours) {
  const h = Math.floor(hours) % 24;
  const m = Math.round((hours % 1) * 60);
  const period = h >= 12 ? 'PM' : 'AM';
  const displayH = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${displayH}:${m.toString().padStart(2, '0')} ${period}`;
}

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [panels, setPanels] = useState([]);
  const [summary, setSummary] = useState(null);
  const [historical, setHistorical] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [selectedPanelId, setSelectedPanelId] = useState(null);
  const [panelHistory, setPanelHistory] = useState([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [toasts, setToasts] = useState([]);
  const [forecast, setForecast] = useState(null);
  const [chartTab, setChartTab] = useState('live');

  const wsRef = useRef(null);
  const knownAlertIdsRef = useRef(new Set());

  const addToast = useCallback((message, severity) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, severity }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  // ─── Check existing auth token on mount ──────────────────────────────────
  useEffect(() => {
    async function checkAuth() {
      const result = await verifyToken();
      if (result && result.valid) {
        setIsAuthenticated(true);
        setCurrentUser(result.user);
      }
      setAuthChecked(true);
    }
    checkAuth();
  }, []);

  // ─── Initial data load via REST ─────────────────────────────────────────
  useEffect(() => {
    if (!isAuthenticated) return;

    async function loadInitialData() {
      try {
        const [panelsData, summaryData, histData, alertsData] = await Promise.all([
          fetchPanels(),
          fetchSummary(),
          fetchHistorical(60),
          fetchAlerts(0),
        ]);
        setPanels(panelsData);
        setSummary(summaryData);
        setHistorical(histData);
        setAlerts(alertsData);
        knownAlertIdsRef.current = new Set(alertsData.map((a) => a.id));
        if (panelsData.length > 0) {
          setSelectedPanelId(panelsData[0].id);
        }
        setError(null);
      } catch (err) {
        console.error('Initial data load failed:', err);
        setError('Cannot connect to backend. Make sure the server and simulator are running.');
      } finally {
        setIsLoading(false);
      }
    }
    loadInitialData();
  }, [isAuthenticated]);

  // ─── WebSocket for live updates ─────────────────────────────────────────
  useEffect(() => {
    if (!isAuthenticated) return;

    const ws = createWebSocket((data) => {
      if (data.type === 'telemetry_update') {
        setPanels(data.panels);
        setSummary(data.summary);
        
        // Detect new alerts
        if (data.alerts) {
          data.alerts.forEach((alert) => {
            if (!knownAlertIdsRef.current.has(alert.id)) {
              knownAlertIdsRef.current.add(alert.id);
              addToast(alert.message, alert.severity);
            }
          });
        }
        setAlerts(data.alerts);
        setConnected(true);
        setError(null);

        // Append to historical chart data
        if (data.panels.length > 0 && data.panels[0].latestTelemetry) {
          const totalPower = data.panels.reduce((acc, p) => {
            return acc + (p.latestTelemetry ? parseFloat(p.latestTelemetry.power_w) : 0);
          }, 0);
          const avgIrradiance =
            data.panels.reduce((acc, p) => {
              return acc + (p.latestTelemetry ? parseFloat(p.latestTelemetry.irradiance) : 0);
            }, 0) / data.panels.length;
          const avgTemp =
            data.panels.reduce((acc, p) => {
              return acc + (p.latestTelemetry ? parseFloat(p.latestTelemetry.temp_c) : 0);
            }, 0) / data.panels.length;

          setHistorical((prev) => {
            const next = [
              ...prev,
              {
                timestamp: data.timestamp,
                total_power: totalPower,
                avg_irradiance: avgIrradiance,
                avg_temp: avgTemp,
              },
            ];
            // Keep last 60 data points
            return next.slice(-60);
          });
        }
      }
    });

    wsRef.current = ws;
    return () => ws.close();
  }, [isAuthenticated]);

  // ─── Fetch selected panel history ───────────────────────────────────────
  useEffect(() => {
    if (!isAuthenticated || !selectedPanelId) {
      setPanelHistory([]);
      return;
    }

    let cancelled = false;

    async function load() {
      try {
        const data = await fetchPanelHistory(selectedPanelId, 60);
        if (!cancelled) setPanelHistory(data);
      } catch (err) {
        console.error('Panel history load failed:', err);
      }
    }

    load();
    const interval = setInterval(load, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [selectedPanelId, isAuthenticated]);

  // ─── Fetch forecast data ────────────────────────────────────────────────
  useEffect(() => {
    if (!isAuthenticated) return;
    async function loadForecast() {
      try {
        const data = await fetchForecast();
        setForecast(data);
      } catch (err) {
        console.error('Forecast load failed:', err);
      }
    }
    loadForecast();
    const interval = setInterval(loadForecast, 60000);
    return () => clearInterval(interval);
  }, [isAuthenticated]);

  // ─── CSV Export ─────────────────────────────────────────────────────────
  const exportCSV = useCallback(() => {
    const rows = [['Timestamp', 'Total Power (W)', 'Avg Irradiance (W/m²)', 'Avg Temp (°C)']];
    historical.forEach((d) => {
      rows.push([
        d.timestamp,
        (parseFloat(d.total_power) || 0).toFixed(2),
        (parseFloat(d.avg_irradiance) || 0).toFixed(2),
        (parseFloat(d.avg_temp) || 0).toFixed(1),
      ]);
    });
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `solar_telemetry_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [historical]);

  const handleLoginSuccess = (user) => {
    setCurrentUser(user);
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    logout();
    setIsAuthenticated(false);
    setCurrentUser(null);
    setPanels([]);
    setSummary(null);
    setHistorical([]);
    setAlerts([]);
    setConnected(false);
    if (wsRef.current) wsRef.current.close();
  };

  // Show nothing until we've checked the stored token
  if (!authChecked) {
    return (
      <div className="app" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
          <Sun size={48} color="var(--accent-cyan)" style={{ animation: 'pulse-glow 2s infinite' }} />
        </div>
      </div>
    );
  }

  // Show Login screen if not authenticated
  if (!isAuthenticated) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  // ─── Weather Parsing ────────────────────────────────────────────────────
  const liveWeather = summary?.liveWeather;
  
  let weatherDesc = 'Syncing...';
  let weatherIcon = '☁️';
  let weatherTemp = '--';
  
  if (liveWeather) {
    weatherTemp = liveWeather.tempC;
    if (liveWeather.isDay === 0) {
      weatherDesc = 'Clear Night';
      weatherIcon = '🌙';
      if (liveWeather.cloudCover > 20) {
        weatherDesc = 'Cloudy Night';
        weatherIcon = '☁️';
      }
    } else {
      weatherDesc = 'Sunny';
      weatherIcon = '☀️';
      if (liveWeather.cloudCover > 80) {
        weatherDesc = 'Overcast';
        weatherIcon = '☁️';
      } else if (liveWeather.cloudCover > 30) {
        weatherDesc = 'Partly Cloudy';
        weatherIcon = '⛅';
      }
    }
  }

  const getSeason = () => {
    const month = new Date().getMonth();
    if (month >= 2 && month <= 4) return { name: 'Spring', icon: '🌸' };
    if (month >= 5 && month <= 7) return { name: 'Summer', icon: '🌻' };
    if (month >= 8 && month <= 10) return { name: 'Autumn', icon: '🍂' };
    return { name: 'Winter', icon: '❄️' };
  };
  const currentSeason = getSeason();

  // ─── Render ────────────────────────────────────────────────────────────
  const selectedPanel = panels.find((p) => p.id === selectedPanelId);

  // ─── Error state ────────────────────────────────────────────────────────
  if (error && panels.length === 0) {
    return (
      <div className="app">
        <div
          className="glass-card"
          style={{
            textAlign: 'center',
            padding: '60px 40px',
            maxWidth: '600px',
            margin: '80px auto',
          }}
        >
          <Sun size={48} color="var(--accent-orange)" style={{ marginBottom: '20px' }} />
          <h1 style={{ fontSize: '1.5rem', marginBottom: '12px', color: 'var(--text-heading)' }}>
            Solar Monitoring Dashboard
          </h1>
          <p style={{ color: 'var(--accent-red)', marginBottom: '20px', fontSize: '0.9rem' }}>
            {error}
          </p>
          <div
            style={{
              textAlign: 'left',
              background: 'var(--bg-glass)',
              padding: '20px',
              borderRadius: 'var(--radius-md)',
              fontSize: '0.85rem',
              color: 'var(--text-secondary)',
              lineHeight: '1.8',
            }}
          >
            <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
              Quick Start:
            </div>
            <code>cd database && npm install && npm run init && node simulator.js</code>
            <br />
            <code>cd backend && npm install && node server.js</code>
            <br />
            <code>cd frontend && npm install && npm run dev</code>
          </div>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="app" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
          <div style={{ display: 'inline-block', padding: '24px', background: 'var(--bg-card)', borderRadius: 'var(--radius-xl)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}>
            <Sun size={48} color="var(--accent-cyan)" style={{ marginBottom: '20px', animation: 'pulse-glow 2s infinite' }} />
            <h2 style={{ color: 'var(--text-heading)', fontSize: '1.2rem', marginBottom: '8px' }}>Initializing Dashboard...</h2>
            <p style={{ fontSize: '0.9rem' }}>Connecting to telemetry stream</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      {/* ─── Header ─────────────────────────────────────────────────── */}
      <header className="header" id="dashboard-header">
        <div className="header__brand">
          <div className="header__icon">
            <Sun size={24} />
          </div>
          <div>
            <div className="header__title">Solar Monitor</div>
            <div className="header__subtitle">Real-Time Panel Analytics Dashboard</div>
          </div>
        </div>
        <div className="header__status">
          <div className="header__weather-badge" title={`Live weather from Open-Meteo API. Cloud cover: ${liveWeather?.cloudCover || 0}%`}>
            <span>{weatherIcon}</span>
            {weatherDesc}
          </div>
          <div className="header__time">
            <span className="header__time-label">Live Temp</span>
            <span className="header__time-value">{weatherTemp}{weatherTemp !== '--' ? '°C' : ''}</span>
          </div>
          <div className="header__live-dot" title="Live data stream active" />
          <button className="header__logout-btn" onClick={handleLogout} title={`Logged in as ${currentUser?.username || 'admin'}`} id="logout-btn">
            <LogOut size={16} />
          </button>
        </div>
      </header>

      {/* ─── Metric Cards ───────────────────────────────────────────── */}
      <div className="metrics-row" id="metrics-row">
        <MetricCard
          label="Current Output"
          value={summary?.totalPowerNow?.toFixed(0) || '0'}
          unit="W"
          icon="power"
          color="green"
        />
        <MetricCard
          label="Efficiency"
          value={summary?.efficiency?.toFixed(1) || '0'}
          unit="%"
          icon="efficiency"
          color="blue"
        />
        <MetricCard
          label="Daily Yield"
          value={summary?.dailyYieldKwh?.toFixed(2) || '0'}
          unit="kWh"
          icon="yield"
          color="cyan"
        />
        <MetricCard
          label="Active Panels"
          value={`${summary?.activePanels || 0}/${summary?.totalPanels || 0}`}
          unit=""
          icon="panels"
          color="purple"
        />
        <MetricCard
          label="CO₂ Offset"
          value={summary?.co2OffsetKg?.toFixed(2) || '0'}
          unit="kg"
          icon="co2"
          color="green"
        />
        <MetricCard
          label="Active Alerts"
          value={summary?.activeAlerts || '0'}
          unit=""
          icon="alerts"
          color={summary?.activeAlerts > 0 ? 'red' : 'orange'}
        />
        <MetricCard
          label="Predicted Yield"
          value={forecast?.predictedYieldKwh?.toFixed(1) || '—'}
          unit="kWh"
          icon="yield"
          color="purple"
        />
      </div>

      {/* ─── Main Content ───────────────────────────────────────────── */}
      <div className="main-grid">
        <div className="main-grid__left">
          {/* Solar Panel Grid */}
          <div className="glass-card">
            <div className="section-title">
              <LayoutGrid size={18} />
              Panel Array Status
            </div>
            <SolarGrid
              panels={panels}
              onSelectPanel={setSelectedPanelId}
              selectedPanelId={selectedPanelId}
            />
          </div>

          {/* Power Generation Chart + Forecast (Tabbed) */}
          <div className="glass-card">
            <div className="section-title" style={{ justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {chartTab === 'live' ? <BarChart3 size={18} /> : <TrendingUp size={18} />}
                {chartTab === 'live' ? 'Power Generation' : '24h Production Forecast'}
              </div>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <div className="chart-tabs">
                  <button
                    className={`chart-tab ${chartTab === 'live' ? 'chart-tab--active' : ''}`}
                    onClick={() => setChartTab('live')}
                  >
                    Live
                  </button>
                  <button
                    className={`chart-tab ${chartTab === 'forecast' ? 'chart-tab--active' : ''}`}
                    onClick={() => setChartTab('forecast')}
                  >
                    Forecast
                  </button>
                </div>
                <button
                  className="export-btn"
                  onClick={exportCSV}
                  title="Export telemetry as CSV"
                  id="export-csv-btn"
                >
                  <Download size={14} />
                  CSV
                </button>
              </div>
            </div>
            {chartTab === 'live' ? (
              <PowerChart historicalData={historical} />
            ) : (
              <ForecastChart forecastData={forecast} />
            )}
          </div>
        </div>

        <div className="main-grid__right">
          {/* Control Panel */}
          <div className="glass-card">
            <div className="section-title">
              <Settings size={18} />
              Simulation Controls
            </div>
            <ControlPanel panels={panels} />
          </div>

          {/* Alert Console */}
          <div className="glass-card">
            <div className="section-title">
              <Bell size={18} />
              Alert Console
              {alerts.length > 0 && (
                <span className="section-title__badge">{alerts.length}</span>
              )}
            </div>
            <AlertConsole alerts={alerts} />
          </div>
        </div>
      </div>

      {/* ─── Bottom: Panel Detail Chart ─────────────────────────────── */}
      <div className="bottom-grid">
        <div className="glass-card">
          <div className="section-title">
            <Activity size={18} />
            {selectedPanel
              ? `${selectedPanel.name} — Live Telemetry`
              : 'Panel Detail — Click a panel above'}
          </div>
          <PanelDetailChart
            panelHistory={panelHistory}
            panelName={selectedPanel?.name || ''}
          />
        </div>
        <div className="glass-card">
          <div className="section-title">
            <Zap size={18} />
            System Information
          </div>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: '2' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Total Capacity</span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                {summary?.totalCapacity || 0} W
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Active Panels</span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                {summary?.activePanels || 0} / {summary?.totalPanels || 0}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Present Season</span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                {currentSeason.icon} {currentSeason.name}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Live Weather</span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                {weatherIcon} {weatherDesc}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Live Temp</span>
              <span style={{ color: 'var(--accent-cyan)', fontWeight: 600 }}>{weatherTemp}{weatherTemp !== '--' ? '°C' : ''}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Data Stream</span>
              <span style={{ color: connected ? 'var(--accent-green)' : 'var(--accent-red)', fontWeight: 600 }}>
                {connected ? '● Connected' : '○ Disconnected'}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>CO₂ Factor</span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>0.42 kg/kWh</span>
            </div>
          </div>
        </div>
      </div>
      {/* Toast Notifications */}
      <div className="toast-container" style={{
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        zIndex: 9999,
        pointerEvents: 'none'
      }}>
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`toast toast--${toast.severity}`}
            style={{ pointerEvents: 'auto' }}
            onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
          >
            <div className="toast__icon">
              {toast.severity === 'critical' ? '🚨' : toast.severity === 'warning' ? '⚠️' : 'ℹ️'}
            </div>
            <div className="toast__content">
              <div className="toast__title" style={{ textTransform: 'capitalize', fontWeight: 700 }}>
                {toast.severity} Alert
              </div>
              <div className="toast__message">{toast.message}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
