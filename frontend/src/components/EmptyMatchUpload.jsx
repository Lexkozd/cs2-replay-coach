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
    <div className="max-w-2xl mx-auto py-8 lg:py-14 space-y-6">
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full bg-cyan-500/10 border border-cyan-500/30 px-3 py-1 text-[11px] font-semibold text-cyan-300">
          Profile ready · {profile.display_name}
        </div>
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-100">
          Upload Your First CS2 Demo
        </h2>
        <p className="text-sm text-slate-400 max-w-lg mx-auto leading-relaxed">
          Drop a <code className="text-cyan-300">.dem</code> replay file below to calculate your 8 core KPIs, rank percentiles, radar chart, and personalized coaching tips.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-[#111827] border border-slate-800/90 p-6 space-y-5 shadow-xl"
      >
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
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
          className={`rounded-2xl border-2 border-dashed p-10 text-center transition cursor-pointer ${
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
            data-testid="empty-demo-file-input"
          />
          {file ? (
            <div className="space-y-1.5">
              <FileCode2 className="w-10 h-10 mx-auto text-emerald-400" />
              <p className="text-sm font-bold text-emerald-200 break-all">{file.name}</p>
              <p className="text-xs text-slate-400 font-mono">
                {(file.size / (1024 * 1024)).toFixed(2)} MB · Click to choose a different .dem
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center mx-auto">
                <UploadCloud className="w-6 h-6 text-cyan-400" />
              </div>
              <p className="text-sm font-semibold text-slate-100">
                Drag and drop a CS2 <code className="text-cyan-300">.dem</code> file here
              </p>
              <p className="text-xs text-slate-500">
                or <span className="text-cyan-400 underline">browse your computer</span>
              </p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="block">
            <span className="text-xs font-medium text-slate-300">Match Rank Tier</span>
            <select
              value={rankTier}
              onChange={(e) => setRankTier(e.target.value)}
              className="mt-1.5 w-full rounded-xl bg-[#0d1320] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
            >
              {rankTiers.map((tier) => (
                <option key={tier} value={tier}>
                  {tier}
                </option>
              ))}
            </select>
          </label>

          <div className="rounded-xl bg-[#0d1320] border border-slate-800 px-3.5 py-2 flex flex-col justify-center">
            <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
              Matching Player
            </span>
            <span className="text-xs font-semibold text-slate-200 mt-0.5 truncate">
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
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-cyan-300 transition cursor-pointer"
          >
            <FolderSync className="w-3.5 h-3.5" />
            Or watch your CS2 replays folder
          </button>

          <button
            type="submit"
            disabled={submitting || !file}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-bold text-slate-950 transition cursor-pointer"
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

      <div className="rounded-xl bg-[#0d1320] border border-slate-800/80 p-4 flex items-start gap-3 text-xs text-slate-400">
        <FolderOpen className="w-4 h-4 shrink-0 text-cyan-400 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold text-slate-200">Where to find your CS2 demo files</p>
          <p className="font-mono text-[10.5px] text-slate-400 overflow-x-auto whitespace-nowrap pb-0.5">
            C:\Program Files (x86)\Steam\steamapps\common\Counter-Strike Global Offensive\game\csgo\replays
          </p>
          <p className="text-[11px] text-slate-500">
            In CS2, open <strong className="text-slate-300">Watch → Your Matches</strong> and click Download. Each uploaded match also anonymously folds the other 9 lobby players into your rank benchmarks.
          </p>
        </div>
      </div>
    </div>
  )
}
