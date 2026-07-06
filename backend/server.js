import express from 'express';
import cors from 'cors';
import sqlite3 from 'sqlite3';
import { WebSocketServer } from 'ws';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DB_PATH = path.join(__dirname, '..', 'database', 'solar_monitoring.db');
const PORT = process.env.PORT || 3001;
const JWT_SECRET = process.env.JWT_SECRET || 'solar-monitor-secret-key-2026';
const JWT_EXPIRY = '24h';

// ─── Database Connection ────────────────────────────────────────────────────────

const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) {
    console.error('❌ Database connection failed:', err.message);
    console.error('   Run "cd database && npm run init" first.');
    process.exit(1);
  }
  console.log('✅ Connected to SQLite database');
});

db.run('PRAGMA journal_mode = WAL;');

const dbAll = (query, params = []) =>
  new Promise((resolve, reject) => {
    db.all(query, params, (err, rows) => (err ? reject(err) : resolve(rows)));
  });

const dbGet = (query, params = []) =>
  new Promise((resolve, reject) => {
    db.get(query, params, (err, row) => (err ? reject(err) : resolve(row)));
  });

const dbRun = (query, params = []) =>
  new Promise((resolve, reject) => {
    db.run(query, params, function (err) {
      err ? reject(err) : resolve(this);
    });
  });

// ─── Express App ────────────────────────────────────────────────────────────────

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);

// ─── Auth Middleware ────────────────────────────────────────────────────────────

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token. Please log in again.' });
  }
}

// ─── Auth Routes (Public) ───────────────────────────────────────────────────────

// POST /api/auth/login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }

    const user = await dbGet('SELECT * FROM users WHERE username = ?', [username]);
    if (!user) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    const passwordMatch = bcrypt.compareSync(password, user.password_hash);
    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    const token = jwt.sign(
      { userId: user.id, username: user.username, role: user.role },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRY }
    );

    console.log(`🔐 User "${username}" logged in successfully.`);
    res.json({
      token,
      user: { id: user.id, username: user.username, role: user.role },
    });
  } catch (err) {
    console.error('POST /api/auth/login error:', err);
    res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

// GET /api/auth/verify — check if token is still valid
app.get('/api/auth/verify', authMiddleware, (req, res) => {
  res.json({ valid: true, user: req.user });
});

// ─── Protected REST API Routes ──────────────────────────────────────────────────

// All routes below require authentication
app.use('/api/panels', authMiddleware);
app.use('/api/metrics', authMiddleware);
app.use('/api/alerts', authMiddleware);
app.use('/api/simulation', authMiddleware);

// GET /api/panels — all panels with their latest telemetry
app.get('/api/panels', async (req, res) => {
  try {
    const panels = await dbAll('SELECT * FROM panels ORDER BY row_index, col_index');

    // Get latest telemetry for each panel
    const enriched = await Promise.all(
      panels.map(async (panel) => {
        const latest = await dbGet(
          'SELECT * FROM telemetry WHERE panel_id = ? ORDER BY timestamp DESC LIMIT 1',
          [panel.id]
        );
        return { ...panel, latestTelemetry: latest || null };
      })
    );

    res.json(enriched);
  } catch (err) {
    console.error('GET /api/panels error:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/panels/:id/history — historical telemetry for one panel
app.get('/api/panels/:id/history', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 100;
    const rows = await dbAll(
      'SELECT * FROM telemetry WHERE panel_id = ? ORDER BY timestamp DESC LIMIT ?',
      [req.params.id, limit]
    );
    res.json(rows.reverse());
  } catch (err) {
    console.error('GET /api/panels/:id/history error:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/metrics/summary — aggregate metrics
app.get('/api/metrics/summary', async (req, res) => {
  try {
    // Get latest telemetry for all active panels
    const panels = await dbAll('SELECT * FROM panels');
    let totalPowerNow = 0;
    let totalCapacity = 0;
    let activePanels = 0;

    for (const panel of panels) {
      totalCapacity += panel.capacity_w;
      const latest = await dbGet(
        'SELECT power_w FROM telemetry WHERE panel_id = ? ORDER BY timestamp DESC LIMIT 1',
        [panel.id]
      );
      if (latest) {
        totalPowerNow += parseFloat(latest.power_w);
      }
      if (panel.status === 'active') activePanels++;
    }

    // Count active alerts
    const alertCount = await dbGet('SELECT COUNT(*) as count FROM alerts WHERE resolved = 0');

    // Estimate daily yield (sum of power readings * interval / 3600)
    // Each tick is ~2 seconds, so power_w * 2/3600 = kWh increment
    const dailyYield = await dbGet(
      `SELECT SUM(CAST(power_w AS REAL)) * 2.0 / 3600.0 as yield_kwh FROM telemetry WHERE timestamp > datetime('now', '-1 day')`
    );

    // CO2 offset: ~0.42 kg CO2 per kWh saved (average grid factor)
    const yieldVal = dailyYield?.yield_kwh || 0;
    const co2Offset = yieldVal * 0.42;

    // Efficiency
    const efficiency = totalCapacity > 0 ? (totalPowerNow / totalCapacity) * 100 : 0;

    // Get simulated time
    const simTimeSetting = await dbGet("SELECT value FROM settings WHERE key = 'sim_time'");
    // Get live weather
    const weatherSetting = await dbGet("SELECT value FROM settings WHERE key = 'live_weather'");
    let liveWeather = null;
    try {
      if (weatherSetting?.value) liveWeather = JSON.parse(weatherSetting.value);
    } catch(e) { console.error('Failed to parse live_weather', e); }

    res.json({
      totalPowerNow: parseFloat(totalPowerNow.toFixed(1)),
      totalCapacity,
      efficiency: parseFloat(efficiency.toFixed(1)),
      dailyYieldKwh: parseFloat(yieldVal.toFixed(3)),
      co2OffsetKg: parseFloat(co2Offset.toFixed(3)),
      activePanels,
      totalPanels: panels.length,
      activeAlerts: alertCount?.count || 0,
      liveWeather,
    });
  } catch (err) {
    console.error('GET /api/metrics/summary error:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/metrics/historical — recent aggregate power history for charts
app.get('/api/metrics/historical', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 60;
    // Get summed power per timestamp across all panels, last N timestamps
    const rows = await dbAll(
      `SELECT timestamp, SUM(CAST(power_w AS REAL)) as total_power, 
              AVG(CAST(temp_c AS REAL)) as avg_temp, 
              AVG(CAST(irradiance AS REAL)) as avg_irradiance
       FROM telemetry 
       GROUP BY timestamp 
       ORDER BY timestamp DESC 
       LIMIT ?`,
      [limit]
    );
    res.json(rows.reverse());
  } catch (err) {
    console.error('GET /api/metrics/historical error:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/alerts — all alerts
app.get('/api/alerts', async (req, res) => {
  try {
    const resolved = req.query.resolved;
    let query = 'SELECT alerts.*, panels.name as panel_name FROM alerts LEFT JOIN panels ON alerts.panel_id = panels.id ORDER BY alerts.timestamp DESC LIMIT 100';
    if (resolved === '0' || resolved === '1') {
      query = `SELECT alerts.*, panels.name as panel_name FROM alerts LEFT JOIN panels ON alerts.panel_id = panels.id WHERE alerts.resolved = ${resolved} ORDER BY alerts.timestamp DESC LIMIT 100`;
    }
    const rows = await dbAll(query);
    res.json(rows);
  } catch (err) {
    console.error('GET /api/alerts error:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/metrics/forecast — 24h power generation forecast
app.get('/api/metrics/forecast', async (req, res) => {
  try {
    const row = await dbGet("SELECT value FROM settings WHERE key = 'weather_forecast'");
    if (!row || !row.value) {
      return res.json({ hours: [], predictedYieldKwh: 0, generatedAt: null });
    }
    const forecast = JSON.parse(row.value);
    res.json(forecast);
  } catch (err) {
    console.error('GET /api/metrics/forecast error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ─── Settings API ───────────────────────────────────────────────────────────────
app.use('/api/settings', authMiddleware);

// GET /api/settings — get all custom thresholds
app.get('/api/settings', async (req, res) => {
  try {
    const overheat = await dbGet("SELECT value FROM settings WHERE key = 'overheat_threshold'");
    const efficiency = await dbGet("SELECT value FROM settings WHERE key = 'efficiency_threshold'");
    res.json({
      overheat_threshold: overheat?.value ? parseFloat(overheat.value) : 70,
      efficiency_threshold: efficiency?.value ? parseFloat(efficiency.value) : 35,
    });
  } catch (err) {
    console.error('GET /api/settings error:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/settings — update threshold settings
app.post('/api/settings', async (req, res) => {
  try {
    const { overheat_threshold, efficiency_threshold } = req.body;

    if (overheat_threshold !== undefined) {
      const val = parseFloat(overheat_threshold);
      if (isNaN(val) || val < 30 || val > 120) {
        return res.status(400).json({ error: 'Overheat threshold must be between 30°C and 120°C' });
      }
      await dbRun("INSERT OR REPLACE INTO settings (key, value) VALUES ('overheat_threshold', ?)", [val.toString()]);
    }

    if (efficiency_threshold !== undefined) {
      const val = parseFloat(efficiency_threshold);
      if (isNaN(val) || val < 5 || val > 90) {
        return res.status(400).json({ error: 'Efficiency threshold must be between 5% and 90%' });
      }
      await dbRun("INSERT OR REPLACE INTO settings (key, value) VALUES ('efficiency_threshold', ?)", [val.toString()]);
    }

    console.log(`⚙️ Settings updated — overheat: ${overheat_threshold}°C, efficiency: ${efficiency_threshold}%`);
    res.json({ success: true });
  } catch (err) {
    console.error('POST /api/settings error:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/simulation/weather — change weather condition
app.post('/api/simulation/weather', async (req, res) => {
  try {
    const { weather } = req.body;
    const valid = ['sunny', 'cloudy', 'rainy', 'night'];
    if (!valid.includes(weather)) {
      return res.status(400).json({ error: `Invalid weather. Must be one of: ${valid.join(', ')}` });
    }
    await dbRun("UPDATE settings SET value = ? WHERE key = 'weather'", [weather]);
    console.log(`🌤  Weather set to: ${weather}`);
    res.json({ success: true, weather });
  } catch (err) {
    console.error('POST /api/simulation/weather error:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/simulation/fault — trigger or clear a fault on a panel
app.post('/api/simulation/fault', async (req, res) => {
  try {
    const { panelId, faultType } = req.body;
    // faultType: 'offline', 'fault', 'warning', 'active' (clear)
    const validFaults = ['offline', 'fault', 'warning', 'active'];
    if (!validFaults.includes(faultType)) {
      return res.status(400).json({ error: `Invalid faultType. Must be one of: ${validFaults.join(', ')}` });
    }

    await dbRun('UPDATE panels SET status = ? WHERE id = ?', [faultType, panelId]);
    const panel = await dbGet('SELECT * FROM panels WHERE id = ?', [panelId]);

    if (faultType === 'active') {
      // Resolve all alerts for this panel
      await dbRun('UPDATE alerts SET resolved = 1 WHERE panel_id = ? AND resolved = 0', [panelId]);
      console.log(`✅ Panel ${panelId} restored to active.`);
    } else {
      console.log(`⚠️  Panel ${panelId} set to: ${faultType}`);
      const timestamp = new Date().toISOString();
      let alertType = 'disconnect';
      let severity = 'critical';
      let message = '';
      if (faultType === 'offline') {
        alertType = 'disconnect';
        severity = 'critical';
        message = `Panel "${panel.name}" is offline. Connection lost.`;
      } else if (faultType === 'fault') {
        alertType = 'disconnect';
        severity = 'critical';
        message = `Inverter fault detected on "${panel.name}". Power generation halted.`;
      } else if (faultType === 'warning') {
        alertType = 'low_efficiency';
        severity = 'warning';
        message = `Low efficiency warning on "${panel.name}". Cleaning or inspection required.`;
      }

      // Check if alert already exists
      const existing = await dbGet('SELECT * FROM alerts WHERE panel_id = ? AND type = ? AND resolved = 0', [panelId, alertType]);
      if (!existing) {
        await dbRun('INSERT INTO alerts (panel_id, severity, type, message, timestamp, resolved) VALUES (?, ?, ?, ?, ?, 0)', [
          panelId, severity, alertType, message, timestamp
        ]);
      }
    }

    // Trigger immediate WebSocket broadcast
    setTimeout(() => {
      broadcastTelemetry().catch(err => console.error('Immediate broadcast error:', err));
    }, 100);

    res.json({ success: true, panelId, faultType });
  } catch (err) {
    console.error('POST /api/simulation/fault error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ─── WebSocket Server ───────────────────────────────────────────────────────────

const wss = new WebSocketServer({ server });

wss.on('connection', (ws, req) => {
  // Extract token from query string: ws://host:port?token=xxx
  const url = new URL(req.url, `http://${req.headers.host}`);
  const token = url.searchParams.get('token');

  if (!token) {
    ws.close(4001, 'Authentication required');
    return;
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    ws.user = decoded;
    console.log(`🔌 WebSocket client connected (user: ${decoded.username})`);
  } catch (err) {
    ws.close(4001, 'Invalid token');
    return;
  }

  ws.on('close', () => console.log('🔌 WebSocket client disconnected'));
});

async function broadcastTelemetry() {
  if (wss.clients.size === 0) return;

  try {
    const panels = await dbAll('SELECT * FROM panels ORDER BY row_index, col_index');
    const enriched = await Promise.all(
      panels.map(async (panel) => {
        const latest = await dbGet(
          'SELECT * FROM telemetry WHERE panel_id = ? ORDER BY timestamp DESC LIMIT 1',
          [panel.id]
        );
        return { ...panel, latestTelemetry: latest || null };
      })
    );

    // Get summary metrics
    let totalPowerNow = 0;
    let totalCapacity = 0;
    let activePanels = 0;

    for (const p of enriched) {
      totalCapacity += p.capacity_w;
      if (p.latestTelemetry) totalPowerNow += parseFloat(p.latestTelemetry.power_w);
      if (p.status === 'active') activePanels++;
    }

    const alertCount = await dbGet('SELECT COUNT(*) as count FROM alerts WHERE resolved = 0');
    const dailyYield = await dbGet(
      `SELECT SUM(CAST(power_w AS REAL)) * 2.0 / 3600.0 as yield_kwh FROM telemetry WHERE timestamp > datetime('now', '-1 day')`
    );
    const yieldVal = dailyYield?.yield_kwh || 0;
    const efficiency = totalCapacity > 0 ? (totalPowerNow / totalCapacity) * 100 : 0;

    // Get live weather
    const weatherSetting = await dbGet("SELECT value FROM settings WHERE key = 'live_weather'");
    let liveWeather = null;
    try {
      if (weatherSetting?.value) liveWeather = JSON.parse(weatherSetting.value);
    } catch(e) { console.error('Failed to parse live_weather', e); }

    // Get recent alerts (last 5 unresolved)
    const recentAlerts = await dbAll(
      'SELECT alerts.*, panels.name as panel_name FROM alerts LEFT JOIN panels ON alerts.panel_id = panels.id WHERE alerts.resolved = 0 ORDER BY alerts.timestamp DESC LIMIT 10'
    );

    const payload = JSON.stringify({
      type: 'telemetry_update',
      panels: enriched,
      summary: {
        totalPowerNow: parseFloat(totalPowerNow.toFixed(1)),
        totalCapacity,
        efficiency: parseFloat(efficiency.toFixed(1)),
        dailyYieldKwh: parseFloat(yieldVal.toFixed(3)),
        co2OffsetKg: parseFloat((yieldVal * 0.42).toFixed(3)),
        activePanels,
        totalPanels: panels.length,
        activeAlerts: alertCount?.count || 0,
        liveWeather,
      },
      alerts: recentAlerts,
      timestamp: new Date().toISOString(),
    });

    for (const client of wss.clients) {
      if (client.readyState === 1) {
        client.send(payload);
      }
    }
  } catch (err) {
    console.error('WebSocket broadcast error:', err);
  }
}

// Broadcast every 2 seconds
setInterval(broadcastTelemetry, 2000);

// ─── Start Server ───────────────────────────────────────────────────────────────

server.listen(PORT, () => {
  console.log(`🚀 Solar Monitoring API running on http://localhost:${PORT}`);
  console.log(`🔌 WebSocket server running on ws://localhost:${PORT}`);
  console.log(`🔐 Authentication enabled — credentials: solar / solar@123`);
});
