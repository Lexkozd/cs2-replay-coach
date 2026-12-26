import { useState } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

const METRIC_OPTIONS = [
  { key: 'adr', label: 'ADR' },
  { key: 'kast_pct', label: 'KAST %' },
  { key: 'kd_ratio', label: 'K/D' },
  { key: 'hs_pct', label: 'HS %' },
  { key: 'untraded_death_pct', label: 'Untraded %' },
  { key: 'utility_damage_per_round', label: 'Util Dmg' },
]

function CustomTrendTooltip({ active, payload, metricLabel, unit, rankAvg }) {
  if (!active || !payload?.length) return null
  const pt = payload[0].payload
  const val = payload[0].value
  const formatted =
    unit === '%'
      ? `${Number(val).toFixed(1)}%`
      : Number(val).toFixed(metricLabel === 'K/D' ? 2 : 1)
  const avgFormatted =
    unit === '%'
      ? `${Number(rankAvg).toFixed(1)}%`
      : Number(rankAvg).toFixed(metricLabel === 'K/D' ? 2 : 1)

  return (
    <div className="rounded-lg border border-cyan-400/50 bg-[#08101c]/95 px-3.5 py-2.5 text-xs shadow-[0_0_20px_rgba(34,211,238,0.18)]">
      <div className="font-display font-bold uppercase tracking-wide text-slate-100">{pt.label}</div>
      <div className="mt-1 space-y-1 font-mono text-[11px]">
        <div className="flex justify-between gap-5">
          <span className="text-slate-400">{metricLabel}</span>
          <span className="text-cyan-300 font-semibold">{formatted}</span>
        </div>
        <div className="flex justify-between gap-5">
          <span className="text-slate-400">Rank Avg</span>
          <span className="text-orange-400">{avgFormatted}</span>
        </div>
        <div className="text-[10px] text-slate-500 font-sans pt-0.5">
          Result: {pt.result} · {pt.rank_tier}
        </div>
      </div>
    </div>
  )
}

export default function TrendLineChart({ trends, selectedMatchId, onSelectMatch }) {
  const [metric, setMetric] = useState('adr')
  const points = trends?.points || []
  const meta = trends?.stat_meta?.[metric] || { label: 'ADR', unit: 'dmg', higher_is_better: true }
  const rankAvg = trends?.benchmarks?.[metric] ?? null

  const values = points.map((p) => Number(p[metric] ?? 0))
  if (rankAvg !== null) values.push(Number(rankAvg))
  const minVal = values.length ? Math.min(...values) : 0
  const maxVal = values.length ? Math.max(...values) : 100
  const pad = Math.max(0.15, (maxVal - minVal) * 0.22)
  const yDomain = [
    Math.max(0, Number((minVal - pad).toFixed(metric === 'kd_ratio' ? 2 : 0))),
    Number((maxVal + pad).toFixed(metric === 'kd_ratio' ? 2 : 0)),
  ]

  return (
    <div className="hud-panel p-5 flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100">
            Match-by-Match Trend
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Track {meta.label} vs{' '}
            <span className="text-orange-300 font-semibold">{trends?.rank_tier}</span> benchmark
            {!meta.higher_is_better && ' (lower is better)'}
          </p>
        </div>

        <div className="flex flex-wrap gap-1">
          {METRIC_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setMetric(opt.key)}
              className={`px-2 py-1 rounded text-[10px] font-display font-bold uppercase tracking-wider transition cursor-pointer ${
                metric === opt.key
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/70 shadow-[0_0_10px_rgba(34,211,238,0.2)]'
                  : 'bg-[#08101c] text-slate-400 border border-slate-700/80 hover:border-cyan-500/40 hover:text-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="hud-radar-frame h-[330px] w-full min-w-0 rounded-lg border border-cyan-500/15 pr-2 pt-1">
        {points.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <LineChart
              data={points}
              margin={{ top: 18, right: 20, left: -12, bottom: 8 }}
              onClick={(state) => {
                const matchId = state?.activePayload?.[0]?.payload?.match_id
                if (matchId && onSelectMatch) onSelectMatch(matchId)
              }}
            >
              <defs>
                <filter id="hud-line-glow" x="-10%" y="-30%" width="120%" height="160%">
                  <feGaussianBlur stdDeviation="2.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              <CartesianGrid stroke="rgba(56, 189, 248, 0.14)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="short_label"
                tick={{ fill: '#94a3b8', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }}
                tickLine={false}
                axisLine={{ stroke: 'rgba(56, 189, 248, 0.25)' }}
              />
              <YAxis
                domain={yDomain}
                tick={{ fill: '#94a3b8', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }}
                tickLine={false}
                axisLine={false}
              />
              {rankAvg !== null && (
                <ReferenceLine
                  y={rankAvg}
                  stroke="#f97316"
                  strokeDasharray="5 5"
                  strokeWidth={1.5}
                  label={{
                    value: `Avg ${metric === 'kd_ratio' ? rankAvg.toFixed(2) : rankAvg.toFixed(1)}`,
                    position: 'insideTopRight',
                    fill: '#fb923c',
                    fontSize: 10,
                    fontFamily: 'JetBrains Mono, monospace',
                  }}
                />
              )}
              <Tooltip
                content={
                  <CustomTrendTooltip
                    metricLabel={meta.label}
                    unit={meta.unit}
                    rankAvg={rankAvg ?? 0}
                  />
                }
              />
              <Line
                type="monotone"
                dataKey={metric}
                stroke="#38e8ff"
                strokeWidth={2.5}
                filter="url(#hud-line-glow)"
                dot={(props) => {
                  const { cx, cy, payload } = props
                  const isSelected = payload.match_id === selectedMatchId
                  return (
                    <circle
                      key={`dot-${payload.match_id}`}
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 6 : 3.5}
                      fill={isSelected ? '#67e8f9' : '#08101c'}
                      stroke="#38e8ff"
                      strokeWidth={isSelected ? 2.5 : 2}
                      style={{ cursor: 'pointer' }}
                    />
                  )
                }}
                activeDot={{ r: 6.5, fill: '#67e8f9', stroke: '#070b12', strokeWidth: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full flex items-center justify-center text-xs font-mono text-slate-500">
            NO TREND TELEMETRY
          </div>
        )}
      </div>
    </div>
  )
}
