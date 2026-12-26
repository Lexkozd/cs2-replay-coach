import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  FileCode2,
  FolderSync,
  Loader2,
  UploadCloud,
  X,
} from 'lucide-react'
import { api, isBrowserMode } from '../api'

export default function DemoUploadModal({
  open,
  initialTab = 'upload',
  profile,
  rankTiers,
  defaultRankTier,
  onClose,
  onUploaded,
}) {
  const [tab, setTab] = useState(initialTab) // upload | watcher
  const [file, setFile] = useState(null)
  const [dragActive, setDragActive] = useState(false)
  const [rankTier, setRankTier] = useState(defaultRankTier || profile?.rank_tier || '10k-15k (Blue)')
  const [focusPlayer, setFocusPlayer] = useState(profile?.steam_id || profile?.display_name || '')
  const [submitting, setSubmitting] = useState(false)
  const [parseProgress, setParseProgress] = useState(null)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const fileInputRef = useRef(null)

  // Watcher state
  const [watchDir, setWatchDir] = useState('')
  const [watcherEnabled, setWatcherEnabled] = useState(false)
  const [watcherStatus, setWatcherStatus] = useState(null)
  const [watcherMsg, setWatcherMsg] = useState('')
  const [watcherBusy, setWatcherBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setTab(initialTab || 'upload')
    setError('')
    setSuccessMsg('')
    setWatcherMsg('')
    setFile(null)
    setRankTier(defaultRankTier || profile?.rank_tier || '10k-15k (Blue)')
    setFocusPlayer(profile?.steam_id || profile?.display_name || '')
    api.getWatcherStatus()
      .then((s) => {
        setWatcherStatus(s)
        setWatchDir(s.watch_dir || '')
        setWatcherEnabled(Boolean(s.enabled))
      })
      .catch(() => {})
  }, [open, initialTab, defaultRankTier, profile])

  if (!open || !profile) return null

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

  const handleUploadSubmit = async (e) => {
    e.preventDefault()
    if (!file) {
      setError('Select a CS2 .dem replay file first.')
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
        focusPlayer,
        (pct) => setParseProgress(pct),
      )
      setSuccessMsg(
        `Parsed ${result.match.map_name} (${result.match.score_team}-${result.match.score_enemy}) and added ${result.crowd_peers_added} lobby peers to ${rankTier} benchmarks.`,
      )
      setFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      await onUploaded(result)
      setTimeout(() => {
        onClose()
      }, 650)
    } catch (err) {
      setError(err.message || 'Failed to parse .dem replay file.')
    } finally {
      setSubmitting(false)
      setParseProgress(null)
    }
  }

  const handleSaveWatcher = async () => {
    setWatcherBusy(true)
    setWatcherMsg('')
    setError('')
    try {
      const s = await api.configureWatcher({
        watch_dir: watchDir,
        default_rank_tier: rankTier,
        profile_id: profile.id,
        enabled: watcherEnabled,
      })
      setWatcherStatus(s)
      setWatcherMsg('Watcher settings saved.')
    } catch (err) {
      setError(err.message)
    } finally {
      setWatcherBusy(false)
    }
  }

  const handleScanNow = async () => {
    setWatcherBusy(true)
    setWatcherMsg('')
    setError('')
    try {
      const res = await api.scanWatcher(profile.id)
      setWatcherStatus(res)
      if (res.errors?.length) {
        setError(res.errors.join(' | '))
      }
      setWatcherMsg(`Scan complete: ${res.added} imported, ${res.skipped} already synced.`)
      if (res.added > 0) {
        await onUploaded(null)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setWatcherBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#111827] border border-slate-700/80 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-100">Upload CS2 Demo</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Import a <code className="text-cyan-300">.dem</code> replay for <strong className="text-slate-200">{profile.display_name}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex border-b border-slate-800 px-5 bg-[#0d1320]/60">
          <button
            type="button"
            onClick={() => { setTab('upload'); setError('') }}
            className={`px-3 py-2.5 text-xs font-semibold border-b-2 transition cursor-pointer ${
              tab === 'upload'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <UploadCloud className="w-3.5 h-3.5" />
              Drag & Drop .dem
            </span>
          </button>
          <button
            type="button"
            onClick={() => { setTab('watcher'); setError('') }}
            className={`px-3 py-2.5 text-xs font-semibold border-b-2 transition cursor-pointer ${
              tab === 'watcher'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <FolderSync className="w-3.5 h-3.5" />
              Folder Auto-Watcher
            </span>
          </button>
        </div>

        <div className="p-5">
          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          {tab === 'upload' ? (
            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div
                onDragEnter={(e) => { e.preventDefault(); setDragActive(true) }}
                onDragOver={(e) => { e.preventDefault(); setDragActive(true) }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`rounded-xl border-2 border-dashed p-6 text-center transition cursor-pointer ${
                  dragActive
                    ? 'border-cyan-400 bg-cyan-500/10'
                    : file
                    ? 'border-emerald-500/60 bg-emerald-500/5'
                    : 'border-slate-700 bg-[#0d1320] hover:border-cyan-500/50 hover:bg-slate-800/40'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".dem"
                  onChange={(e) => handleFilePick(e.target.files?.[0])}
                  className="sr-only"
                  data-testid="demo-file-input"
                />
                {file ? (
                  <div className="space-y-1">
                    <FileCode2 className="w-8 h-8 mx-auto text-emerald-400" />
                    <p className="text-sm font-semibold text-emerald-200 break-all">{file.name}</p>
                    <p className="text-xs text-slate-400 font-mono">
                      {(file.size / (1024 * 1024)).toFixed(2)} MB · Click to change file
                    </p>
                  </div>
                ) : isBrowserMode() ? (
            <div className="space-y-3 rounded-xl bg-[#0d1320] border border-slate-800 p-4 text-xs text-slate-300 leading-relaxed">
              <p className="font-semibold text-cyan-300">Browser Mode Active</p>
              <p>
                Web browsers cannot automatically watch folders on your computer for security reasons. Use the{' '}
                <button
                  type="button"
                  onClick={() => setTab('upload')}
                  className="text-cyan-400 underline cursor-pointer"
                >
                  Drag &amp; Drop .dem
                </button>{' '}
                tab to analyze replays directly in your browser.
              </p>
              <p className="text-slate-400">
                For automatic CS2 replay folder scanning and SQLite storage, run{' '}
                <code className="text-slate-200">Start-CS2ReplayCoach.bat</code> locally.
              </p>
            </div>
          ) : (
                  <div className="space-y-1.5">
                    <UploadCloud className="w-8 h-8 mx-auto text-cyan-400" />
                    <p className="text-sm font-medium text-slate-200">
                      Drop your CS2 <code className="text-cyan-300">.dem</code> here or <span className="text-cyan-400 underline">browse</span>
                    </p>
                    <p className="text-xs text-slate-500">
                      Parsed locally using{' '}
                      <code className="text-slate-400">
                        {isBrowserMode() ? 'cs2parser (WASM)' : 'demoparser2'}
                      </code>
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-slate-300">Lobby Rank Tier</span>
                  <select
                    value={rankTier}
                    onChange={(e) => setRankTier(e.target.value)}
                    className="mt-1.5 w-full rounded-lg bg-[#0d1320] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
                  >
                    {rankTiers.map((tier) => (
                      <option key={tier} value={tier}>
                        {tier}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-300">
                    Focus Player Override
                  </span>
                  <input
                    type="text"
                    value={focusPlayer}
                    onChange={(e) => setFocusPlayer(e.target.value)}
                    placeholder="In-game name or SteamID64"
                    className="mt-1.5 w-full rounded-lg bg-[#0d1320] border border-slate-700 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                </label>
              </div>

              <div className="rounded-xl bg-[#0d1320] border border-slate-800 px-3.5 py-2.5 text-[11px] text-slate-400">
                <strong className="text-cyan-300">Crowd-sourced boost:</strong> Every uploaded replay anonymously folds the other 9 lobby players into your selected rank tier benchmarks.
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !file}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-bold text-slate-950 transition cursor-pointer"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {submitting
                    ? parseProgress !== null && parseProgress > 0
                      ? `Parsing... ${parseProgress}%`
                      : 'Parsing .dem...'
                    : 'Parse & Analyze'}
                </button>
              </div>
            </form>
          ) : isBrowserMode() ? (
            <div className="space-y-3 rounded-xl bg-[#0d1320] border border-slate-800 p-4 text-xs text-slate-300 leading-relaxed">
              <p className="font-semibold text-cyan-300">Browser Mode Active</p>
              <p>
                Web browsers cannot automatically watch folders on your computer for security reasons. Use the{' '}
                <button
                  type="button"
                  onClick={() => setTab('upload')}
                  className="text-cyan-400 underline cursor-pointer"
                >
                  Drag &amp; Drop .dem
                </button>{' '}
                tab to analyze replays directly in your browser.
              </p>
              <p className="text-slate-400">
                For automatic CS2 replay folder scanning and SQLite storage, run{' '}
                <code className="text-slate-200">Start-CS2ReplayCoach.bat</code> locally.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-slate-400">
                Point to your CS2 replays directory to batch-ingest new <code className="text-cyan-300">.dem</code> files into <strong className="text-slate-200">{profile.display_name}</strong>&apos;s profile.
              </p>

              <label className="block">
                <span className="text-xs font-medium text-slate-300">Replay Folder Path</span>
                <input
                  type="text"
                  value={watchDir}
                  onChange={(e) => setWatchDir(e.target.value)}
                  placeholder="C:\Program Files (x86)\Steam\steamapps\common\Counter-Strike Global Offensive\game\csgo\replays"
                  className="mt-1.5 w-full rounded-lg bg-[#0d1320] border border-slate-700 px-3 py-2 text-xs font-mono text-slate-100 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
                />
              </label>

              <div className="flex items-center justify-between gap-4">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={watcherEnabled}
                    onChange={(e) => setWatcherEnabled(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-900 text-cyan-500 focus:ring-cyan-500"
                  />
                  Enable folder tracking
                </label>

                <select
                  value={rankTier}
                  onChange={(e) => setRankTier(e.target.value)}
                  className="rounded-lg bg-[#0d1320] border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                >
                  {rankTiers.map((tier) => (
                    <option key={tier} value={tier}>
                      {tier}
                    </option>
                  ))}
                </select>
              </div>

              {watcherMsg && (
                <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2">
                  {watcherMsg}
                </div>
              )}

              {watcherStatus?.last_scan_at && (
                <p className="text-[11px] text-slate-500 font-mono">
                  Last scan: {new Date(watcherStatus.last_scan_at).toLocaleTimeString()} · Added: {watcherStatus.last_scan_added}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleSaveWatcher}
                  disabled={watcherBusy}
                  className="px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition cursor-pointer"
                >
                  Save Folder
                </button>
                <button
                  type="button"
                  onClick={handleScanNow}
                  disabled={watcherBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-xs font-bold text-slate-950 transition cursor-pointer"
                >
                  {watcherBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Scan Now
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
