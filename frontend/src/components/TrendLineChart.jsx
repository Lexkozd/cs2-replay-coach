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
    <div className="rounded-lg border-2 border-[#18181b] bg-[#fffdf8] px-3.5 py-2.5 text-xs shadow-[3px_3px_0_#18181b]">
      <div className="font-display text-sm text-[#18181b]">{pt.label}</div>
      <div className="mt-1 space-y-1 font-mono text-[11px]">
        <div className="flex justify-between gap-5">
          <span className="text-[#52525b]">{metricLabel}</span>
          <span className="text-[#e6007e] font-bold">{formatted}</span>
        </div>
        <div className="flex justify-between gap-5">
          <span className="text-[#52525b]">Rank Avg</span>
          <span className="text-[#c86455] font-bold">{avgFormatted}</span>
        </div>
        <div className="text-[10px] text-[#71717a] pt-0.5">
          {pt.result} · {pt.rank_tier}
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
    <div className="drawful-card p-5 flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h3 className="font-display text-base text-[#18181b]">
            Match-by-Match Trend
          </h3>
          <p className="text-[11px] font-mono text-[#52525b] mt-0.5">
            {meta.label} vs <span className="text-[#c86455] font-bold">{trends?.rank_tier}</span> avg
            {!meta.higher_is_better && ' (lower is better)'}
          </p>
        </div>

        <div className="flex flex-wrap gap-1">
          {METRIC_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setMetric(opt.key)}
              className={`px-2 py-1 rounded text-[10px] font-mono font-bold uppercase border-2 transition cursor-pointer ${
                metric === opt.key
                  ? 'bg-[#18181b] text-[#fffdf8] border-[#18181b] shadow-[2px_2px_0_#e6007e]'
                  : 'bg-[#fffdf8] text-[#52525b] border-[#18181b]/30 hover:border-[#18181b] hover:text-[#18181b]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="h-[330px] w-full min-w-0 rounded-lg border-2 border-[#18181b]/20 bg-[#f9f7f2] pr-2 pt-1">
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
              <CartesianGrid stroke="rgba(24, 24, 27, 0.14)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="short_label"
                tick={{ fill: '#52525b', fontSize: 10, fontFamily: 'Courier Prime, monospace', fontWeight: 700 }}
                tickLine={false}
                axisLine={{ stroke: '#18181b', strokeWidth: 1.5 }}
              />
              <YAxis
                domain={yDomain}
                tick={{ fill: '#52525b', fontSize: 10, fontFamily: 'Courier Prime, monospace' }}
                tickLine={false}
                axisLine={false}
              />
              {rankAvg !== null && (
                <ReferenceLine
                  y={rankAvg}
                  stroke="#c86455"
                  strokeDasharray="5 5"
                  strokeWidth={2}
                  label={{
                    value: `Avg ${metric === 'kd_ratio' ? rankAvg.toFixed(2) : rankAvg.toFixed(1)}`,
                    position: 'insideTopRight',
                    fill: '#b43c2c',
                    fontSize: 10,
                    fontWeight: 700,
                    fontFamily: 'Courier Prime, monospace',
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
                stroke="#e6007e"
                strokeWidth={3}
                dot={(props) => {
                  const { cx, cy, payload } = props
                  const isSelected = payload.match_id === selectedMatchId
                  return (
                    <circle
                      key={`dot-${payload.match_id}`}
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 6.5 : 4}
                      fill={isSelected ? '#e6007e' : '#fffdf8'}
                      stroke="#18181b"
                      strokeWidth={2}
                      style={{ cursor: 'pointer' }}
                    />
                  )
                }}
                activeDot={{ r: 7, fill: '#e6007e', stroke: '#18181b', strokeWidth: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full flex items-center justify-center text-xs font-mono text-[#71717a]">
            NO TREND DATA YET
          </div>
        )}
      </div>
    </div>
  )
}
