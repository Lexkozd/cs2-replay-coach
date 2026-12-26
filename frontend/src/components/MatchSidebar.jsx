import { Download, Globe, Plus, Trash2, Upload, UploadCloud } from 'lucide-react'
import { formatMapName, formatOrdinal, formatShortDate } from '../api'

const GRADE_STYLES = {
  S: 'bg-[#e6007e] text-[#fffdf8] border-[#18181b]',
  A: 'bg-[#22864b] text-[#fffdf8] border-[#18181b]',
  B: 'bg-[#2563eb] text-[#fffdf8] border-[#18181b]',
  C: 'bg-[#c99a32] text-[#18181b] border-[#18181b]',
  D: 'bg-[#c86455] text-[#fffdf8] border-[#18181b]',
}

const RESULT_STYLES = {
  WIN: 'drawful-stamp drawful-stamp-green',
  LOSS: 'drawful-stamp drawful-stamp-coral',
  TIE: 'drawful-stamp text-[#52525b] bg-[#f3efe4]',
}

const PENCIL_BAR_URL = `${import.meta.env.BASE_URL}assets/drawful/pencil-bar.png`

export default function MatchSidebar({
  matches = [],
  steamMatches = [],
  leetifyMatches = [],
  selectedId,
  onSelect,
  onDelete,
  onOpenUpload,
}) {
  const wins = matches.filter((m) => m.result === 'WIN').length
  const winRate = matches.length ? Math.round((wins / matches.length) * 100) : 0
  const unanalyzedSteam = steamMatches.filter((sm) => sm.status !== 'ANALYZED')
  const syncedTotal = unanalyzedSteam.length + leetifyMatches.length

  return (
    <aside className="flex flex-col w-full lg:w-[300px] xl:w-[315px] shrink-0 bg-[#f0ece1]/95 border-b-2 lg:border-b-0 lg:border-r-2 border-[#18181b] lg:h-[calc(100vh-68px)] lg:sticky lg:top-[68px]">
      <div className="p-4 border-b-2 border-[#18181b]/15 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-base text-[#18181b] tracking-wide">
              Match Sketchbook
            </h2>
            <p className="text-[11px] font-mono text-[#52525b] mt-0.5">
              {matches.length} {matches.length === 1 ? 'demo' : 'demos'}
              {matches.length > 0 ? ` · ${winRate}% WR` : ''}
              {syncedTotal > 0 ? ` · ${syncedTotal} synced` : ''}
            </p>
          </div>
          <span
            className="w-3 h-3 mt-1 rounded-full bg-[#e6007e] border-2 border-[#18181b]"
            aria-hidden="true"
          />
        </div>

        <button
          type="button"
          onClick={onOpenUpload}
          className="w-full drawful-btn-ink px-3 py-2 font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add .dem Replay
        </button>

        <img
          src={PENCIL_BAR_URL}
          alt=""
          aria-hidden="true"
          className="w-full h-7 object-contain ink-blend opacity-90 select-none pointer-events-none"
        />
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 max-h-[320px] lg:max-h-none">
        {/* Analyzed .dem Matches */}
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
              className={`group relative p-3 transition cursor-pointer ${
                isActive
                  ? 'drawful-card-magenta'
                  : 'drawful-card hover:-translate-y-0.5'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm text-[#18181b] truncate">
                      {formatMapName(m.map_name)}
                    </span>
                    <span className={`text-[9px] ${RESULT_STYLES[m.result] || RESULT_STYLES.TIE}`}>
                      {m.result} {m.score_team}-{m.score_enemy}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-1 text-[10px] font-mono text-[#52525b]">
                    <span>{formatShortDate(m.played_at)}</span>
                    <span>·</span>
                    <span className="truncate">{m.rank_tier}</span>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center justify-center w-7 h-7 rounded border-2 text-xs font-bold font-display shrink-0 ${
                    GRADE_STYLES[m.grade] || GRADE_STYLES.B
                  }`}
                  title={`${formatOrdinal(m.overall_percentile)} percentile`}
                >
                  {m.grade}
                </span>
              </div>

              <div className="mt-2.5 pt-2 border-t border-dashed border-[#18181b]/20 flex items-center justify-between text-[11px] font-mono">
                <div className="flex items-center gap-2.5 text-[#52525b]">
                  <span className="text-[#18181b] font-bold">
                    {m.kills}/{m.deaths}/{m.assists}
                  </span>
                  <span>
                    ADR <strong className="text-[#e6007e]">{m.adr.toFixed(1)}</strong>
                  </span>
                  <span>
                    K/D <strong className="text-[#18181b]">{m.kd_ratio.toFixed(2)}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onDelete(m.id)
                  }}
                  className="p-1 rounded hover:bg-[#c86455]/20 text-[#71717a] hover:text-[#b43c2c] transition cursor-pointer"
                  title="Delete match"
                  aria-label="Delete match"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )
        })}

        {/* Empty state when no .dem AND no synced games */}
        {matches.length === 0 && syncedTotal === 0 && (
          <div className="rounded-xl border-2 border-dashed border-[#18181b]/30 bg-[#fffdf8]/75 text-center py-7 px-4 text-[#52525b] text-xs space-y-2">
            <UploadCloud className="w-6 h-6 mx-auto text-[#e6007e]" />
            <p className="font-display text-sm text-[#18181b]">
              No Games Yet
            </p>
            <p className="text-[11px] font-mono leading-relaxed">
              Drop a CS2 <code className="text-[#e6007e] font-bold">.dem</code> file or sync a share code in Settings.
            </p>
          </div>
        )}

        {/* Synced Steam & Leetify Games (Ready to Download / Analyze) */}
        {syncedTotal > 0 && (
          <div className="pt-2 space-y-2">
            <div className="drawful-rule mb-2" />
            <div className="flex items-center justify-between px-0.5">
              <h3 className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#18181b]">
                Synced Games ({syncedTotal})
              </h3>
              <span className="text-[9px] font-mono uppercase text-[#22864b] font-bold">
                Ready
              </span>
            </div>

            {unanalyzedSteam.map((sm) => (
              <div
                key={`sm-${sm.id}`}
                className="drawful-card-gold p-2.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] font-bold text-[#18181b] truncate" title={sm.share_code}>
                      {sm.share_code.slice(0, 16)}…
                    </div>
                    <div className="text-[9.5px] font-mono text-[#52525b]">
                      ID: {sm.match_id_decoded || '—'} · Steam
                    </div>
                  </div>
                  <span className="drawful-stamp drawful-stamp-magenta text-[8.5px] shrink-0">
                    Steam
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {sm.steam_launch_url && (
                    <a
                      href={sm.steam_launch_url}
                      className="flex-1 drawful-btn-paper px-2 py-1 text-[9.5px] font-mono font-bold inline-flex items-center justify-center gap-1"
                    >
                      <Download className="w-2.5 h-2.5" />
                      CS2
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={onOpenUpload}
                    className="flex-1 drawful-btn-ink px-2 py-1 text-[9.5px] font-mono font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-2.5 h-2.5" />
                    .dem
                  </button>
                </div>
              </div>
            ))}

            {leetifyMatches.slice(0, 8).map((rm, idx) => (
              <div
                key={`lf-${rm.id || idx}`}
                className="drawful-card-green p-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-display text-xs text-[#18181b] truncate flex items-center gap-1">
                    <Globe className="w-3 h-3 text-[#22864b] shrink-0" />
                    {formatMapName(rm.map_name || rm.map || 'Match')}
                  </div>
                  <div className="text-[9.5px] font-mono text-[#52525b] truncate">
                    {rm.outcome || rm.result || 'Leetify'} · {rm.data_source || rm.dataSource || 'CS2'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenUpload}
                  className="drawful-btn-paper px-2 py-1 text-[9px] font-mono font-bold shrink-0 cursor-pointer"
                >
                  +.dem
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  )
}
