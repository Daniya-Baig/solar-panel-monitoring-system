import React from 'react';
import { AlertTriangle, AlertCircle, Info, ShieldCheck } from 'lucide-react';

const severityIcons = {
  critical: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

const severityColors = {
  critical: 'var(--accent-red)',
  warning: 'var(--accent-orange)',
  info: 'var(--accent-blue)',
};

export default function AlertConsole({ alerts }) {
  if (!alerts || alerts.length === 0) {
    return (
      <div className="alert-empty">
        <ShieldCheck size={36} color="var(--accent-green)" />
        <div>All systems operational</div>
        <div style={{ fontSize: '0.75rem', marginTop: '4px', color: 'var(--text-muted)' }}>
          No active alerts
        </div>
      </div>
    );
  }

  return (
    <div className="alert-console" id="alert-console">
      {alerts.map((alert) => {
        const Icon = severityIcons[alert.severity] || Info;
        const color = severityColors[alert.severity] || 'var(--accent-blue)';
        const timeStr = new Date(alert.timestamp).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        return (
          <div
            key={alert.id}
            className={`alert-item alert-item--${alert.severity}`}
            id={`alert-${alert.id}`}
          >
            <div className="alert-item__icon">
              <Icon size={16} color={color} />
            </div>
            <div className="alert-item__content">
              <div className="alert-item__message">{alert.message}</div>
              <div className="alert-item__meta">
                {alert.panel_name && (
                  <span className="alert-item__panel-name">{alert.panel_name}</span>
                )}
                <span>{timeStr}</span>
                <span style={{ textTransform: 'uppercase', fontWeight: 600, color }}>
                  {alert.severity}
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
