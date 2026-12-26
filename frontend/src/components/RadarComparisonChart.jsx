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
    <div className="rounded-lg border-2 border-[#18181b] bg-[#fffdf8] px-3.5 py-2.5 text-xs shadow-[3px_3px_0_#18181b]">
      <div className="font-display text-sm text-[#18181b] flex items-center justify-between gap-4">
        <span>{row.fullLabel}</span>
        <span className="font-mono font-bold text-[#e6007e]">{formatOrdinal(row.percentile)} %ile</span>
      </div>
      <div className="mt-1.5 space-y-1 text-[11px] font-mono">
        <div className="flex justify-between gap-6">
          <span className="text-[#52525b]">You</span>
          <span className="text-[#18181b] font-bold">{row.playerDisplay}</span>
        </div>
        <div className="flex justify-between gap-6">
          <span className="text-[#52525b]">Rank Avg (50th)</span>
          <span className="text-[#c86455] font-bold">{row.rankAvgDisplay}</span>
        </div>
        <div className="flex justify-between gap-6">
          <span className="text-[#71717a]">p25 – p75</span>
          <span className="text-[#52525b]">
            {row.p25} – {row.p75}
          </span>
        </div>
        {!row.higherIsBetter && (
          <div className="text-[10px] text-[#b43c2c] pt-0.5">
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
    <div className="drawful-card p-5 flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div>
          <h3 className="font-display text-base text-[#18181b]">
            Rank Percentile Radar
          </h3>
          <p className="text-[11px] font-mono text-[#52525b] mt-0.5">
            You vs <span className="text-[#18181b] font-bold">{comparedRankTier}</span> avg
          </p>
        </div>
        <div className="flex items-center gap-3.5 text-[10px] font-mono font-bold uppercase tracking-wider">
          <span className="inline-flex items-center gap-1.5 text-[#e6007e]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#e6007e] border border-[#18181b]" />
            You
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#c86455]">
            <span className="w-3.5 border-t-2 border-dashed border-[#c86455] inline-block" />
            Avg (50th)
          </span>
        </div>
      </div>

      <div className="h-[330px] w-full min-w-0 rounded-lg border-2 border-[#18181b]/20 bg-[#f9f7f2] overflow-hidden">
        {data.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <RadarChart data={data} cx="50%" cy="52%" outerRadius="70%">
              <PolarGrid stroke="rgba(24, 24, 27, 0.22)" />
              <PolarAngleAxis
                dataKey="metric"
                tick={{ fill: '#18181b', fontSize: 11, fontWeight: 700, fontFamily: 'Courier Prime, monospace' }}
              />
              <PolarRadiusAxis
                angle={67.5}
                domain={[0, 100]}
                tickCount={5}
                tick={{ fill: '#71717a', fontSize: 9, fontFamily: 'Courier Prime, monospace' }}
                axisLine={false}
              />
              <Radar
                name="Rank Average"
                dataKey="rankAvgPercentile"
                stroke="#c86455"
                strokeWidth={2}
                strokeDasharray="5 4"
                fill="#c86455"
                fillOpacity={0.08}
              />
              <Radar
                name="You"
                dataKey="percentile"
                stroke="#e6007e"
                strokeWidth={2.5}
                fill="#e6007e"
                fillOpacity={0.22}
                dot={{ r: 4, fill: '#e6007e', stroke: '#18181b', strokeWidth: 1.5 }}
              />
              <Tooltip content={<CustomTooltip />} />
            </RadarChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full flex items-center justify-center text-xs font-mono text-[#71717a]">
            NO RADAR DOODLE YET
          </div>
        )}
      </div>
    </div>
  )
}
