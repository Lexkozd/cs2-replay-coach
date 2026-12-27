import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileCode2,
  FolderSync,
  Link2,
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
  onPasteDownloadLink,
}) {
  const [tab, setTab] = useState(initialTab) // upload | link | watcher
  const [file, setFile] = useState(null)
  const [dragActive, setDragActive] = useState(false)
  const [rankTier, setRankTier] = useState(defaultRankTier || profile?.rank_tier || '10k-15k (Blue)')
  const [focusPlayer, setFocusPlayer] = useState(profile?.steam_id || profile?.display_name || '')
  const [pastedLink, setPastedLink] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [parseProgress, setParseProgress] = useState(null)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const fileInputRef = useRef(null)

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
    setPastedLink('')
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
        `Parsed ${result.match.map_name} (${result.match.score_team}-${result.match.score_enemy}) and added ${result.crowd_peers_added} lobby peers to ${rankTier}.`,
      )
      setFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      await onUploaded(result)
      setTimeout(() => onClose(), 650)
    } catch (err) {
      setError(err.message || 'Failed to parse .dem replay file.')
    } finally {
      setSubmitting(false)
      setParseProgress(null)
    }
  }

  const handlePasteFromClipboard = async () => {
    setError('')
    try {
      if (navigator?.clipboard?.readText) {
        const txt = await navigator.clipboard.readText()
        if (txt?.trim()) {
          setPastedLink(txt.trim())
          return
        }
      }
      setError('Clipboard is empty or blocked — press Ctrl+V inside the link box.')
    } catch {
      setError('Browser blocked clipboard read — press Ctrl+V inside the link box.')
    }
  }

  const handleLinkSubmit = async (e) => {
    e.preventDefault()
    if (!pastedLink.trim() || !onPasteDownloadLink) return
    setSubmitting(true)
    setError('')
    setSuccessMsg('')
    try {
      const msg = await onPasteDownloadLink(pastedLink.trim(), rankTier)
      setSuccessMsg(msg || 'Download link processed!')
      setPastedLink('')
      setTimeout(() => onClose(), 700)
    } catch (err) {
      setError(err.message || 'Could not process download link.')
    } finally {
      setSubmitting(false)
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
      if (res.errors?.length) setError(res.errors.join(' | '))
      setWatcherMsg(`Scan complete: ${res.added} imported, ${res.skipped} already synced.`)
      if (res.added > 0) await onUploaded(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setWatcherBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181b]/55 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="drawful-card w-full max-w-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b-2 border-[#18181b]/15">
          <div>
            <h2 className="font-display text-lg text-[#18181b]">
              Upload CS2 Demo
            </h2>
            <p className="text-xs font-mono text-[#52525b] mt-0.5">
              Import a <code className="text-[#e6007e] font-bold">.dem</code> replay for{' '}
              <strong className="text-[#18181b]">{profile.display_name}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#52525b] hover:text-[#18181b] hover:bg-[#f0ece1] transition cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex border-b-2 border-[#18181b] px-5 bg-[#f0ece1] gap-1.5 pt-2">
          <button
            type="button"
            onClick={() => { setTab('upload'); setError('') }}
            className={`px-3 py-2 font-mono text-xs font-bold uppercase rounded-t-md border-2 border-b-0 transition cursor-pointer ${
              tab === 'upload'
                ? 'bg-[#fffdf8] border-[#18181b] text-[#e6007e] -mb-[2px] pb-[10px]'
                : 'border-transparent text-[#52525b] hover:text-[#18181b]'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <UploadCloud className="w-3.5 h-3.5" />
              Drop .dem
            </span>
          </button>
          <button
            type="button"
            onClick={() => { setTab('link'); setError('') }}
            className={`px-3 py-2 font-mono text-xs font-bold uppercase rounded-t-md border-2 border-b-0 transition cursor-pointer ${
              tab === 'link'
                ? 'bg-[#fffdf8] border-[#18181b] text-[#e6007e] -mb-[2px] pb-[10px]'
                : 'border-transparent text-[#52525b] hover:text-[#18181b]'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5" />
              Paste Link
            </span>
          </button>
          <button
            type="button"
            onClick={() => { setTab('watcher'); setError('') }}
            className={`px-3 py-2 font-mono text-xs font-bold uppercase rounded-t-md border-2 border-b-0 transition cursor-pointer ${
              tab === 'watcher'
                ? 'bg-[#fffdf8] border-[#18181b] text-[#e6007e] -mb-[2px] pb-[10px]'
                : 'border-transparent text-[#52525b] hover:text-[#18181b]'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <FolderSync className="w-3.5 h-3.5" />
              Folder Watcher
            </span>
          </button>
        </div>

        <div className="p-5">
          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border-2 border-[#b43c2c] bg-[#fff0ed] p-3 text-xs font-mono text-[#8f2418]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#b43c2c]" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border-2 border-[#22864b] bg-[#f4fbf6] p-3 text-xs font-mono text-[#1f7a44]">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#22864b]" />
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
                    ? 'border-[#e6007e] bg-[#fff0f7]'
                    : file
                    ? 'border-[#22864b] bg-[#f4fbf6]'
                    : 'border-[#18181b]/45 bg-[#f9f7f2] hover:border-[#e6007e]'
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
                    <FileCode2 className="w-8 h-8 mx-auto text-[#22864b]" />
                    <p className="font-display text-sm text-[#18181b] break-all">{file.name}</p>
                    <p className="text-xs text-[#52525b] font-mono">
                      {(file.size / (1024 * 1024)).toFixed(2)} MB · Click to change file
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <UploadCloud className="w-8 h-8 mx-auto text-[#e6007e]" />
                    <p className="font-display text-base text-[#18181b]">
                      Drop your CS2 <code className="text-[#e6007e]">.dem</code> here or{' '}
                      <span className="underline">browse</span>
                    </p>
                    <p className="text-xs text-[#52525b] font-mono">
                      {isBrowserMode() ? 'cs2parser (WASM) · 100% local' : 'demoparser2 · 100% local'}
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#18181b]">
                    Lobby Rank Tier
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

                <label className="block">
                  <span className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#18181b]">
                    Focus Player Override
                  </span>
                  <input
                    type="text"
                    value={focusPlayer}
                    onChange={(e) => setFocusPlayer(e.target.value)}
                    placeholder="In-game name or SteamID64"
                    className="drawful-input mt-1.5 w-full px-3 py-2 text-xs font-mono"
                  />
                </label>
              </div>

              <div className="rounded-md bg-[#f4fbf6] border border-[#22864b] px-3.5 py-2 text-[11px] font-mono text-[#1f7a44]">
                <strong>Crowd-Sourced Boost:</strong> Every replay anonymously adds the 9 other lobby players to your selected rank tier.
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="drawful-btn-paper px-4 py-2 font-mono text-xs font-bold uppercase cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !file}
                  className="drawful-btn-ink inline-flex items-center gap-2 px-4 py-2 disabled:opacity-45 font-mono text-xs font-bold uppercase cursor-pointer"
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
          ) : tab === 'link' ? (
            <form onSubmit={handleLinkSubmit} className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#18181b]">
                    Demo Download Link or Share Code
                  </span>
                  <button
                    type="button"
                    onClick={handlePasteFromClipboard}
                    className="drawful-btn-paper px-2.5 py-1 text-[10px] font-mono font-bold uppercase inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ClipboardPaste className="w-3 h-3 text-[#e6007e]" />
                    Paste
                  </button>
                </div>
                <input
                  type="text"
                  value={pastedLink}
                  onChange={(e) => setPastedLink(e.target.value)}
                  placeholder="https://replay.../match.dem.bz2  or  steam://...  or  CSGO-xxxxx-..."
                  autoFocus
                  className="drawful-input w-full px-3 py-2.5 text-xs font-mono"
                />
                <p className="text-[11px] font-mono text-[#52525b] leading-relaxed">
                  Paste any CS2 <code className="font-bold text-[#18181b]">.dem</code> / <code className="font-bold text-[#18181b]">.dem.bz2</code> replay URL, <code className="font-bold text-[#e6007e]">steam://</code> download link, or <code className="font-bold text-[#e6007e]">CSGO-...</code> share code.
                </p>
              </div>

              <label className="block">
                <span className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#18181b]">
                  Lobby Rank Tier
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

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="drawful-btn-paper px-4 py-2 font-mono text-xs font-bold uppercase cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !pastedLink.trim()}
                  className="drawful-btn-magenta inline-flex items-center gap-2 px-4 py-2 disabled:opacity-45 font-mono text-xs font-bold uppercase cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  {submitting ? 'Importing...' : 'Download / Add Link'}
                </button>
              </div>
            </form>
          ) : isBrowserMode() ? (
            <div className="space-y-3 rounded-lg bg-[#f9f7f2] border-2 border-[#18181b] p-4 text-xs font-mono text-[#3f3f46] leading-relaxed">
              <p className="font-display text-base text-[#e6007e]">
                Browser Mode Active
              </p>
              <p>
                Web browsers cannot automatically watch folders on your computer. Use{' '}
                <button
                  type="button"
                  onClick={() => setTab('upload')}
                  className="text-[#18181b] font-bold underline cursor-pointer"
                >
                  Drag &amp; Drop .dem
                </button>{' '}
                to analyze replays directly here.
              </p>
              <p className="text-[#52525b]">
                For automatic CS2 folder scanning and SQLite storage, run{' '}
                <code className="font-bold text-[#18181b]">Start-CS2ReplayCoach.bat</code> locally.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs font-mono text-[#52525b]">
                Point to your CS2 replays folder to batch-import new <code className="text-[#e6007e] font-bold">.dem</code> files into{' '}
                <strong className="text-[#18181b]">{profile.display_name}</strong>&apos;s profile.
              </p>

              <label className="block">
                <span className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#18181b]">
                  Replay Folder Path
                </span>
                <input
                  type="text"
                  value={watchDir}
                  onChange={(e) => setWatchDir(e.target.value)}
                  placeholder="C:\Program Files (x86)\Steam\steamapps\common\Counter-Strike Global Offensive\game\csgo\replays"
                  className="drawful-input mt-1.5 w-full px-3 py-2 text-xs font-mono"
                />
              </label>

              <div className="flex items-center justify-between gap-4">
                <label className="flex items-center gap-2 text-xs font-mono text-[#18181b] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={watcherEnabled}
                    onChange={(e) => setWatcherEnabled(e.target.checked)}
                    className="accent-[#e6007e]"
                  />
                  Enable folder tracking
                </label>

                <select
                  value={rankTier}
                  onChange={(e) => setRankTier(e.target.value)}
                  className="drawful-input px-2.5 py-1.5 text-xs font-mono"
                >
                  {rankTiers.map((tier) => (
                    <option key={tier} value={tier}>
                      {tier}
                    </option>
                  ))}
                </select>
              </div>

              {watcherMsg && (
                <div className="text-xs font-mono text-[#1f7a44] bg-[#f4fbf6] border-2 border-[#22864b] rounded-lg px-3 py-2">
                  {watcherMsg}
                </div>
              )}

              {watcherStatus?.last_scan_at && (
                <p className="text-[11px] text-[#52525b] font-mono">
                  Last scan: {new Date(watcherStatus.last_scan_at).toLocaleTimeString()} · Added: {watcherStatus.last_scan_added}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleSaveWatcher}
                  disabled={watcherBusy}
                  className="drawful-btn-paper px-3.5 py-2 font-mono text-xs font-bold uppercase cursor-pointer"
                >
                  Save Folder
                </button>
                <button
                  type="button"
                  onClick={handleScanNow}
                  disabled={watcherBusy}
                  className="drawful-btn-ink inline-flex items-center gap-1.5 px-4 py-2 disabled:opacity-50 font-mono text-xs font-bold uppercase cursor-pointer"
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
