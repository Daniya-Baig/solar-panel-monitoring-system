import React, { useEffect, useRef } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
} from 'chart.js';
import { Line } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

const chartDefaults = {
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 400, easing: 'easeOutQuart' },
  interaction: { mode: 'index', intersect: false },
  plugins: {
    legend: {
      display: true,
      position: 'top',
      labels: {
        color: '#8892a8',
        font: { family: 'Inter', size: 11, weight: 500 },
        boxWidth: 12,
        boxHeight: 2,
        padding: 16,
        usePointStyle: true,
        pointStyle: 'line',
      },
    },
    tooltip: {
      backgroundColor: 'rgba(15, 21, 40, 0.95)',
      titleColor: '#e8ecf4',
      bodyColor: '#8892a8',
      borderColor: 'rgba(255,255,255,0.1)',
      borderWidth: 1,
      padding: 12,
      titleFont: { family: 'Inter', size: 12, weight: 600 },
      bodyFont: { family: 'Inter', size: 11 },
      cornerRadius: 8,
      displayColors: true,
      boxWidth: 8,
      boxHeight: 8,
      boxPadding: 4,
    },
  },
  scales: {
    x: {
      grid: { color: 'rgba(255,255,255,0.03)', drawBorder: false },
      ticks: {
        color: '#5a6478',
        font: { family: 'Inter', size: 10 },
        maxTicksLimit: 10,
        maxRotation: 0,
      },
      border: { display: false },
    },
    y: {
      grid: { color: 'rgba(255,255,255,0.04)', drawBorder: false },
      ticks: {
        color: '#5a6478',
        font: { family: 'Inter', size: 10 },
        padding: 8,
      },
      border: { display: false },
    },
  },
};

export function PowerChart({ historicalData }) {
  const labels = historicalData.map((d) => {
    const date = new Date(d.timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  });

  const data = {
    labels,
    datasets: [
      {
        label: 'Total Power (W)',
        data: historicalData.map((d) => parseFloat(d.total_power) || 0),
        borderColor: '#22d97f',
        backgroundColor: 'rgba(34, 217, 127, 0.08)',
        borderWidth: 2,
        fill: true,
        tension: 0.4,
        pointRadius: 0,
        pointHoverRadius: 4,
        pointHoverBorderWidth: 2,
        pointHoverBorderColor: '#22d97f',
        pointHoverBackgroundColor: '#0a0e1a',
      },
      {
        label: 'Irradiance (W/m²)',
        data: historicalData.map((d) => parseFloat(d.avg_irradiance) || 0),
        borderColor: '#f59e0b',
        backgroundColor: 'rgba(245, 158, 11, 0.05)',
        borderWidth: 1.5,
        fill: true,
        tension: 0.4,
        pointRadius: 0,
        pointHoverRadius: 3,
        borderDash: [4, 4],
      },
    ],
  };

  const options = {
    ...chartDefaults,
    scales: {
      ...chartDefaults.scales,
      y: {
        ...chartDefaults.scales.y,
        title: {
          display: true,
          text: 'Watts',
          color: '#5a6478',
          font: { family: 'Inter', size: 10 },
        },
      },
    },
  };

  return (
    <div className="chart-container" id="power-chart">
      <Line data={data} options={options} />
    </div>
  );
}

export function PanelDetailChart({ panelHistory, panelName }) {
  if (!panelHistory || panelHistory.length === 0) {
    return (
      <div className="chart-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-primary)', backgroundColor: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', marginBottom: '8px', opacity: 0.8 }}>📊</div>
          <div style={{ fontWeight: 500 }}>Select a panel to view its telemetry</div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '4px' }}>Waiting for panel data...</div>
        </div>
      </div>
    );
  }

  const labels = panelHistory.map((d) => {
    const date = new Date(d.timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  });

  const data = {
    labels,
    datasets: [
      {
        label: `${panelName} Power (W)`,
        data: panelHistory.map((d) => parseFloat(d.power_w) || 0),
        borderColor: '#3b82f6',
        backgroundColor: 'rgba(59, 130, 246, 0.08)',
        borderWidth: 2,
        fill: true,
        tension: 0.4,
        pointRadius: 0,
      },
      {
        label: 'Temperature (°C)',
        data: panelHistory.map((d) => parseFloat(d.temp_c) || 0),
        borderColor: '#ef4444',
        backgroundColor: 'rgba(239, 68, 68, 0.05)',
        borderWidth: 1.5,
        fill: false,
        tension: 0.4,
        pointRadius: 0,
        borderDash: [3, 3],
        yAxisID: 'y1',
      },
    ],
  };

  const options = {
    ...chartDefaults,
    scales: {
      ...chartDefaults.scales,
      y: {
        ...chartDefaults.scales.y,
        position: 'left',
        title: {
          display: true,
          text: 'Watts',
          color: '#5a6478',
          font: { family: 'Inter', size: 10 },
        },
      },
      y1: {
        grid: { drawOnChartArea: false, drawBorder: false },
        ticks: {
          color: '#ef4444',
          font: { family: 'Inter', size: 10 },
          padding: 8,
        },
        border: { display: false },
        position: 'right',
        title: {
          display: true,
          text: '°C',
          color: '#ef4444',
          font: { family: 'Inter', size: 10 },
        },
      },
    },
  };

  return (
    <div className="chart-container" id="panel-detail-chart">
      <Line data={data} options={options} />
    </div>
  );
}

export function ForecastChart({ forecastData }) {
  if (!forecastData || !forecastData.hours || forecastData.hours.length === 0) {
    return (
      <div className="chart-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)', backgroundColor: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', marginBottom: '8px', opacity: 0.8 }}>🔮</div>
          <div style={{ fontWeight: 500 }}>Loading forecast...</div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '4px' }}>Fetching 24h weather prediction</div>
        </div>
      </div>
    );
  }

  const labels = forecastData.hours.map((h) => {
    const d = new Date(h.time);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  });

  const data = {
    labels,
    datasets: [
      {
        label: 'Predicted Power (W)',
        data: forecastData.hours.map((h) => h.predictedPowerW),
        borderColor: '#bf5af2',
        backgroundColor: 'rgba(191, 90, 242, 0.12)',
        borderWidth: 2.5,
        fill: true,
        tension: 0.4,
        pointRadius: 2,
        pointBackgroundColor: '#bf5af2',
        pointHoverRadius: 5,
        pointHoverBorderWidth: 2,
        pointHoverBorderColor: '#bf5af2',
        pointHoverBackgroundColor: '#060b18',
      },
      {
        label: 'Cloud Cover (%)',
        data: forecastData.hours.map((h) => h.cloud),
        borderColor: '#4d9fff',
        backgroundColor: 'rgba(77, 159, 255, 0.05)',
        borderWidth: 1.5,
        fill: false,
        tension: 0.3,
        pointRadius: 0,
        borderDash: [4, 4],
        yAxisID: 'y1',
      },
    ],
  };

  const options = {
    ...chartDefaults,
    scales: {
      ...chartDefaults.scales,
      y: {
        ...chartDefaults.scales.y,
        position: 'left',
        title: {
          display: true,
          text: 'Watts',
          color: '#bf5af2',
          font: { family: 'Inter', size: 10 },
        },
      },
      y1: {
        grid: { drawOnChartArea: false, drawBorder: false },
        ticks: {
          color: '#4d9fff',
          font: { family: 'Inter', size: 10 },
          padding: 8,
        },
        border: { display: false },
        position: 'right',
        min: 0,
        max: 100,
        title: {
          display: true,
          text: 'Cloud %',
          color: '#4d9fff',
          font: { family: 'Inter', size: 10 },
        },
      },
    },
  };

  return (
    <div className="chart-container" id="forecast-chart">
      <Line data={data} options={options} />
    </div>
  );
}
