-- SQLite schema for Solar Panel Monitoring System

CREATE TABLE IF NOT EXISTS panels (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    capacity_w REAL NOT NULL,
    row_index INTEGER NOT NULL,
    col_index INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' -- active, warning, fault, offline
);

CREATE TABLE IF NOT EXISTS telemetry (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    panel_id INTEGER NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    power_w REAL NOT NULL,
    voltage_v REAL NOT NULL,
    current_a REAL NOT NULL,
    temp_c REAL NOT NULL,
    irradiance REAL NOT NULL,
    FOREIGN KEY(panel_id) REFERENCES panels(id)
);

CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    panel_id INTEGER,
    severity TEXT NOT NULL, -- info, warning, critical
    type TEXT NOT NULL, -- overheat, low_efficiency, disconnect, general
    message TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    resolved INTEGER DEFAULT 0, -- 0 = active, 1 = resolved
    FOREIGN KEY(panel_id) REFERENCES panels(id)
);

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Indexing for efficiency
CREATE INDEX IF NOT EXISTS idx_telemetry_panel_timestamp ON telemetry(panel_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_alerts_resolved ON alerts(resolved);
