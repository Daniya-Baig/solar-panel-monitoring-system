import React from 'react';

export default function SolarGrid({ panels, onSelectPanel, selectedPanelId }) {
  return (
    <div className="solar-grid" id="solar-grid">
      {panels.map((panel) => {
        const t = panel.latestTelemetry;
        const power = t ? parseFloat(t.power_w).toFixed(1) : '0.0';
        const temp = t ? parseFloat(t.temp_c).toFixed(1) : '--';
        const status = panel.status || 'active';
        const isSelected = selectedPanelId === panel.id;

        return (
          <div
            key={panel.id}
            className={`panel-tile panel-tile--${status} ${isSelected ? 'panel-tile--selected' : ''}`}
            onClick={() => onSelectPanel(panel.id)}
            id={`panel-tile-${panel.id}`}
            style={isSelected ? { boxShadow: '0 0 0 2px var(--accent-cyan)', borderColor: 'var(--accent-cyan)' } : {}}
          >
            <span className={`panel-tile__status-dot panel-tile__status-dot--${status}`} />
            <div className="panel-tile__name">{panel.name}</div>
            <div className="panel-tile__power">
              {power}
              <span className="panel-tile__power-unit"> W</span>
            </div>
            <div className="panel-tile__temp">{temp}°C</div>
          </div>
        );
      })}
    </div>
  );
}
