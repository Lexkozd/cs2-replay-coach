import { AlertTriangle, CheckCircle2, Flame, Target } from 'lucide-react'
import { ordinalSuffix } from '../api'

function PercentileBar({ percentile, variant }) {
  const fill = variant === 'strength' ? 'bg-emerald-400' : 'bg-amber-400'
  const track = variant === 'strength' ? 'bg-emerald-950/60' : 'bg-amber-950/60'
  return (
    <div className={`relative h-2 w-full rounded-full overflow-hidden ${track}`}>
      <div
        className={`h-full rounded-full transition-all duration-500 ${fill}`}
        style={{ width: `${Math.max(4, Math.min(99, percentile))}%` }}
      />
      <div
        className="absolute top-0 bottom-0 w-px bg-slate-300/60"
        style={{ left: '50%' }}
        title="Rank Average (50th percentile)"
      />
    </div>
  )
}

function CoachingCard({ card, variant }) {
  const isStrength = variant === 'strength'
  const containerClass = isStrength
    ? 'bg-emerald-950/25 border-emerald-500/35 hover:border-emerald-400/60'
    : 'bg-amber-950/25 border-amber-500/35 hover:border-amber-400/60'
  const badgeClass = isStrength
    ? card.threshold_met
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : 'bg-emerald-500/10 text-emerald-300/80 border-emerald-500/25'
    : card.threshold_met
    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
    : 'bg-amber-500/10 text-amber-300/80 border-amber-500/25'
  const accentText = isStrength ? 'text-emerald-300' : 'text-amber-300'
  const Icon = isStrength ? CheckCircle2 : AlertTriangle

  return (
    <div className={`rounded-xl border p-4 transition ${containerClass}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Icon className={`w-4 h-4 shrink-0 ${accentText}`} />
          <h4 className="font-bold text-sm text-slate-100 truncate">{card.label}</h4>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {!isStrength && (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded border border-slate-700 bg-slate-900/70 text-slate-300">
              <Flame className="w-2.5 h-2.5 text-amber-400" />
              {card.impact_label} Impact
            </span>
          )}
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeClass}`}>
            {card.badge}
          </span>
        </div>
      </div>

      <div className="mt-3 flex items-baseline justify-between gap-3 font-mono">
        <div className="flex items-baseline gap-2">
          <span className={`text-xl font-extrabold ${accentText}`}>{card.player_display}</span>
          <span className="text-[11px] text-slate-400">
            vs avg <strong className="text-slate-200">{card.rank_avg_display}</strong>
          </span>
        </div>
        <span className="text-xs font-bold text-slate-200">
          {card.percentile.toFixed(0)}<span className="text-[10px] text-slate-400 font-normal">{ordinalSuffix(card.percentile)} %ile</span>
        </span>
      </div>

      <div className="mt-2">
        <PercentileBar percentile={card.percentile} variant={variant} />
      </div>

      <p className="mt-3 text-xs leading-relaxed text-slate-300">
        {card.tip}
      </p>
    </div>
  )
}

export default function CoachingCards({ strengths, focusAreas }) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      <section className="rounded-2xl bg-[#111827] border border-slate-800/80 p-5">
        <div className="flex items-center justify-between mb-3.5">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <h3 className="text-sm font-bold text-slate-100">What Went Well</h3>
          </div>
          <span className="text-[11px] text-emerald-400/90 font-mono">
            Strengths (&gt;75th %ile)
          </span>
        </div>

        <div className="space-y-3">
          {strengths?.length > 0 ? (
            strengths.map((card) => (
              <CoachingCard key={card.stat_key} card={card} variant="strength" />
            ))
          ) : (
            <div className="rounded-xl border border-slate-800 bg-[#0d1320] p-4 text-xs text-slate-400">
              No standout metrics above the 55th percentile in this match. Try lowering the comparison tier to inspect foundational strengths.
            </div>
          )}
        </div>
      </section>

      <section className="rounded-2xl bg-[#111827] border border-slate-800/80 p-5">
        <div className="flex items-center justify-between mb-3.5">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold text-slate-100">Focus Areas</h3>
          </div>
          <span className="text-[11px] text-amber-400/90 font-mono">
            Leaks (&lt;35th %ile × win weight)
          </span>
        </div>

        <div className="space-y-3">
          {focusAreas?.length > 0 ? (
            focusAreas.map((card) => (
              <CoachingCard key={card.stat_key} card={card} variant="focus" />
            ))
          ) : (
            <div className="rounded-xl border border-slate-800 bg-[#0d1320] p-4 text-xs text-slate-400">
              Clean game! None of your core metrics fell below the 55th percentile against this rank tier.
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
