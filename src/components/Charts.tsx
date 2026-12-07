import React, { useState } from 'react';

interface BarItem {
  label: string;
  value: number;
  sublabel?: string;
  color?: string;
}

export const BarChartCard: React.FC<{
  title: string;
  subtitle?: string;
  data: BarItem[];
  maxValue?: number;
  unit?: string;
}> = ({ title, subtitle, data, maxValue = 100, unit = '%' }) => {
  const [hovered, setHovered] = useState<number | null>(null);

  return (
    <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
      <div className="flex items-baseline justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>

      {data.length === 0 ? (
        <div className="h-44 flex items-center justify-center text-xs text-slate-400">
          No chart records available for this selection.
        </div>
      ) : (
        <div className="space-y-3">
          {data.map((item, idx) => {
            const pct = Math.min(100, Math.max(0, (item.value / maxValue) * 100));
            const isHovered = hovered === idx;
            return (
              <div
                key={item.label}
                onMouseEnter={() => setHovered(idx)}
                onMouseLeave={() => setHovered(null)}
                className="group"
              >
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-slate-700 dark:text-slate-200 truncate max-w-[65%]">
                    {item.label}
                  </span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {item.value}
                    {unit}
                    {item.sublabel ? ` · ${item.sublabel}` : ''}
                  </span>
                </div>
                <div className="h-2.5 w-full bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      item.color ||
                      (isHovered
                        ? 'bg-[#C89B3C]'
                        : 'bg-[#0B1F3A] dark:bg-[#D4AF37]')
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const GradeDistributionChart: React.FC<{
  title: string;
  distribution: Array<{ grade: number; count: number }>;
}> = ({ title, distribution }) => {
  const maxCount = Math.max(1, ...distribution.map((d) => d.count));

  return (
    <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">{title}</h3>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
        Frequency across Ghana JHS numerical grades 1 (Highest) to 9 (Lowest)
      </p>

      <div className="flex items-end justify-between gap-2 h-44 pt-4 border-b border-slate-200 dark:border-slate-800 pb-2">
        {distribution.map((item) => {
          const heightPct = Math.round((item.count / maxCount) * 100);
          const barColor =
            item.grade <= 3
              ? 'bg-emerald-600 dark:bg-emerald-500'
              : item.grade <= 6
                ? 'bg-[#0B1F3A] dark:bg-[#C89B3C]'
                : item.grade <= 8
                  ? 'bg-amber-600'
                  : 'bg-rose-600';
          return (
            <div key={item.grade} className="flex-1 flex flex-col items-center h-full justify-end">
              <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 mb-1">
                {item.count}
              </span>
              <div className="w-full flex items-end justify-center h-28">
                <div
                  className={`w-full max-w-[32px] rounded-t-sm transition-all duration-200 ${barColor}`}
                  style={{ height: `${Math.max(item.count > 0 ? 8 : 2, heightPct)}%` }}
                />
              </div>
              <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-300 mt-2">
                G{item.grade}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const TrendLineChart: React.FC<{
  title: string;
  trends: Array<{ termName: string; averageMark: number; studentsCount: number }>;
}> = ({ title, trends }) => {
  const width = 460;
  const height = 160;
  const padX = 44;
  const padY = 24;

  const valid = trends.filter((t) => t.studentsCount > 0);
  const points = valid.map((t, i) => {
    const x =
      valid.length === 1
        ? width / 2
        : padX + (i / (valid.length - 1)) * (width - padX * 2);
    const y = height - padY - ((t.averageMark / 100) * (height - padY * 2));
    return { ...t, x, y };
  });

  const polyline = points.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">{title}</h3>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
        Term-to-term mean score trajectory (verified published & active snapshots)
      </p>

      {points.length === 0 ? (
        <div className="h-40 flex items-center justify-center text-xs text-slate-400">
          No term results recorded yet.
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-40">
            {[25, 50, 75, 100].map((mark) => {
              const y = height - padY - ((mark / 100) * (height - padY * 2));
              return (
                <g key={mark}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={width - padX}
                    y2={y}
                    stroke="currentColor"
                    className="text-slate-200 dark:text-slate-800"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padX - 8}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-slate-400 text-[10px] font-mono"
                  >
                    {mark}
                  </text>
                </g>
              );
            })}
            {points.length > 1 && (
              <polyline
                fill="none"
                stroke="#C89B3C"
                strokeWidth="2.5"
                points={polyline}
              />
            )}
            {points.map((p) => (
              <g key={p.termName}>
                <circle cx={p.x} cy={p.y} r="5" className="fill-[#0B1F3A] dark:fill-[#D4AF37]" />
                <text
                  x={p.x}
                  y={p.y - 10}
                  textAnchor="middle"
                  className="fill-slate-800 dark:fill-slate-100 text-[11px] font-mono font-semibold"
                >
                  {p.averageMark}%
                </text>
                <text
                  x={p.x}
                  y={height - 6}
                  textAnchor="middle"
                  className="fill-slate-500 dark:fill-slate-400 text-[10px]"
                >
                  {p.termName}
                </text>
              </g>
            ))}
          </svg>
        </div>
      )}
    </div>
  );
};
