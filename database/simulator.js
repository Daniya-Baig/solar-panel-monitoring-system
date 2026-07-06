import sqlite3 from 'sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.join(__dirname, 'solar_monitoring.db');

console.log('Starting Solar Telemetry Simulator connected to:', DB_PATH);

const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) {
    console.error('Simulator database connection error:', err.message);
    process.exit(1);
  }
});

// Enable WAL mode for better concurrency
db.run('PRAGMA journal_mode = WAL;');

const TICK_INTERVAL = 2000; // Run every 2 seconds

// Utility functions for DB queries wrapped in Promises
const dbGet = (query, params = []) => {
  return new Promise((resolve, reject) => {
    db.get(query, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
};

const dbAll = (query, params = []) => {
  return new Promise((resolve, reject) => {
    db.all(query, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
};

const dbRun = (query, params = []) => {
  return new Promise((resolve, reject) => {
    db.run(query, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
};

let currentLiveWeather = {
  tempC: 20.0,
  cloudCover: 0,
  isDay: 1,
  lastUpdated: null,
};
const LAT = 37.7749; // San Francisco
const LON = -122.4194;

async function fetchLiveWeather() {
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=temperature_2m,cloud_cover,is_day&timezone=auto`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data && data.current) {
      currentLiveWeather = {
        tempC: data.current.temperature_2m,
        cloudCover: data.current.cloud_cover,
        isDay: data.current.is_day,
        lastUpdated: new Date().toISOString(),
      };
      console.log(`[Live Weather] Temp: ${currentLiveWeather.tempC}°C | Clouds: ${currentLiveWeather.cloudCover}% | Day: ${currentLiveWeather.isDay}`);
      
      // Update the DB settings so the backend can broadcast it
      await dbRun('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['live_weather', JSON.stringify(currentLiveWeather)]);
    }
  } catch (error) {
    console.error('Failed to fetch live weather:', error.message);
  }
}

// ─── 24h Power Forecast ─────────────────────────────────────────────────────
async function fetchForecast() {
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&hourly=temperature_2m,cloud_cover&forecast_days=2&timezone=auto`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data && data.hourly) {
      // Get total system capacity from DB
      const capacityRow = await dbGet('SELECT SUM(capacity_w) as total FROM panels WHERE status != "offline"');
      const totalCapacity = capacityRow?.total || 3600; // fallback

      // Build 24h forecast starting from next hour
      const now = new Date();
      const currentHourIndex = data.hourly.time.findIndex(t => new Date(t) > now);
      const startIdx = Math.max(0, currentHourIndex);
      const forecastHours = [];

      for (let i = startIdx; i < Math.min(startIdx + 24, data.hourly.time.length); i++) {
        const time = data.hourly.time[i];
        const temp = data.hourly.temperature_2m[i];
        const cloud = data.hourly.cloud_cover[i];
        const hour = parseInt(time.split('T')[1].split(':')[0]);

        // Compute predicted power using same sine model
        let predictedPower = 0;
        if (hour >= 6 && hour <= 18) {
          const angle = Math.PI * (hour - 6) / 12;
          const irradiance = 1000 * Math.sin(angle);
          const cloudFactor = 1.0 - (cloud / 100.0) * 0.8;
          const tempDiff = Math.max(0, temp - 25.0);
          const tempLoss = 1.0 - (tempDiff * 0.004);
          predictedPower = totalCapacity * (irradiance / 1000) * cloudFactor * tempLoss;
        }

        forecastHours.push({
          time,
          hour,
          temp: Math.round(temp * 10) / 10,
          cloud: Math.round(cloud),
          predictedPowerW: Math.round(Math.max(0, predictedPower)),
        });
      }

      // Calculate predicted daily yield (kWh)
      const predictedYieldKwh = forecastHours.reduce((sum, h) => sum + h.predictedPowerW / 1000, 0);

      const forecast = {
        hours: forecastHours,
        predictedYieldKwh: Math.round(predictedYieldKwh * 100) / 100,
        generatedAt: new Date().toISOString(),
      };

      await dbRun('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['weather_forecast', JSON.stringify(forecast)]);
      console.log(`[Forecast] 24h prediction saved — ${forecastHours.length} hours, predicted yield: ${forecast.predictedYieldKwh} kWh`);
    }
  } catch (error) {
    console.error('Failed to fetch forecast:', error.message);
  }
}

// Initial fetch and interval (every 10 min for weather, every 30 min for forecast)
fetchLiveWeather();
fetchForecast();
setInterval(fetchLiveWeather, 10 * 60 * 1000);
setInterval(fetchForecast, 30 * 60 * 1000);

async function runSimulatorTick() {
  try {
    const targetTime = new Date(new Date().toLocaleString("en-US", {timeZone: "America/Los_Angeles"}));
    const currentHour = targetTime.getHours() + (targetTime.getMinutes() / 60) + (targetTime.getSeconds() / 3600);
    const isNightTime = currentLiveWeather.isDay === 0;

    // Read configurable thresholds from DB (with defaults)
    let overheatThreshold = 70.0;
    let efficiencyThreshold = 0.35;
    try {
      const overheatSetting = await dbGet("SELECT value FROM settings WHERE key = 'overheat_threshold'");
      if (overheatSetting?.value) overheatThreshold = parseFloat(overheatSetting.value);
      const effSetting = await dbGet("SELECT value FROM settings WHERE key = 'efficiency_threshold'");
      if (effSetting?.value) efficiencyThreshold = parseFloat(effSetting.value) / 100; // stored as percentage
    } catch (e) { /* use defaults */ }

    // Fetch all panels
    const panels = await dbAll('SELECT * FROM panels');

    // Base irradiance calculation (0 to 1000 W/m2) based on real time
    let baseIrradiance = 0;
    if (!isNightTime && currentHour >= 6.0 && currentHour <= 18.0) {
      // Sine wave peak at 12.0 PM (noon)
      const angle = Math.PI * (currentHour - 6.0) / 12.0;
      baseIrradiance = 1000 * Math.sin(angle);
      // Add slight noise
      baseIrradiance += (Math.random() - 0.5) * 50;
      baseIrradiance = Math.max(0, Math.min(1000, baseIrradiance));
    }

    // Apply real cloud cover factor (0% cloud = 1.0 factor, 100% cloud = 0.2 factor)
    const cloudFactor = 1.0 - (currentLiveWeather.cloudCover / 100.0) * 0.8;
    const finalIrradiance = baseIrradiance * cloudFactor;

    // Use live real temperature as ambient
    let ambientTemp = currentLiveWeather.tempC + (Math.random() - 0.5) * 1.0;

    // 5. Generate telemetry and process alerts for each panel
    const timestamp = new Date().toISOString();

    for (const panel of panels) {
      let status = panel.status;
      let capacity = panel.capacity_w;
      
      let tempC = ambientTemp;
      let powerW = 0;
      let voltageV = 0;
      let currentA = 0;

      // Base voltage (usually around 36V under load)
      const baseV = 36.0;

      if (status === 'offline') {
        powerW = 0;
        voltageV = 0;
        currentA = 0;
        tempC = ambientTemp + (Math.random() - 0.5) * 0.5; // Cooling to ambient

        // Check if alert exists
        const alert = await dbGet('SELECT * FROM alerts WHERE panel_id = ? AND type = ? AND resolved = 0', [panel.id, 'disconnect']);
        if (!alert) {
          await dbRun('INSERT INTO alerts (panel_id, severity, type, message, timestamp, resolved) VALUES (?, ?, ?, ?, ?, 0)', [
            panel.id, 'critical', 'disconnect', `Panel "${panel.name}" is offline. Connection lost.`, timestamp
          ]);
        }
      } else if (status === 'fault') {
        // Complete electrical fault, but sensor works
        powerW = 0;
        voltageV = 0;
        currentA = 0;
        tempC = ambientTemp + (finalIrradiance * 0.02) + (Math.random() - 0.5) * 1.0; // heats up due to solar irradiance but no electrical current

        const alert = await dbGet('SELECT * FROM alerts WHERE panel_id = ? AND type = ? AND resolved = 0', [panel.id, 'disconnect']);
        if (!alert) {
          await dbRun('INSERT INTO alerts (panel_id, severity, type, message, timestamp, resolved) VALUES (?, ?, ?, ?, ?, 0)', [
            panel.id, 'critical', 'disconnect', `Inverter fault detected on "${panel.name}". Power generation halted.`, timestamp
          ]);
        }
      } else if (status === 'warning') {
        // Shaded, dirty, or low efficiency
        const efficiency = 0.25 + Math.random() * 0.1; // 25% to 35% performance
        voltageV = baseV * 0.85 + (Math.random() - 0.5) * 0.5;
        if (finalIrradiance > 10) {
          currentA = (capacity / baseV) * (finalIrradiance / 1000) * efficiency;
          powerW = voltageV * currentA;
          tempC = ambientTemp + (finalIrradiance * 0.02) + (Math.random() - 0.5) * 1.0;
        }

        const alert = await dbGet('SELECT * FROM alerts WHERE panel_id = ? AND type = ? AND resolved = 0', [panel.id, 'low_efficiency']);
        if (!alert) {
          await dbRun('INSERT INTO alerts (panel_id, severity, type, message, timestamp, resolved) VALUES (?, ?, ?, ?, ?, 0)', [
            panel.id, 'warning', 'low_efficiency', `Low efficiency warning on "${panel.name}". Cleaning or inspection required.`, timestamp
          ]);
        }
      } else {
        // Active / Normal
        // Temperature coefficient: panels lose efficiency as they get hotter
        // Standard cell temp model: Tcell = Tambient + Irradiance * (NOCT - 20) / 800
        // Let's assume NOCT (Nominal Operating Cell Temp) is 45C
        tempC = ambientTemp + finalIrradiance * (45 - 20) / 800;
        tempC += (Math.random() - 0.5) * 1.5;

        // Standard thermal loss coefficient: -0.4% per degree above 25C
        const tempDiff = Math.max(0, tempC - 25.0);
        const tempLossFactor = 1.0 - (tempDiff * 0.004);
        
        voltageV = baseV + (Math.random() - 0.5) * 0.5;
        
        if (finalIrradiance > 10) {
          currentA = (capacity / baseV) * (finalIrradiance / 1000) * tempLossFactor;
          powerW = voltageV * currentA;
        }

        // Trigger overheat if temp gets dangerously high
        if (tempC > overheatThreshold) {
          status = 'warning';
          await dbRun('UPDATE panels SET status = "warning" WHERE id = ?', [panel.id]);
          await dbRun('INSERT INTO alerts (panel_id, severity, type, message, timestamp, resolved) VALUES (?, ?, ?, ?, ?, 0)', [
            panel.id, 'warning', 'overheat', `Panel "${panel.name}" is running hot (${tempC.toFixed(1)}°C). Performance compromised.`, timestamp
          ]);
        } else {
          // Resolve any active alerts for this panel
          await dbRun('UPDATE alerts SET resolved = 1 WHERE panel_id = ? AND resolved = 0', [panel.id]);
        }
      }

      // 6. Write telemetry to DB
      await dbRun(
        'INSERT INTO telemetry (panel_id, timestamp, power_w, voltage_v, current_a, temp_c, irradiance) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [panel.id, timestamp, powerW.toFixed(2), voltageV.toFixed(2), currentA.toFixed(2), tempC.toFixed(1), finalIrradiance.toFixed(1)]
      );
    }
  } catch (error) {
    console.error('Error running simulator tick:', error);
  }
}

// Run initialization delay, then start loop
setTimeout(() => {
  runSimulatorTick();
  setInterval(runSimulatorTick, TICK_INTERVAL);
}, 1000);
