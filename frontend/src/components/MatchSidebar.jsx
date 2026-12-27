import { useState } from 'react'
import { Check, Copy, Download, ExternalLink, FolderDown, Globe, Loader2, Plus, Star, Trash2, UploadCloud } from 'lucide-react'
import { copyTextToClipboard, formatMapName, formatOrdinal, formatShortDate } from '../api'

const GRADE_STYLES = {
  S: 'bg-[#e6007e] text-[#fffdf8] border-[#18181b]',
  A: 'bg-[#22864b] text-[#fffdf8] border-[#18181b]',
  B: 'bg-[#2563eb] text-[#fffdf8] border-[#18181b]',
  C: 'bg-[#c99a32] text-[#18181b] border-[#18181b]',
  D: 'bg-[#c86455] text-[#fffdf8] border-[#18181b]',
}

const COLOR_BAR = {
  magenta: 'bg-[#e6007e]',
  green: 'bg-[#22864b]',
  coral: 'bg-[#c86455]',
  gold: 'bg-[#c99a32]',
  blue: 'bg-[#2563eb]',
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
  downloadingKey = '',
  onSelect,
  onDelete,
  onOpenUpload,
  onOpenDownloaded,
  onDownloadSteamMatch,
  onDownloadLeetifyMatch,
}) {
  const wins = matches.filter((m) => m.result === 'WIN').length
  const winRate = matches.length ? Math.round((wins / matches.length) * 100) : 0
  const unanalyzedSteam = steamMatches.filter((sm) => sm.status !== 'ANALYZED')
  const syncedTotal = unanalyzedSteam.length + leetifyMatches.length
  const [copiedKey, setCopiedKey] = useState('')

  const handleCopy = async (key, text) => {
    const ok = await copyTextToClipboard(text)
    if (ok) {
      setCopiedKey(key)
      setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 1800)
    }
  }

  // Show favorites first, then newest
  const sortedMatches = [...matches].sort((a, b) => {
    if (Boolean(a.is_favorite) !== Boolean(b.is_favorite)) {
      return a.is_favorite ? -1 : 1
    }
    return 0
  })

  return (
    <aside className="flex flex-col w-full lg:w-[300px] xl:w-[315px] shrink-0 bg-[#f0ece1]/95 border-b-2 lg:border-b-0 lg:border-r-2 border-[#18181b] lg:h-[calc(100vh-68px)] lg:sticky lg:top-[68px]">
      <div className="p-4 border-b-2 border-[#18181b]/15 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-base text-[#18181b] tracking-wide">
              Match Sketchbook
            </h2>
            <p className="text-[11px] font-mono text-[#52525b] mt-0.5">
              {matches.length} downloaded
              {matches.length > 0 ? ` · ${winRate}% WR` : ''}
              {syncedTotal > 0 ? ` · ${syncedTotal} synced` : ''}
            </p>
          </div>
          <span
            className="w-3 h-3 mt-1 rounded-full bg-[#e6007e] border-2 border-[#18181b]"
            aria-hidden="true"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onOpenUpload}
            className="drawful-btn-ink px-2.5 py-2 font-mono text-[11px] font-bold uppercase inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Upload .dem
          </button>
          <button
            type="button"
            onClick={onOpenDownloaded}
            className="drawful-btn-paper px-2.5 py-2 font-mono text-[11px] font-bold uppercase inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <FolderDown className="w-3.5 h-3.5 text-[#e6007e]" />
            Downloaded
          </button>
        </div>

        <img
          src={PENCIL_BAR_URL}
          alt=""
          aria-hidden="true"
          className="w-full h-6 object-contain ink-blend opacity-90 select-none pointer-events-none"
        />
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 max-h-[340px] lg:max-h-none">
        {/* Downloaded / Analyzed .dem Matches */}
        {sortedMatches.map((m) => {
          const isActive = m.id === selectedId
          const barColor = COLOR_BAR[m.color_tag] || ''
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
              className={`group relative p-3 overflow-hidden transition cursor-pointer ${
                isActive
                  ? 'drawful-card-magenta'
                  : 'drawful-card hover:-translate-y-0.5'
              }`}
            >
              {barColor && (
                <div className={`absolute top-0 left-0 right-0 h-1.5 ${barColor}`} />
              )}
              <div className={`flex items-start justify-between gap-2 ${barColor ? 'pt-1' : ''}`}>
                <div className="min-w-0">
                  {m.custom_label && (
                    <div className="flex items-center gap-1 text-[11px] font-mono font-bold text-[#e6007e] truncate mb-0.5">
                      {m.is_favorite && <Star className="w-3 h-3 fill-[#c99a32] text-[#18181b] shrink-0" />}
                      <span className="truncate">{m.custom_label}</span>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!m.custom_label && m.is_favorite && (
                      <Star className="w-3 h-3 fill-[#c99a32] text-[#18181b] shrink-0" />
                    )}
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
                  {m.tags?.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {m.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="px-1.5 py-0.5 rounded bg-[#f0ece1] border border-[#18181b]/30 text-[9px] font-mono font-bold text-[#3f3f46]"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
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
              No Demos Yet
            </p>
            <p className="text-[11px] font-mono leading-relaxed">
              Upload a CS2 <code className="text-[#e6007e] font-bold">.dem</code> or sync Steam / Leetify in Settings.
            </p>
          </div>
        )}

        {/* Synced Steam & Leetify Games (Real Download Actions — NEVER jumps to Upload tab) */}
        {syncedTotal > 0 && (
          <div className="pt-2 space-y-2">
            <div className="drawful-rule mb-2" />
            <div className="flex items-center justify-between px-0.5">
              <h3 className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#18181b]">
                Ready to Download ({syncedTotal})
              </h3>
              <button
                type="button"
                onClick={onOpenDownloaded}
                className="text-[9.5px] font-mono font-bold text-[#e6007e] underline cursor-pointer"
              >
                View All
              </button>
            </div>

            {unanalyzedSteam.map((sm) => {
              const dlKey = `steam-${sm.id}`
              const isBusy = downloadingKey === dlKey
              const copyUrl = sm.demo_url || sm.steam_launch_url || sm.share_code
              const isCopied = copiedKey === dlKey
              return (
                <div key={dlKey} className="drawful-card-gold p-2.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[10px] font-bold text-[#18181b] truncate" title={sm.share_code}>
                        {sm.share_code.slice(0, 17)}…
                      </div>
                      <div className="text-[9.5px] font-mono text-[#52525b]">
                        Match #{sm.match_id_decoded || '—'} · Steam
                      </div>
                    </div>
                    <span className="drawful-stamp drawful-stamp-magenta text-[8.5px] shrink-0">
                      Steam
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onDownloadSteamMatch && onDownloadSteamMatch(sm)}
                      className="flex-1 drawful-btn-paper px-2 py-1.5 text-[10px] font-mono font-bold uppercase inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Download className="w-3 h-3 text-[#e6007e]" />
                      )}
                      {isBusy ? 'Saving...' : sm.demo_url ? 'Download' : 'CS2'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(dlKey, copyUrl)}
                      title="Copy download link"
                      className="drawful-btn-paper px-2 py-1.5 text-[10px] font-mono font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {isCopied ? <Check className="w-3 h-3 text-[#22864b]" /> : <Copy className="w-3 h-3" />}
                      {isCopied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              )
            })}

            {leetifyMatches.slice(0, 8).map((rm, idx) => {
              const dlKey = `leetify-${rm.id || idx}`
              const isBusy = downloadingKey === dlKey
              const hasDirectReplay = Boolean(rm.replay_url)
              const copyUrl = rm.replay_url || rm.match_url || ''
              const isCopied = copiedKey === dlKey
              return (
                <div key={dlKey} className="drawful-card-green p-2.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-display text-xs text-[#18181b] truncate flex items-center gap-1">
                        <Globe className="w-3 h-3 text-[#22864b] shrink-0" />
                        {formatMapName(rm.map_name || rm.map || 'Match')}
                      </div>
                      <div className="text-[9.5px] font-mono text-[#52525b] flex flex-wrap items-center gap-1.5 mt-0.5">
                        {rm.score_display && (
                          <strong className="text-[#18181b]">{rm.score_display}</strong>
                        )}
                        {rm.kda_display && <span>{rm.kda_display}</span>}
                        {!rm.score_display && (
                          <span>{rm.data_source || 'Leetify'}</span>
                        )}
                      </div>
                    </div>
                    {rm.outcome && (
                      <span className={`text-[8.5px] shrink-0 ${RESULT_STYLES[rm.outcome] || RESULT_STYLES.TIE}`}>
                        {rm.outcome}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onDownloadLeetifyMatch && onDownloadLeetifyMatch(rm, dlKey)}
                      className="flex-1 drawful-btn-paper px-2 py-1.5 text-[10px] font-mono font-bold uppercase inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : hasDirectReplay ? (
                        <Download className="w-3 h-3 text-[#22864b]" />
                      ) : (
                        <ExternalLink className="w-3 h-3 text-[#22864b]" />
                      )}
                      {isBusy ? 'Saving...' : hasDirectReplay ? 'Download' : 'Leetify'}
                    </button>
                    {copyUrl && (
                      <button
                        type="button"
                        onClick={() => handleCopy(dlKey, copyUrl)}
                        title="Copy download link"
                        className="drawful-btn-paper px-2 py-1.5 text-[10px] font-mono font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        {isCopied ? <Check className="w-3 h-3 text-[#22864b]" /> : <Copy className="w-3 h-3" />}
                        {isCopied ? 'Copied' : 'Copy'}
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </aside>
  )
}
