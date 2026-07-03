import React from 'react';
import { Zap, TrendingUp, Battery, AlertTriangle, Leaf, Sun } from 'lucide-react';

const iconMap = {
  power: Zap,
  efficiency: TrendingUp,
  yield: Battery,
  alerts: AlertTriangle,
  co2: Leaf,
  panels: Sun,
};

const colorMap = {
  green: 'green',
  blue: 'blue',
  orange: 'orange',
  purple: 'purple',
  cyan: 'cyan',
  red: 'red',
};

export default function MetricCard({ label, value, unit, icon = 'power', color = 'green' }) {
  const IconComponent = iconMap[icon] || Zap;
  const c = colorMap[color] || 'green';

  return (
    <div className={`glass-card metric-card metric-card--${c}`} id={`metric-${icon}`}>
      <div className="metric-card__header">
        <div className={`metric-card__icon metric-card__icon--${c}`}>
          <IconComponent size={18} />
        </div>
        <span className="metric-card__label">{label}</span>
      </div>
      <div className="metric-card__value">
        {value}
        <span className="metric-card__unit">{unit}</span>
      </div>
    </div>
  );
}
