# ☀️ Solar Panel Monitoring System

A real-time solar panel monitoring dashboard featuring **live telemetry**, **interactive charts**, **simulation controls**, and **fault injection** — built with React, Express, WebSockets, and SQLite.

![Dashboard Screenshot](frontend/screenshot.png)

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    React Dashboard                      │
│         (Vite + Chart.js + Lucide Icons)                │
│     Real-time panels, charts, alerts, controls          │
└───────────────┬───────────────────────┬─────────────────┘
                │ HTTP REST API         │ WebSocket (ws://)
                │ (fetch on load)       │ (live stream)
┌───────────────┴───────────────────────┴─────────────────┐
│               Express + WS Server (Node.js)             │
│      GET /api/panels, /api/metrics, /api/alerts         │
│      POST /api/simulation/weather, /fault               │
│      WebSocket broadcast every 2s                       │
└───────────────────────────┬─────────────────────────────┘
                            │ SQLite (WAL mode)
┌───────────────────────────┴─────────────────────────────┐
│                   SQLite Database                        │
│      panels │ telemetry │ alerts │ settings              │
└───────────────────────────┬─────────────────────────────┘
                            │ reads/writes
┌───────────────────────────┴─────────────────────────────┐
│                  Simulator (Node.js)                     │
│    Solar cycle generation, weather effects,              │
│    anomaly injection, alert creation                     │
└─────────────────────────────────────────────────────────┘
```

---

## ✨ Features

### Dashboard
- **Real-Time Panel Grid** — Visual 3×4 layout showing each panel's power output, temperature, and status (active/warning/fault/offline) with animated glow effects
- **Aggregate Metric Cards** — Current total output (W), efficiency (%), daily yield (kWh), CO₂ offset (kg), active panels count, and alert count
- **Live Power Chart** — Streaming line chart of total power generation and solar irradiance over time
- **Panel Detail View** — Click any panel to see its individual power and temperature history
- **Alert Console** — Scrolling list of active alerts with severity levels and timestamps
- **System Information** — Overview of capacity, weather, simulated time, and connection status

### Simulation Controls
- **Weather Modes** — Switch between Sunny ☀️, Cloudy ⛅, Rainy 🌧️, and Night 🌙 to see immediate impact on generation
- **Fault Injection** — Trigger disconnects, inverter faults, or low efficiency on any panel
- **Panel Restore** — Clear faults and return panels to active status
- **Time-of-Day Cycle** — Automatic sine-wave solar irradiance from sunrise (6 AM) to sunset (6 PM)

### Backend
- **REST API** — 7 endpoints for panels, metrics, alerts, and simulation control
- **WebSocket Streaming** — Real-time telemetry broadcast every 2 seconds
- **SQLite with WAL** — Concurrent read/write support for simulator + server

### Simulator
- **Realistic Solar Model** — Irradiance follows a sine curve peaking at noon
- **Temperature Modeling** — Cell temperature based on NOCT (Nominal Operating Cell Temperature) model
- **Thermal Efficiency Loss** — -0.4% power per °C above 25°C (industry standard)
- **Random Anomalies** — Automatic overheat detection and alert generation

---

## 📋 Prerequisites

- **Node.js** v18+ (with npm)

---

## 🚀 Setup & Run

### 1. Initialize the Database

```bash
cd database
npm install
npm run init       # Creates solar_monitoring.db and seeds 12 panels
```

### 2. Start the Simulator

```bash
cd database
npm run simulate   # Runs continuously, generating telemetry every 2s
```

### 3. Start the Backend API

Open a **new terminal**:

```bash
cd backend
npm install
npm start          # Starts Express + WebSocket on http://localhost:3001
```

### 4. Start the Frontend

Open a **new terminal**:

```bash
cd frontend
npm install
npm run dev        # Starts Vite dev server on http://localhost:5173
```

### 5. Open the Dashboard

Navigate to **http://localhost:5173** in your browser.

---

## 📁 Project Structure

```
solar-panel-monitoring-system/
├── database/
│   ├── schema.sql           # SQLite table definitions
│   ├── init_db.js           # Database initialization & seeding
│   ├── simulator.js         # Telemetry data simulator
│   └── package.json
├── backend/
│   ├── server.js            # Express REST API + WebSocket server
│   └── package.json
├── frontend/
│   ├── index.html           # Entry HTML
│   ├── vite.config.js       # Vite configuration with API proxy
│   ├── package.json
│   └── src/
│       ├── main.jsx         # React entry point
│       ├── App.jsx          # Main dashboard component
│       ├── api.js           # REST + WebSocket client
│       ├── index.css        # Full design system (dark glassmorphism)
│       └── components/
│           ├── MetricCard.jsx       # KPI indicator cards
│           ├── SolarGrid.jsx        # Interactive panel layout
│           ├── TelemetryCharts.jsx  # Chart.js power & detail charts
│           ├── AlertConsole.jsx     # Live alert feed
│           └── ControlPanel.jsx     # Weather & fault controls
└── README.md
```

---

## 🔌 API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/panels` | All panels with latest telemetry |
| `GET` | `/api/panels/:id/history?limit=60` | Historical telemetry for one panel |
| `GET` | `/api/metrics/summary` | Aggregate dashboard metrics |
| `GET` | `/api/metrics/historical?limit=60` | Total power history for charts |
| `GET` | `/api/alerts?resolved=0` | Active/resolved alerts |
| `POST` | `/api/simulation/weather` | Set weather: `{ "weather": "sunny" }` |
| `POST` | `/api/simulation/fault` | Trigger fault: `{ "panelId": 1, "faultType": "offline" }` |

**WebSocket** (`ws://localhost:3001`): Streams `telemetry_update` events every 2 seconds containing panels, summary, and alerts.

---

## 🎨 Design

- **Dark glassmorphism** theme with `backdrop-filter` blur effects
- **Neon glow accents** — green (active), orange (warning), red (critical)
- **Inter font** via Google Fonts
- **Micro-animations** — pulse glows, slide-in alerts, hover transitions
- **Responsive** — adapts from desktop to mobile layouts

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite 6, Chart.js 4, Lucide React, Vanilla CSS |
| Backend | Node.js, Express 4, ws (WebSocket) |
| Database | SQLite 3 (WAL mode) |
| Simulator | Node.js (standalone process) |

---

## 📝 License

MIT
