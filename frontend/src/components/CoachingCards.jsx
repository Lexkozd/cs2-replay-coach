import { AlertTriangle, CheckCircle2, Flame } from 'lucide-react'
import { ordinalSuffix } from '../api'

const WINNER_URL = `${import.meta.env.BASE_URL}assets/drawful/winner-stamp.png`

function CrayonPercentileBar({ percentile, variant }) {
  const segments = 20
  const clamped = Math.max(0, Math.min(100, percentile))
  const filledCount = Math.max(1, Math.round((clamped / 100) * segments))
  const isStrength = variant === 'strength'

  return (
    <div className="relative flex items-center gap-[3px] h-3 w-full">
      {Array.from({ length: segments }).map((_, idx) => {
        const filled = idx < filledCount
        return (
          <span
            key={idx}
            className={`h-full flex-1 rounded-[2px] border border-[#18181b]/70 transition-all duration-300 ${
              filled
                ? isStrength
                  ? 'bg-[#22864b]'
                  : 'bg-[#c86455]'
                : 'bg-[#ede9de]'
            }`}
          />
        )
      })}
      <div
        className="absolute -top-1 -bottom-1 w-[2.5px] bg-[#18181b] pointer-events-none"
        style={{ left: '50%' }}
        title="Rank Average (50th percentile)"
      />
    </div>
  )
}

function CoachingCard({ card, variant }) {
  const isStrength = variant === 'strength'
  const cardClass = isStrength ? 'drawful-card-green' : 'drawful-card-coral'
  const accentText = isStrength ? 'text-[#1f7a44]' : 'text-[#b43c2c]'
  const Icon = isStrength ? CheckCircle2 : AlertTriangle

  return (
    <div className={`p-4 transition ${cardClass}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Icon className={`w-4 h-4 shrink-0 ${accentText}`} />
          <h4 className="font-display text-base text-[#18181b] truncate">
            {card.label}
          </h4>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {!isStrength && (
            <span className="inline-flex items-center gap-1 text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border border-[#18181b] bg-[#fffbf0] text-[#18181b]">
              <Flame className="w-2.5 h-2.5 text-[#c86455]" />
              {card.impact_label}
            </span>
          )}
          <span className={`text-[9px] drawful-stamp ${isStrength ? 'drawful-stamp-green' : 'drawful-stamp-coral'}`}>
            {card.badge}
          </span>
        </div>
      </div>

      <div className="mt-3 flex items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <span className={`font-display text-2xl ${accentText}`}>
            {card.player_display}
          </span>
          <span className="text-[11px] font-mono text-[#52525b]">
            vs avg <strong className="text-[#18181b]">{card.rank_avg_display}</strong>
          </span>
        </div>
        <span className="font-display text-base text-[#18181b]">
          {card.percentile.toFixed(0)}
          <span className="text-[10.5px] font-mono text-[#52525b] ml-0.5">
            {ordinalSuffix(card.percentile)} %ile
          </span>
        </span>
      </div>

      <div className="mt-2.5">
        <CrayonPercentileBar percentile={card.percentile} variant={variant} />
      </div>

      <p className="mt-3 text-xs font-mono leading-relaxed text-[#3f3f46]">
        {card.tip}
      </p>
    </div>
  )
}

export default function CoachingCards({ strengths, focusAreas }) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      <section className="drawful-card p-5 flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <img src={WINNER_URL} alt="" className="w-9 h-9 object-contain ink-blend shrink-0" />
            <h3 className="font-display text-lg text-[#18181b]">
              What Went Well
            </h3>
          </div>
          <span className="drawful-stamp drawful-stamp-green text-[9.5px]">
            Winner &gt;75th
          </span>
        </div>

        <div className="space-y-3">
          {strengths?.length > 0 ? (
            strengths.map((card) => (
              <CoachingCard key={card.stat_key} card={card} variant="strength" />
            ))
          ) : (
            <div className="rounded-lg border-2 border-dashed border-[#18181b]/25 bg-[#f9f7f2] p-4 text-xs font-mono text-[#52525b]">
              No standout metrics above the 55th percentile in this match. Try lowering the comparison tier to inspect strengths.
            </div>
          )}
        </div>
      </section>

      <section className="drawful-card p-5 flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-[#c86455]" />
            <h3 className="font-display text-lg text-[#18181b]">
              Focus Areas
            </h3>
          </div>
          <span className="drawful-stamp drawful-stamp-coral text-[9.5px]">
            Needs Ink &lt;35th
          </span>
        </div>

        <div className="space-y-3">
          {focusAreas?.length > 0 ? (
            focusAreas.map((card) => (
              <CoachingCard key={card.stat_key} card={card} variant="focus" />
            ))
          ) : (
            <div className="rounded-lg border-2 border-dashed border-[#18181b]/25 bg-[#f9f7f2] p-4 text-xs font-mono text-[#52525b]">
              Clean game! None of your core metrics fell below the 55th percentile against this rank tier.
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
