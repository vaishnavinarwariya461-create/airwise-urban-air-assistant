import React, { useEffect, useState } from 'react';
import type { HourlyAirPoint } from '../types/airQuality';
import type { VentilationWindowEstimate } from '../lib/airQuality';

interface DiurnalSmogChartProps {
  city: string;
  hourly: HourlyAirPoint[];
  ventilation: VentilationWindowEstimate;
}

/**
 * Interactive 24-hour diurnal PM2.5 SVG curve with pointer hover and keyboard arrow inspection.
 */
export const DiurnalSmogChart: React.FC<DiurnalSmogChartProps> = ({
  city,
  hourly,
  ventilation,
}) => {
  const defaultIndex = Math.min(13, Math.max(0, hourly.length - 1));
  const [selectedHourIndex, setSelectedHourIndex] = useState<number | null>(null);

  useEffect(() => {
    setSelectedHourIndex(null);
  }, [city, hourly.length]);

  const maxPm = Math.max(40, ...hourly.map((h) => h.pm25));
  const svgW = 640;
  const svgH = 156;
  const padX = 24;
  const padTop = 18;
  const padBottom = 26;
  const plotW = svgW - padX * 2;
  const plotH = svgH - padTop - padBottom;

  const points = hourly.map((pt, idx) => {
    const x = hourly.length > 1 ? padX + (idx / (hourly.length - 1)) * plotW : padX + plotW / 2;
    const y = padTop + plotH - (pt.pm25 / maxPm) * plotH;
    return { x, y, ...pt, idx };
  });

  const polylineStr =
    points.length > 1
      ? points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
      : '';
  const areaStr =
    points.length > 1
      ? `${padX},${padTop + plotH} ${polylineStr} ${points[points.length - 1].x.toFixed(1)},${padTop + plotH}`
      : '';

  const bestStartIdx = Math.max(
    0,
    hourly.findIndex((h) => h.hourLabel === ventilation.bestStartHour),
  );
  const bestEndIdx = Math.min(Math.max(0, hourly.length - 1), bestStartIdx + 2);
  const bestX1 = points[bestStartIdx]?.x ?? padX;
  const bestX2 = points[bestEndIdx]?.x ?? padX + 40;

  const activeIndex =
    selectedHourIndex !== null && points[selectedHourIndex]
      ? selectedHourIndex
      : defaultIndex;
  const activePoint = points[activeIndex];

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (points.length === 0) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSelectedHourIndex(Math.min(points.length - 1, activeIndex + 1));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSelectedHourIndex(Math.max(0, activeIndex - 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setSelectedHourIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setSelectedHourIndex(points.length - 1);
    }
  };

  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
        <div className="text-slate-700">
          <span className="font-semibold text-teal-800">
            Lowest-smog window: {ventilation.bestStartHour}–{ventilation.bestEndHour}
          </span>
          <span className="text-slate-400 mx-2" aria-hidden="true">
            ·
          </span>
          <span>
            {ventilation.shouldKeepSealed
              ? 'Keep windows sealed; rely on filtration'
              : 'Brief 15-min cross-ventilation feasible'}
          </span>
        </div>
        {activePoint && (
          <div
            aria-live="polite"
            className="font-mono text-xs text-slate-700 tabular-nums"
          >
            {activePoint.hourLabel} · PM2.5 {activePoint.pm25.toFixed(1)} µg/m³ · AQI {activePoint.aqi}
          </div>
        )}
      </div>

      <div
        role="group"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        aria-label={`Interactive 24-hour PM2.5 curve for ${city}. Use Left and Right arrow keys to inspect hourly concentrations.`}
        className="w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50/60 p-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
      >
        {points.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-xs text-slate-500">
            Hourly telemetry unavailable for this location.
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full h-40 select-none"
            role="img"
            aria-label={`24-hour PM2.5 diurnal smog curve for ${city}`}
          >
            {/* Highlighted lowest-PM2.5 window */}
            <rect
              x={bestX1}
              y={padTop}
              width={Math.max(24, bestX2 - bestX1)}
              height={plotH}
              fill="rgba(15, 118, 110, 0.10)"
            />

            {/* Horizontal reference grid lines */}
            {[0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = padTop + plotH * (1 - ratio);
              return (
                <line
                  key={ratio}
                  x1={padX}
                  x2={svgW - padX}
                  y1={y}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeDasharray="3 3"
                />
              );
            })}

            {areaStr && (
              <polygon points={areaStr} fill="rgba(15, 118, 110, 0.12)" />
            )}

            {polylineStr && (
              <polyline
                fill="none"
                stroke="#0F766E"
                strokeWidth="2.25"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={polylineStr}
              />
            )}

            {/* Interactive hover targets */}
            {points.map((pt) => (
              <g key={pt.hourLabel}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={activePoint?.idx === pt.idx ? 4.5 : 2.2}
                  fill={activePoint?.idx === pt.idx ? '#0F766E' : '#FFFFFF'}
                  stroke="#0F766E"
                  strokeWidth="1.5"
                />
                <rect
                  x={pt.x - plotW / Math.max(1, points.length) / 2}
                  y={padTop}
                  width={plotW / Math.max(1, points.length)}
                  height={plotH + padBottom}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => setSelectedHourIndex(pt.idx)}
                  onMouseLeave={() => setSelectedHourIndex(null)}
                />
              </g>
            ))}

            {/* X-axis labels every 4 hours */}
            {points
              .filter((_, idx) => idx % 4 === 0 || idx === points.length - 1)
              .map((pt) => (
                <text
                  key={`label-${pt.hourLabel}`}
                  x={pt.x}
                  y={svgH - 6}
                  textAnchor="middle"
                  className="fill-slate-500 text-[10px] font-mono"
                >
                  {pt.hourLabel}
                </text>
              ))}
          </svg>
        )}
      </div>
    </div>
  );
};
