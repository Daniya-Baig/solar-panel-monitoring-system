import React, { useState } from 'react';
import { triggerFault } from '../api.js';

const faultTypes = [
  { id: 'offline', label: 'Disconnect (Offline)' },
  { id: 'fault', label: 'Inverter Fault' },
  { id: 'warning', label: 'Low Efficiency' },
];

export default function ControlPanel({ panels, currentWeather }) {
  const [selectedPanel, setSelectedPanel] = useState('');
  const [selectedFault, setSelectedFault] = useState('offline');

  const handleTriggerFault = async () => {
    if (!selectedPanel) return;
    try {
      await triggerFault(parseInt(selectedPanel), selectedFault);
    } catch (err) {
      console.error('Failed to trigger fault:', err);
    }
  };

  const handleRestorePanel = async () => {
    if (!selectedPanel) return;
    try {
      await triggerFault(parseInt(selectedPanel), 'active');
    } catch (err) {
      console.error('Failed to restore panel:', err);
    }
  };

  return (
    <div id="control-panel">

      {/* Fault Injection */}
      <div className="control-panel__section">
        <div className="control-panel__label">Fault Injection</div>
        <div className="fault-controls">
          <div className="fault-row">
            <select
              className="fault-select"
              value={selectedPanel}
              onChange={(e) => setSelectedPanel(e.target.value)}
              id="fault-panel-select"
            >
              <option value="">Select Panel...</option>
              {panels.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.status})
                </option>
              ))}
            </select>
          </div>
          <div className="fault-row">
            <select
              className="fault-select"
              value={selectedFault}
              onChange={(e) => setSelectedFault(e.target.value)}
              id="fault-type-select"
            >
              {faultTypes.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
          <div className="fault-row">
            <button
              className="fault-btn fault-btn--trigger"
              onClick={handleTriggerFault}
              disabled={!selectedPanel}
              id="trigger-fault-btn"
            >
              Trigger Fault
            </button>
            <button
              className="fault-btn fault-btn--restore"
              onClick={handleRestorePanel}
              disabled={!selectedPanel}
              id="restore-panel-btn"
            >
              Restore
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
