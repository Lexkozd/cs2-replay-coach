import { AlertTriangle, CheckCircle2, Flame } from 'lucide-react'
import { ordinalSuffix } from '../api'

function SegmentedPercentileBar({ percentile, variant }) {
  const segments = 24
  const clamped = Math.max(0, Math.min(100, percentile))
  const filledCount = Math.max(1, Math.round((clamped / 100) * segments))
  const isStrength = variant === 'strength'

  return (
    <div className="relative flex items-center gap-[3px] h-2.5 w-full">
      {Array.from({ length: segments }).map((_, idx) => {
        const filled = idx < filledCount
        return (
          <span
            key={idx}
            className={`h-full flex-1 rounded-[1px] transition-all duration-300 ${
              filled
                ? isStrength
                  ? 'bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.45)]'
                  : 'bg-orange-500 shadow-[0_0_6px_rgba(249,115,22,0.45)]'
                : isStrength
                ? 'bg-cyan-950/65'
                : 'bg-orange-950/55'
            }`}
          />
        )
      })}
      <div
        className="absolute -top-0.5 -bottom-0.5 w-[2px] bg-slate-200/80 pointer-events-none"
        style={{ left: '50%' }}
        title="Rank Average (50th percentile)"
      />
    </div>
  )
}

function CoachingCard({ card, variant }) {
  const isStrength = variant === 'strength'
  const cardClass = isStrength ? 'hud-card-cyan' : 'hud-card-orange'
  const accentText = isStrength ? 'text-cyan-300' : 'text-orange-400'
  const badgeClass = isStrength
    ? card.threshold_met
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
      : 'bg-cyan-500/15 text-cyan-200 border-cyan-400/40'
    : card.threshold_met
    ? 'bg-orange-500/20 text-orange-300 border-orange-400/55'
    : 'bg-amber-500/15 text-amber-200 border-amber-400/40'
  const Icon = isStrength ? CheckCircle2 : AlertTriangle

  return (
    <div className={`rounded-lg p-4 transition ${cardClass}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Icon className={`w-4 h-4 shrink-0 ${accentText}`} />
          <h4 className="font-display font-bold text-sm uppercase tracking-wide text-slate-100 truncate">
            {card.label}
          </h4>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {!isStrength && (
            <span className="inline-flex items-center gap-1 text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border border-orange-500/35 bg-orange-950/60 text-orange-200">
              <Flame className="w-2.5 h-2.5 text-orange-400" />
              {card.impact_label} Impact
            </span>
          )}
          <span className={`text-[9px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${badgeClass}`}>
            {card.badge}
          </span>
        </div>
      </div>

      <div className="mt-3 flex items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <span className={`font-display text-2xl font-bold tracking-tight ${accentText}`}>
            {card.player_display}
          </span>
          <span className="text-[11px] font-mono text-slate-400">
            vs avg <strong className="text-slate-200">{card.rank_avg_display}</strong>
          </span>
        </div>
        <span className="font-display text-sm font-bold text-slate-100">
          {card.percentile.toFixed(0)}
          <span className="text-[10px] font-mono text-slate-400 font-normal ml-0.5">
            {ordinalSuffix(card.percentile)} %ile
          </span>
        </span>
      </div>

      <div className="mt-2.5">
        <SegmentedPercentileBar percentile={card.percentile} variant={variant} />
      </div>

      <p className="mt-3 text-xs leading-relaxed text-slate-300/95">
        {card.tip}
      </p>
    </div>
  )
}

export default function CoachingCards({ strengths, focusAreas }) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      <section className="hud-panel p-5 flex flex-col">
        <div className="hud-cyan-bar mb-3 opacity-80" />
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
            <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100">
              What Went Well
            </h3>
          </div>
          <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded border border-cyan-500/35 bg-cyan-950/50 text-cyan-300">
            [ Strengths &gt;75th %ile ]
          </span>
        </div>

        <div className="space-y-3">
          {strengths?.length > 0 ? (
            strengths.map((card) => (
              <CoachingCard key={card.stat_key} card={card} variant="strength" />
            ))
          ) : (
            <div className="rounded-lg border border-cyan-500/20 bg-[#08101c] p-4 text-xs text-slate-400">
              No standout metrics above the 55th percentile in this match. Try lowering the comparison tier to inspect foundational strengths.
            </div>
          )}
        </div>
      </section>

      <section className="hud-panel-orange p-5 flex flex-col">
        <div className="hud-hazard-bar mb-3" />
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-orange-400" />
            <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-orange-100">
              Focus Areas
            </h3>
          </div>
          <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded border border-orange-500/40 bg-orange-950/50 text-orange-300">
            [ Leaks &lt;35th %ile · win weight ]
          </span>
        </div>

        <div className="space-y-3">
          {focusAreas?.length > 0 ? (
            focusAreas.map((card) => (
              <CoachingCard key={card.stat_key} card={card} variant="focus" />
            ))
          ) : (
            <div className="rounded-lg border border-orange-500/25 bg-[#120d0c] p-4 text-xs text-slate-400">
              Clean game! None of your core metrics fell below the 55th percentile against this rank tier.
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
