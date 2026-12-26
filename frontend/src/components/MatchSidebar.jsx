import { Trash2, UploadCloud, Upload } from 'lucide-react'
import { formatMapName, formatOrdinal, formatShortDate } from '../api'

const GRADE_STYLES = {
  S: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  A: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
  B: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
  C: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  D: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
}

const RESULT_STYLES = {
  WIN: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  LOSS: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  TIE: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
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
    <aside className="flex flex-col w-full lg:w-80 xl:w-[330px] shrink-0 bg-[#0d1320] border-b lg:border-b-0 lg:border-r border-slate-800/80 lg:h-[calc(100vh-61px)] lg:sticky lg:top-[61px]">
      <div className="p-4 border-b border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Match History
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono">
              {matches.length} {matches.length === 1 ? 'game' : 'games'}
              {matches.length > 0 ? ` · ${winRate}% WR` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 px-2.5 py-1.5 text-xs font-semibold text-cyan-300 transition cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Add .dem
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5 max-h-[300px] lg:max-h-none">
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
              className={`group relative rounded-xl border p-3 transition cursor-pointer ${
                isActive
                  ? 'bg-slate-800/80 border-cyan-500/60 shadow-[0_0_0_1px_rgba(6,182,212,0.2)]'
                  : 'bg-[#111827]/70 border-slate-800/70 hover:bg-slate-800/45 hover:border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-100 truncate">
                      {formatMapName(m.map_name)}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wide ${
                        RESULT_STYLES[m.result] || RESULT_STYLES.TIE
                      }`}
                    >
                      {m.result}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-400">
                    <span className="font-mono font-semibold text-slate-200">
                      {m.score_team}-{m.score_enemy}
                    </span>
                    <span>·</span>
                    <span className="truncate">{m.rank_tier}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`inline-flex items-center justify-center w-7 h-7 rounded-lg border text-xs font-extrabold font-mono ${
                      GRADE_STYLES[m.grade] || GRADE_STYLES.B
                    }`}
                    title={`${formatOrdinal(m.overall_percentile)} percentile`}
                  >
                    {m.grade}
                  </span>
                </div>
              </div>

              <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                <div className="flex items-center gap-3 font-mono">
                  <span>
                    <strong className="text-slate-200">{m.kills}</strong>/{m.deaths}/{m.assists}
                  </span>
                  <span>
                    ADR <strong className="text-cyan-300">{m.adr.toFixed(0)}</strong>
                  </span>
                  <span>
                    K/D <strong className="text-slate-200">{m.kd_ratio.toFixed(2)}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-slate-500">
                    {formatShortDate(m.played_at)}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onDelete(m.id)
                    }}
                    className="p-1 rounded hover:bg-rose-500/20 text-slate-500 hover:text-rose-400 transition cursor-pointer"
                    title="Delete match"
                    aria-label="Delete match"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          )
        })}

        {matches.length === 0 && (
          <div className="text-center py-10 px-4 text-slate-500 text-xs space-y-2">
            <UploadCloud className="w-6 h-6 mx-auto opacity-50 text-cyan-400" />
            <p className="font-medium text-slate-300">No demos uploaded yet</p>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Upload a CS2 <code className="text-slate-400">.dem</code> file to populate your match history and radar benchmarks.
            </p>
          </div>
        )}
      </div>
    </aside>
  )
}
