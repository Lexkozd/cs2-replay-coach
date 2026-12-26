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
    <div className="rounded-lg border border-cyan-400/50 bg-[#08101c]/95 px-3.5 py-2.5 text-xs shadow-[0_0_20px_rgba(34,211,238,0.18)] backdrop-blur">
      <div className="font-display font-bold uppercase tracking-wide text-slate-100 flex items-center justify-between gap-4">
        <span>{row.fullLabel}</span>
        <span className="font-mono text-cyan-300">{formatOrdinal(row.percentile)} %ile</span>
      </div>
      <div className="mt-1.5 space-y-1 text-[11px] font-mono">
        <div className="flex justify-between gap-6">
          <span className="text-slate-400">You</span>
          <span className="text-cyan-200 font-semibold">{row.playerDisplay}</span>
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
          <div className="text-[10px] text-orange-300 pt-0.5 font-sans">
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
    <div className="hud-panel p-5 flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div>
          <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100">
            Rank Percentile Radar
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Your match profile vs{' '}
            <span className="text-slate-200 font-semibold">{comparedRankTier}</span> average
          </p>
        </div>
        <div className="flex items-center gap-3.5 text-[10px] font-mono uppercase tracking-wider">
          <span className="inline-flex items-center gap-1.5 text-cyan-300">
            <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
            You
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <span className="w-3 border-t-2 border-dashed border-slate-400 inline-block" />
            Avg (50th)
          </span>
        </div>
      </div>

      <div className="hud-radar-frame h-[330px] w-full min-w-0 rounded-lg border border-cyan-500/15 overflow-hidden">
        {data.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <RadarChart data={data} cx="50%" cy="52%" outerRadius="70%">
              <defs>
                <filter id="hud-cyan-glow" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="3" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              <PolarGrid stroke="rgba(56, 189, 248, 0.22)" />
              <PolarAngleAxis
                dataKey="metric"
                tick={{ fill: '#e2e8f0', fontSize: 11, fontWeight: 600, fontFamily: 'Chakra Petch, sans-serif' }}
              />
              <PolarRadiusAxis
                angle={67.5}
                domain={[0, 100]}
                tickCount={5}
                tick={{ fill: '#64748b', fontSize: 9, fontFamily: 'JetBrains Mono, monospace' }}
                axisLine={false}
              />
              <Radar
                name="Rank Average"
                dataKey="rankAvgPercentile"
                stroke="#94a3b8"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                fill="#475569"
                fillOpacity={0.12}
              />
              <Radar
                name="You"
                dataKey="percentile"
                stroke="#38e8ff"
                strokeWidth={2.5}
                fill="#06b6d4"
                fillOpacity={0.32}
                filter="url(#hud-cyan-glow)"
                dot={{ r: 3.5, fill: '#67e8f9', stroke: '#070b12', strokeWidth: 1.5 }}
              />
              <Tooltip content={<CustomTooltip />} />
            </RadarChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full flex items-center justify-center text-xs font-mono text-slate-500">
            NO RADAR TELEMETRY
          </div>
        )}
      </div>
    </div>
  )
}
