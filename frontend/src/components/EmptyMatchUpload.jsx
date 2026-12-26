import { useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  FileCode2,
  FolderOpen,
  FolderSync,
  Loader2,
  UploadCloud,
} from 'lucide-react'
import { api } from '../api'

export default function EmptyMatchUpload({
  profile,
  rankTiers,
  onUploaded,
  onOpenWatcher,
}) {
  const [file, setFile] = useState(null)
  const [dragActive, setDragActive] = useState(false)
  const [rankTier, setRankTier] = useState(profile.rank_tier || '10k-15k (Blue)')
  const [submitting, setSubmitting] = useState(false)
  const [parseProgress, setParseProgress] = useState(null)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const fileInputRef = useRef(null)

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

  return (
    <div className="max-w-2xl mx-auto py-8 lg:py-12 space-y-6">
      <div className="text-center space-y-2.5">
        <div className="inline-flex items-center gap-2 rounded border border-cyan-500/40 bg-cyan-950/50 px-3 py-1 text-[10px] font-mono uppercase tracking-[0.12em] text-cyan-300">
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_#22d3ee]" />
          Profile Ready · {profile.display_name}
        </div>
        <h2 className="font-display text-3xl font-bold uppercase tracking-[0.06em] text-slate-100">
          Upload Your First CS2 Demo
        </h2>
        <p className="text-sm text-slate-400 max-w-lg mx-auto leading-relaxed">
          Drop a <code className="text-cyan-300">.dem</code> replay below to generate your 8 tactical KPIs, rank percentiles, radar polygon, and coaching breakdown.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="hud-panel p-6 space-y-5">
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/50 bg-rose-950/40 p-3 text-xs text-rose-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-emerald-500/50 bg-emerald-950/40 p-3 text-xs text-emerald-200">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}

        <div
          onDragEnter={(e) => { e.preventDefault(); setDragActive(true) }}
          onDragOver={(e) => { e.preventDefault(); setDragActive(true) }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`hud-radar-frame rounded-xl border-2 border-dashed p-10 text-center transition cursor-pointer ${
            dragActive
              ? 'border-cyan-300 bg-cyan-500/15 shadow-[0_0_24px_rgba(34,211,238,0.2)]'
              : file
              ? 'border-emerald-400/70 bg-emerald-500/10'
              : 'border-cyan-500/35 hover:border-cyan-400/70 hover:bg-cyan-500/5'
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
              <FileCode2 className="w-10 h-10 mx-auto text-emerald-400" />
              <p className="font-display text-base font-bold text-emerald-200 break-all">{file.name}</p>
              <p className="text-xs text-slate-400 font-mono">
                {(file.size / (1024 * 1024)).toFixed(2)} MB · Click to swap .dem
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="w-12 h-12 rounded-xl bg-cyan-500/15 border border-cyan-400/45 flex items-center justify-center mx-auto shadow-[0_0_16px_rgba(34,211,238,0.18)]">
                <UploadCloud className="w-6 h-6 text-cyan-300" />
              </div>
              <p className="font-display text-base font-bold uppercase tracking-wide text-slate-100">
                Drag and drop a CS2 <code className="text-cyan-300">.dem</code> file here
              </p>
              <p className="text-xs text-slate-400">
                or <span className="text-cyan-300 underline font-medium">browse your computer</span>
              </p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="block">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Match Rank Tier
            </span>
            <select
              value={rankTier}
              onChange={(e) => setRankTier(e.target.value)}
              className="mt-1.5 w-full rounded-lg bg-[#070d16] border border-cyan-500/30 px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
            >
              {rankTiers.map((tier) => (
                <option key={tier} value={tier}>
                  {tier}
                </option>
              ))}
            </select>
          </label>

          <div className="rounded-lg bg-[#070d16] border border-cyan-500/25 px-3.5 py-2 flex flex-col justify-center">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
              [ Matching Player ]
            </span>
            <span className="text-xs font-display font-bold text-cyan-200 mt-0.5 truncate">
              {profile.display_name}
              {profile.steam_id && (
                <span className="text-slate-400 font-mono font-normal ml-1.5">({profile.steam_id})</span>
              )}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={onOpenWatcher}
            className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-300 hover:text-cyan-300 transition cursor-pointer"
          >
            <FolderSync className="w-3.5 h-3.5" />
            Watch CS2 replays folder
          </button>

          <button
            type="submit"
            disabled={submitting || !file}
            className="hud-btn-orange inline-flex items-center gap-2 px-5 py-2.5 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed font-display text-xs font-bold uppercase tracking-[0.1em] cursor-pointer"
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

      <div className="rounded-lg bg-[#0a121f]/90 border border-cyan-500/20 p-4 flex items-start gap-3 text-xs text-slate-400">
        <FolderOpen className="w-4 h-4 shrink-0 text-cyan-400 mt-0.5" />
        <div className="space-y-1 min-w-0">
          <p className="font-display font-bold uppercase tracking-wider text-slate-200 text-[11px]">
            Where to find your CS2 demo files
          </p>
          <p className="font-mono text-[10.5px] text-cyan-300/90 overflow-x-auto whitespace-nowrap pb-0.5">
            C:\Program Files (x86)\Steam\steamapps\common\Counter-Strike Global Offensive\game\csgo\replays
          </p>
          <p className="text-[11px] text-slate-500">
            In CS2, open <strong className="text-slate-300">Watch → Your Matches</strong> and click Download. Every uploaded match anonymously folds the other 9 lobby players into your rank benchmarks.
          </p>
        </div>
      </div>
    </div>
  )
}
