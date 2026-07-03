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

### Dashboard & Aesthetics
- **Vibrant Dark Glassmorphism** — A premium design system using radial neon ambient glow effects, gradient metric bars, and smooth micro-animations.
- **Real-Time Panel Grid** — Visual 3×4 topology showing live power, temperature, and status (active/warning/fault/offline) with dynamic glows.
- **Aggregate Metric Cards** — Power output (W), system efficiency (%), daily yield (kWh), CO₂ offset (kg), active panels count, and active alerts count.
- **Live Weather Integration** — Consumes real-world weather coordinates (San Francisco) via the **Open-Meteo API** to calculate ambient temperature and cloud cover factor dynamically.
- **Present Season Tracker** — Calculates the real-world calendar season (e.g. Summer 🌻, Autumn 🍂) and showcases it on the dashboard.
- **Live Power & Detail Charts** — Streaming line charts of total array output and detailed panel telemetry over time.

### Security & Authentication
- **Secure JWT Gating** — All REST API endpoints and WebSocket channels are guarded with JSON Web Token verification.
- **Credentials-Protected Portal** — Replaces unsecured access with a glassmorphic user authentication login screen.
  - **Username:** `solar`
  - **Password:** `solar@123`

### Simulation Controls & Alerts
- **Fault Injection Suite** — Inject panel disconnects, inverter faults, or low efficiency limits to test system resilience.
- **Instant WebSockets & Alert Toasts** — When anomalies are detected or faults are injected, the WebSocket server broadcasts the telemetry instantly. A custom React toast-manager slides in glassmorphic alert cards in the bottom-right corner of the viewport.

### Mobile Optimization
- **Responsive Layout** — Adapts seamlessly from desktop to tablet and mobile screens (down to 360px) with custom collapsing metrics and grid structures.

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

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `POST` | `/api/auth/login` | Login with username/password | No |
| `GET` | `/api/auth/verify` | Verify current JWT token session | Yes |
| `GET` | `/api/panels` | All panels with latest telemetry | Yes |
| `GET` | `/api/panels/:id/history?limit=60` | Historical telemetry for one panel | Yes |
| `GET` | `/api/metrics/summary` | Aggregate dashboard metrics | Yes |
| `GET` | `/api/metrics/historical?limit=60` | Total power history for charts | Yes |
| `GET` | `/api/alerts?resolved=0` | Active/resolved alerts | Yes |
| `POST` | `/api/simulation/weather` | Set weather: `{ "weather": "sunny" }` | Yes |
| `POST` | `/api/simulation/fault` | Trigger fault: `{ "panelId": 1, "faultType": "offline" }` | Yes |

**WebSocket** (`ws://localhost:3001?token=<JWT_TOKEN>`): Secure stream broadcasting `telemetry_update` events every 2 seconds.

---

## 🎨 Design

- **Vibrant dark glassmorphism** theme with `backdrop-filter` blur effects
- **Dynamic neon glows** — active green (`#00e87b`), warning orange (`#ff9f1c`), critical red (`#ff4757`), info blue (`#4d9fff`)
- **Inter font** via Google Fonts
- **Micro-animations** — background shifts, hover depth transitions, real-time alert toast entries
- **Mobile First / Responsive** — custom breakpoints scaling layout down to 360px portrait devices

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite 6, Chart.js 4, Lucide React, Vanilla CSS |
| Backend | Node.js, Express 4, jsonwebtoken, bcryptjs, ws (WebSocket) |
| Database | SQLite 3 (WAL mode) |
| Simulator | Node.js (standalone process) |

---

## 📝 License

MIT
