import React, { useState, useEffect } from 'react';
import { triggerFault, fetchSettings, updateSettings } from '../api.js';
import { Settings, Save, Check, AlertTriangle } from 'lucide-react';

const faultTypes = [
  { id: 'offline', label: 'Disconnect (Offline)' },
  { id: 'fault', label: 'Inverter Fault' },
  { id: 'warning', label: 'Low Efficiency' },
];

export default function ControlPanel({ panels, currentWeather }) {
  const [selectedPanel, setSelectedPanel] = useState('');
  const [selectedFault, setSelectedFault] = useState('offline');

  // Threshold settings
  const [overheatThreshold, setOverheatThreshold] = useState(70);
  const [efficiencyThreshold, setEfficiencyThreshold] = useState(35);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [settingsError, setSettingsError] = useState('');

  useEffect(() => {
    async function loadSettings() {
      try {
        const data = await fetchSettings();
        setOverheatThreshold(data.overheat_threshold);
        setEfficiencyThreshold(data.efficiency_threshold);
      } catch (err) {
        console.error('Failed to load settings:', err);
      }
    }
    loadSettings();
  }, []);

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

  const handleSaveSettings = async () => {
    setSettingsSaving(true);
    setSettingsError('');
    setSettingsSaved(false);
    try {
      await updateSettings({
        overheat_threshold: overheatThreshold,
        efficiency_threshold: efficiencyThreshold,
      });
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 3000);
    } catch (err) {
      setSettingsError(err.message);
    } finally {
      setSettingsSaving(false);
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

      {/* Threshold Settings */}
      <div className="control-panel__section" style={{ marginTop: '20px' }}>
        <div className="control-panel__label">
          <Settings size={14} style={{ marginRight: '6px', verticalAlign: 'middle' }} />
          Alert Thresholds
        </div>
        <div className="threshold-controls">
          <div className="threshold-row">
            <label className="threshold-label">
              <AlertTriangle size={12} color="var(--accent-red)" />
              Overheat Limit (°C)
            </label>
            <input
              type="number"
              className="threshold-input"
              value={overheatThreshold}
              onChange={(e) => setOverheatThreshold(parseFloat(e.target.value) || 0)}
              min={30}
              max={120}
              step={1}
              id="overheat-threshold-input"
            />
          </div>
          <div className="threshold-row">
            <label className="threshold-label">
              <AlertTriangle size={12} color="var(--accent-orange)" />
              Min Efficiency (%)
            </label>
            <input
              type="number"
              className="threshold-input"
              value={efficiencyThreshold}
              onChange={(e) => setEfficiencyThreshold(parseFloat(e.target.value) || 0)}
              min={5}
              max={90}
              step={1}
              id="efficiency-threshold-input"
            />
          </div>
          <button
            className="fault-btn fault-btn--save"
            onClick={handleSaveSettings}
            disabled={settingsSaving}
            id="save-settings-btn"
          >
            {settingsSaving ? 'Saving...' : settingsSaved ? (
              <><Check size={14} /> Saved</>
            ) : (
              <><Save size={14} /> Save Thresholds</>
            )}
          </button>
          {settingsError && (
            <div style={{ color: 'var(--accent-red)', fontSize: '0.75rem', marginTop: '6px' }}>
              {settingsError}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
