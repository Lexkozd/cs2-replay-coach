import { Plus, Trash2, UploadCloud } from 'lucide-react'
import { formatMapName, formatOrdinal, formatShortDate } from '../api'

const GRADE_STYLES = {
  S: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/60 shadow-[0_0_10px_rgba(34,211,238,0.2)]',
  A: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50',
  B: 'bg-sky-500/20 text-sky-300 border-sky-400/50',
  C: 'bg-orange-500/20 text-orange-300 border-orange-400/50',
  D: 'bg-rose-500/20 text-rose-300 border-rose-400/50',
}

const RESULT_STYLES = {
  WIN: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/45',
  LOSS: 'bg-rose-500/15 text-rose-300 border-rose-400/45',
  TIE: 'bg-slate-600/20 text-slate-300 border-slate-500/45',
}

export default function MatchSidebar({
  matches,
  selectedId,
  onSelect,
  onDelete,
  onOpenUpload,
}) {
  const wins = matches.filter((m) => m.result === 'WIN').length
  const winRate = matches.length ? Math.round((wins / matches.length) * 100) : 0

  return (
    <aside className="flex flex-col w-full lg:w-[295px] xl:w-[310px] shrink-0 bg-[#080e18]/95 border-b lg:border-b-0 lg:border-r border-cyan-500/20 lg:h-[calc(100vh-66px)] lg:sticky lg:top-[66px]">
      <div className="p-4 border-b border-cyan-500/15 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100">
              Match History
            </h2>
            <p className="text-[10px] text-slate-400 mt-0.5 font-mono uppercase tracking-wider">
              [ {matches.length} {matches.length === 1 ? 'GAME' : 'GAMES'}
              {matches.length > 0 ? ` · ${winRate}% WR` : ''} ]
            </p>
          </div>
          <span
            className="w-2.5 h-2.5 mt-1 rounded-full bg-cyan-400 shadow-[0_0_10px_#22d3ee]"
            aria-hidden="true"
          />
        </div>

        <button
          type="button"
          onClick={onOpenUpload}
          className="w-full hud-btn-orange rounded-lg px-3 py-2 font-display text-xs font-bold uppercase tracking-[0.1em] inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add .dem
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2 max-h-[280px] lg:max-h-none">
        {matches.map((m) => {
          const isActive = m.id === selectedId
          return (
            <div
              key={m.id}
              onClick={() => onSelect(m.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelect(m.id)
                }
              }}
              className={`group relative rounded-lg border p-3 transition cursor-pointer ${
                isActive
                  ? 'hud-card-cyan border-cyan-400/75 shadow-[0_0_18px_rgba(34,211,238,0.16)]'
                  : 'bg-[#0b1320]/85 border-slate-800/90 hover:border-cyan-500/40 hover:bg-[#0e192b]/90'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-display font-bold text-sm uppercase tracking-wide text-slate-100 truncate">
                      {formatMapName(m.map_name)}
                    </span>
                    <span
                      className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border uppercase tracking-wider ${
                        RESULT_STYLES[m.result] || RESULT_STYLES.TIE
                      }`}
                    >
                      {m.result} {m.score_team}-{m.score_enemy}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-[10px] font-mono text-slate-400">
                    <span>{formatShortDate(m.played_at)}</span>
                    <span className="text-slate-600">|</span>
                    <span className="truncate">{m.rank_tier}</span>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center justify-center w-6 h-6 rounded border text-[11px] font-bold font-display shrink-0 ${
                    GRADE_STYLES[m.grade] || GRADE_STYLES.B
                  }`}
                  title={`${formatOrdinal(m.overall_percentile)} percentile`}
                >
                  {m.grade}
                </span>
              </div>

              <div className="mt-2.5 pt-2 border-t border-cyan-500/15 flex items-center justify-between text-[11px] font-mono">
                <div className="flex items-center gap-2.5 text-slate-400">
                  <span className="text-slate-100 font-semibold">
                    {m.kills}/{m.deaths}/{m.assists}
                  </span>
                  <span>
                    ADR <strong className="text-cyan-300">{m.adr.toFixed(1)}</strong>
                  </span>
                  <span>
                    K/D <strong className="text-slate-200">{m.kd_ratio.toFixed(2)}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onDelete(m.id)
                  }}
                  className="p-1 rounded hover:bg-rose-500/20 text-slate-500 hover:text-rose-300 transition cursor-pointer"
                  title="Delete match"
                  aria-label="Delete match"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          )
        })}

        {matches.length === 0 && (
          <div className="rounded-lg border border-dashed border-cyan-500/25 bg-[#0b1320]/60 text-center py-8 px-4 text-slate-400 text-xs space-y-2">
            <UploadCloud className="w-6 h-6 mx-auto text-cyan-400/70" />
            <p className="font-display font-semibold uppercase tracking-wider text-slate-200">
              No Demos Uploaded
            </p>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Drop a CS2 <code className="text-cyan-300">.dem</code> file to populate your HUD.
            </p>
          </div>
        )}
      </div>
    </aside>
  )
}
