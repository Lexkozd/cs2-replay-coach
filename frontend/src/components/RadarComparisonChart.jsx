import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'
import { formatOrdinal } from '../api'

const SHORT_LABELS = {
  kast_pct: 'KAST %',
  adr: 'ADR',
  untraded_death_pct: 'Trade Disc.',
  kd_ratio: 'K/D',
  opening_duel_win_pct: 'Opening',
  utility_damage_per_round: 'Util Dmg',
  flash_assists_per_match: 'Flashes',
  hs_pct: 'HS %',
}

function CustomTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const row = payload[0].payload
  return (
    <div className="rounded-xl border border-slate-700 bg-[#0d1320]/95 px-3.5 py-2.5 text-xs shadow-xl backdrop-blur">
      <div className="font-semibold text-slate-100 flex items-center justify-between gap-4">
        <span>{row.fullLabel}</span>
        <span className="font-mono text-cyan-300">{formatOrdinal(row.percentile)} %ile</span>
      </div>
      <div className="mt-1.5 space-y-1 text-[11px] font-mono">
        <div className="flex justify-between gap-6">
          <span className="text-slate-400">You</span>
          <span className="text-slate-100 font-semibold">{row.playerDisplay}</span>
        </div>
        <div className="flex justify-between gap-6">
          <span className="text-slate-400">Rank Avg (50th)</span>
          <span className="text-slate-300">{row.rankAvgDisplay}</span>
        </div>
        <div className="flex justify-between gap-6">
          <span className="text-slate-400">p25 – p75</span>
          <span className="text-slate-400">
            {row.p25} – {row.p75}
          </span>
        </div>
        {!row.higherIsBetter && (
          <div className="text-[10px] text-amber-300/90 pt-0.5 font-sans">
            Lower raw value = higher percentile
          </div>
        )}
      </div>
    </div>
  )
}

export default function RadarComparisonChart({ stats, comparedRankTier }) {
  const data = (stats || []).map((s) => ({
    metric: SHORT_LABELS[s.stat_key] || s.label,
    fullLabel: s.label,
    percentile: s.percentile,
    rankAvgPercentile: 50,
    playerDisplay: s.player_display,
    rankAvgDisplay: s.rank_avg_display,
    p25: s.p25,
    p75: s.p75,
    higherIsBetter: s.higher_is_better,
  }))

  return (
    <div className="rounded-2xl bg-[#111827] border border-slate-800/80 p-5 flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div>
          <h3 className="text-sm font-bold text-slate-100">Rank Percentile Radar</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Your match profile vs <span className="text-slate-200 font-medium">{comparedRankTier}</span> average
          </p>
        </div>
        <div className="flex items-center gap-4 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-cyan-300 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400/80 inline-block" />
            You
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-400 font-medium">
            <span className="w-3 border-t-2 border-dashed border-slate-400 inline-block" />
            Rank Avg (50th)
          </span>
        </div>
      </div>

      <div className="h-[340px] w-full min-w-0">
        {data.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <RadarChart data={data} cx="50%" cy="52%" outerRadius="70%">
              <PolarGrid stroke="#1e293b" />
              <PolarAngleAxis
                dataKey="metric"
                tick={{ fill: '#cbd5e1', fontSize: 11, fontWeight: 500 }}
              />
              <PolarRadiusAxis
                angle={67.5}
                domain={[0, 100]}
                tickCount={5}
                tick={{ fill: '#64748b', fontSize: 9 }}
                axisLine={false}
              />
              <Radar
                name="Rank Average"
                dataKey="rankAvgPercentile"
                stroke="#94a3b8"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                fill="#475569"
                fillOpacity={0.14}
              />
              <Radar
                name="You"
                dataKey="percentile"
                stroke="#22d3ee"
                strokeWidth={2.5}
                fill="#06b6d4"
                fillOpacity={0.28}
                dot={{ r: 3.5, fill: '#22d3ee', stroke: '#0a0e17', strokeWidth: 1.5 }}
              />
              <Tooltip content={<CustomTooltip />} />
            </RadarChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full flex items-center justify-center text-xs text-slate-500">
            No radar data available.
          </div>
        )}
      </div>
    </div>
  )
}
