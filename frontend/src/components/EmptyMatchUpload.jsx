import { useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCode2,
  FolderOpen,
  FolderSync,
  Globe,
  Loader2,
  PlugZap,
  Settings,
  UploadCloud,
} from 'lucide-react'
import { api, formatMapName, getCustomBackendUrl, isBrowserMode, probeLocalCompanion } from '../api'

const OWL_URL = `${import.meta.env.BASE_URL}assets/drawful/mascot-owl-cs2.png`

export default function EmptyMatchUpload({
  profile,
  rankTiers,
  steamMatches = [],
  leetifyMatches = [],
  downloadingKey = '',
  onUploaded,
  onOpenWatcher,
  onOpenSettings,
  onCompanionConnected,
  onDownloadSteamMatch,
  onDownloadLeetifyMatch,
}) {
  const [file, setFile] = useState(null)
  const [dragActive, setDragActive] = useState(false)
  const [rankTier, setRankTier] = useState(profile.rank_tier || '10k-15k (Blue)')
  const [submitting, setSubmitting] = useState(false)
  const [parseProgress, setParseProgress] = useState(null)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [probing, setProbing] = useState(false)
  const [probeMsg, setProbeMsg] = useState('')
  const fileInputRef = useRef(null)

  const hasSteamCreds = Boolean(
    profile?.steam_auth_code && profile?.last_share_code && profile?.steam_api_key,
  )
  const needsCompanion = isBrowserMode() && !getCustomBackendUrl() && hasSteamCreds
  const hasSyncedGames = steamMatches.length > 0 || leetifyMatches.length > 0

  const handleFilePick = (selected) => {
    if (!selected) return
    if (!selected.name.toLowerCase().endsWith('.dem')) {
      setError('Only CS2 .dem replay files are supported.')
      setFile(null)
      return
    }
    setFile(selected)
    setError('')
    setSuccessMsg('')
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)
    if (e.dataTransfer?.files?.length > 0) {
      handleFilePick(e.dataTransfer.files[0])
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!file) {
      setError('Choose a CS2 .dem replay file first.')
      return
    }
    setSubmitting(true)
    setParseProgress(0)
    setError('')
    setSuccessMsg('')
    try {
      const result = await api.uploadDemo(
        file,
        profile.id,
        rankTier,
        profile.steam_id || profile.display_name,
        (pct) => setParseProgress(pct),
      )
      setSuccessMsg(
        `Parsed ${result.match.map_name} (${result.match.score_team}-${result.match.score_enemy}) and added ${result.crowd_peers_added} lobby peers to ${rankTier}.`,
      )
      setFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      await onUploaded(result)
    } catch (err) {
      setError(err.message || 'Failed to parse CS2 .dem file.')
    } finally {
      setSubmitting(false)
      setParseProgress(null)
    }
  }

  const handleProbeCompanion = async () => {
    setProbing(true)
    setProbeMsg('')
    setError('')
    const res = await probeLocalCompanion('http://127.0.0.1:8000')
    setProbing(false)
    if (res.ok) {
      setProbeMsg(`Connected to local companion (${res.url})! Syncing your Steam games...`)
      if (onCompanionConnected) await onCompanionConnected()
    } else {
      setError(res.error)
    }
  }

  return (
    <div className="max-w-3xl mx-auto py-4 lg:py-8 space-y-6">
      <div className="text-center space-y-2">
        <img
          src={OWL_URL}
          alt="CS2 Replay Coach owl mascot"
          className="w-36 h-36 mx-auto object-contain ink-blend select-none"
        />
        <div>
          <span className="drawful-stamp drawful-stamp-green text-[10px]">
            Profile Ready · {profile.display_name}
          </span>
        </div>
        <h2 className="font-display text-3xl text-[#18181b] tracking-wide">
          Drop Your First CS2 <span className="text-[#e6007e]">.dem</span>
        </h2>
        <p className="text-sm font-mono text-[#52525b] max-w-xl mx-auto leading-relaxed">
          Upload a replay below to sketch your 8 KPIs, rank percentiles, radar polygon, and deterministic coaching tips.
        </p>
      </div>

      {needsCompanion && (
        <div className="drawful-card-magenta p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 text-xs font-mono text-[#18181b]">
            <p className="font-display text-sm text-[#e6007e]">
              Want Auto-Fetched Steam Match History?
            </p>
            <p className="text-[#52525b] leading-relaxed">
              GitHub Pages can&apos;t call Valve&apos;s API directly (browser CORS). Run <code className="font-bold text-[#18181b]">Start-CS2ReplayCoach.bat</code> locally and click Check Companion to pull all your games.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleProbeCompanion}
              disabled={probing}
              className="drawful-btn-magenta px-3.5 py-2 font-mono text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
            >
              {probing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PlugZap className="w-3.5 h-3.5" />}
              Check Local Companion
            </button>
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="drawful-btn-paper px-3 py-2 font-mono text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                Settings
              </button>
            )}
          </div>
        </div>
      )}

      {probeMsg && (
        <div className="drawful-card-green px-4 py-3 flex items-center gap-2 text-xs font-mono text-[#1f7a44]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{probeMsg}</span>
        </div>
      )}

      {hasSyncedGames && (
        <section className="drawful-card-gold p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base text-[#18181b]">
              Your Synced Games ({steamMatches.length + leetifyMatches.length})
            </h3>
            <span className="drawful-stamp drawful-stamp-green text-[9.5px]">
              Ready to Download
            </span>
          </div>
          <p className="text-xs font-mono text-[#52525b]">
            Click Download below to fetch your match, then drop the saved <code className="font-bold text-[#e6007e]">.dem</code> into the box underneath to unlock 2D replay, scores, &amp; custom labels.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {steamMatches.map((sm) => {
              const dlKey = `steam-${sm.id}`
              const isBusy = downloadingKey === dlKey
              return (
                <div
                  key={`empty-sm-${sm.id}`}
                  className="rounded-lg bg-[#fffdf8] border-2 border-[#18181b] p-3 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold uppercase text-[#e6007e]">
                        Steam Share Code
                      </span>
                      <span className="font-mono text-[9.5px] text-[#52525b]">
                        ID {sm.match_id_decoded || '—'}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] font-bold text-[#18181b] mt-1 break-all">
                      {sm.share_code}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onDownloadSteamMatch && onDownloadSteamMatch(sm)}
                    className="w-full drawful-btn-paper px-2.5 py-1.5 text-[10px] font-mono font-bold uppercase inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3 text-[#e6007e]" />}
                    {isBusy ? 'Downloading...' : sm.demo_url ? 'Download Demo' : 'Download in CS2'}
                  </button>
                </div>
              )
            })}

            {leetifyMatches.slice(0, 6).map((rm, idx) => {
              const dlKey = `leetify-${rm.id || idx}`
              const isBusy = downloadingKey === dlKey
              return (
                <div
                  key={`empty-lf-${rm.id || idx}`}
                  className="rounded-lg bg-[#f4fbf6] border-2 border-[#18181b] p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-display text-sm text-[#18181b] flex items-center gap-1.5 truncate">
                      <Globe className="w-3.5 h-3.5 text-[#22864b] shrink-0" />
                      {formatMapName(rm.map_name || rm.map || 'CS2 Match')}
                    </div>
                    <div className="text-[10.5px] font-mono text-[#52525b] truncate">
                      {rm.outcome || 'Recent'} {rm.score_display ? `· ${rm.score_display}` : ''}{' '}
                      {rm.kda_display ? `· ${rm.kda_display}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onDownloadLeetifyMatch && onDownloadLeetifyMatch(rm, dlKey)}
                    className="drawful-btn-paper px-2.5 py-1 text-[10px] font-mono font-bold uppercase inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {isBusy ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : rm.replay_url ? (
                      <Download className="w-3 h-3 text-[#22864b]" />
                    ) : (
                      <ExternalLink className="w-3 h-3 text-[#22864b]" />
                    )}
                    {rm.replay_url ? 'Download' : 'Leetify'}
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      )}

      <form onSubmit={handleSubmit} className="drawful-card p-6 space-y-5">
        {error && (
          <div className="flex items-start gap-2 rounded-lg border-2 border-[#b43c2c] bg-[#fff0ed] p-3 text-xs font-mono text-[#8f2418]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#b43c2c]" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-start gap-2 rounded-lg border-2 border-[#22864b] bg-[#f4fbf6] p-3 text-xs font-mono text-[#1f7a44]">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#22864b]" />
            <span>{successMsg}</span>
          </div>
        )}

        <div
          onDragEnter={(e) => { e.preventDefault(); setDragActive(true) }}
          onDragOver={(e) => { e.preventDefault(); setDragActive(true) }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`rounded-xl border-2 border-dashed p-9 text-center transition cursor-pointer ${
            dragActive
              ? 'border-[#e6007e] bg-[#fff0f7]'
              : file
              ? 'border-[#22864b] bg-[#f4fbf6]'
              : 'border-[#18181b]/45 bg-[#f9f7f2] hover:border-[#e6007e] hover:bg-[#fff7fb]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".dem"
            onChange={(e) => handleFilePick(e.target.files?.[0])}
            className="sr-only"
            data-testid="empty-demo-file-input"
          />
          {file ? (
            <div className="space-y-1.5">
              <FileCode2 className="w-10 h-10 mx-auto text-[#22864b]" />
              <p className="font-display text-base text-[#18181b] break-all">{file.name}</p>
              <p className="text-xs text-[#52525b] font-mono">
                {(file.size / (1024 * 1024)).toFixed(2)} MB · Click to swap .dem
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="w-12 h-12 rounded-lg bg-[#fffdf8] border-2 border-[#18181b] shadow-[3px_3px_0_#e6007e] flex items-center justify-center mx-auto">
                <UploadCloud className="w-6 h-6 text-[#e6007e]" />
              </div>
              <p className="font-display text-lg text-[#18181b]">
                Drag &amp; drop a CS2 <code className="text-[#e6007e]">.dem</code> file here
              </p>
              <p className="text-xs font-mono text-[#52525b]">
                or <span className="text-[#18181b] underline font-bold">browse your computer</span>
              </p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="block">
            <span className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#18181b]">
              Match Rank Tier
            </span>
            <select
              value={rankTier}
              onChange={(e) => setRankTier(e.target.value)}
              className="drawful-input mt-1.5 w-full px-3 py-2 text-xs font-mono cursor-pointer"
            >
              {rankTiers.map((tier) => (
                <option key={tier} value={tier}>
                  {tier}
                </option>
              ))}
            </select>
          </label>

          <div className="rounded-md bg-[#f6f4ee] border-2 border-[#18181b] px-3.5 py-2 flex flex-col justify-center">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#52525b]">
              Matching Player
            </span>
            <span className="text-sm font-display text-[#18181b] mt-0.5 truncate">
              {profile.display_name}
              {profile.steam_id && (
                <span className="text-[#52525b] font-mono text-[11px] ml-1.5">({profile.steam_id})</span>
              )}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={onOpenWatcher}
            className="inline-flex items-center gap-1.5 text-xs font-mono text-[#52525b] hover:text-[#e6007e] underline transition cursor-pointer"
          >
            <FolderSync className="w-3.5 h-3.5" />
            Watch CS2 replays folder
          </button>

          <button
            type="submit"
            disabled={submitting || !file}
            className="drawful-btn-ink inline-flex items-center gap-2 px-5 py-2.5 disabled:opacity-45 disabled:cursor-not-allowed font-mono text-xs font-bold uppercase tracking-wider cursor-pointer"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {submitting
              ? parseProgress !== null && parseProgress > 0
                ? `Parsing .dem... ${parseProgress}%`
                : 'Parsing .dem Replay...'
              : 'Parse & Analyze Demo'}
          </button>
        </div>
      </form>

      <div className="rounded-lg bg-[#fffdf8] border-2 border-[#18181b] p-4 flex items-start gap-3 text-xs text-[#52525b]">
        <FolderOpen className="w-4 h-4 shrink-0 text-[#c99a32] mt-0.5" />
        <div className="space-y-1 min-w-0">
          <p className="font-display text-sm text-[#18181b]">
            Where to find your CS2 demo files
          </p>
          <p className="font-mono text-[10.5px] text-[#e6007e] overflow-x-auto whitespace-nowrap pb-0.5">
            C:\Program Files (x86)\Steam\steamapps\common\Counter-Strike Global Offensive\game\csgo\replays
          </p>
          <p className="text-[11px] font-mono">
            In CS2, open <strong className="text-[#18181b]">Watch → Your Matches</strong> and click Download. Every upload also anonymously adds the 9 other lobby players to your rank benchmarks.
          </p>
        </div>
      </div>
    </div>
  )
}
