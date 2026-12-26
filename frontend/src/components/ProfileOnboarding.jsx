import { useEffect, useState } from 'react'
import { AlertCircle, Crosshair, Loader2, ShieldCheck, Trash2, User, X } from 'lucide-react'

export default function ProfileOnboarding({
  rankTiers,
  mode = 'onboarding', // onboarding | create | edit
  initialProfile = null,
  onSubmit,
  onCancel,
  onDelete,
  parserReady = true,
  browserMode = false,
}) {
  const [displayName, setDisplayName] = useState(initialProfile?.display_name || '')
  const [steamId, setSteamId] = useState(initialProfile?.steam_id || '')
  const [rankTier, setRankTier] = useState(initialProfile?.rank_tier || rankTiers[2] || '10k-15k (Blue)')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setDisplayName(initialProfile?.display_name || '')
    setSteamId(initialProfile?.steam_id || '')
    setRankTier(initialProfile?.rank_tier || rankTiers[2] || '10k-15k (Blue)')
    setError('')
  }, [initialProfile, rankTiers])

  const handleSubmit = async (e) => {
    e.preventDefault()
    const cleaned = displayName.trim()
    if (!cleaned) {
      setError('Enter your in-game CS2 display name to continue.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      await onSubmit({
        display_name: cleaned,
        steam_id: steamId.trim(),
        rank_tier: rankTier,
      })
    } catch (err) {
      setError(err.message || 'Could not save profile.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async () => {
    if (!onDelete || !initialProfile) return
    setSubmitting(true)
    setError('')
    try {
      await onDelete(initialProfile.id)
    } catch (err) {
      setError(err.message || 'Could not delete profile.')
      setSubmitting(false)
    }
  }

  const title =
    mode === 'edit'
      ? 'Edit Player Profile'
      : mode === 'create'
      ? 'Create New Profile'
      : 'Create Your CS2 Profile'

  const subtitle =
    mode === 'edit'
      ? 'Update how we locate you in uploaded .dem files and your default benchmark rank.'
      : 'No mock games—set up your player profile once, then upload your own CS2 .dem replays for rank-calibrated coaching.'

  const card = (
    <div
      className={`w-full max-w-md rounded-2xl bg-[#111827] border border-slate-700/80 shadow-2xl overflow-hidden ${
        mode === 'onboarding' ? '' : ''
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="px-6 pt-6 pb-4 border-b border-slate-800/80 flex items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center shrink-0">
              {mode === 'onboarding' ? (
                <Crosshair className="w-4.5 h-4.5 text-cyan-400" />
              ) : (
                <User className="w-4.5 h-4.5 text-cyan-400" />
              )}
            </div>
            <div>
              <h2 className="text-lg font-extrabold tracking-tight text-slate-100">{title}</h2>
              {mode === 'onboarding' && (
                <p className="text-[11px] text-slate-400 flex items-center gap-1">
                  <ShieldCheck className={`w-3 h-3 ${parserReady ? 'text-emerald-400' : 'text-amber-400'}`} />
                  <span>
                    {parserReady
                      ? browserMode
                        ? 'CS2 Replay Coach · Browser WASM ready'
                        : 'CS2 Replay Coach · demoparser2 ready'
                      : 'CS2 Replay Coach'}
                  </span>
                </p>
              )}
            </div>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed pt-1">{subtitle}</p>
        </div>

        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <label className="block">
          <span className="text-xs font-semibold text-slate-200">
            In-Game CS2 Name <span className="text-cyan-400">*</span>
          </span>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="e.g. s1mple"
            autoFocus
            className="mt-1.5 w-full rounded-xl bg-[#0d1320] border border-slate-700 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          <span className="block text-[11px] text-slate-500 mt-1">
            Used to identify your stats inside uploaded <code className="text-slate-400">.dem</code> replays.
          </span>
        </label>

        <label className="block">
          <span className="text-xs font-semibold text-slate-200">
            SteamID64 <span className="text-slate-500 font-normal">(optional)</span>
          </span>
          <input
            type="text"
            value={steamId}
            onChange={(e) => setSteamId(e.target.value)}
            placeholder="76561198000000000"
            className="mt-1.5 w-full rounded-xl bg-[#0d1320] border border-slate-700 px-3.5 py-2.5 text-sm font-mono text-slate-100 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
          />
          <span className="block text-[11px] text-slate-500 mt-1">
            Recommended—keeps matching accurate even if you change your Steam nickname.
          </span>
        </label>

        <label className="block">
          <span className="text-xs font-semibold text-slate-200">
            Current CS2 Premier Rank Tier
          </span>
          <select
            value={rankTier}
            onChange={(e) => setRankTier(e.target.value)}
            className="mt-1.5 w-full rounded-xl bg-[#0d1320] border border-slate-700 px-3.5 py-2.5 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
          >
            {rankTiers.map((tier) => (
              <option key={tier} value={tier}>
                {tier}
              </option>
            ))}
          </select>
          <span className="block text-[11px] text-slate-500 mt-1">
            Used as the baseline rank for percentiles and coaching tips (adjustable per match).
          </span>
        </label>

        <div className="pt-2 flex items-center justify-between gap-3">
          {mode === 'edit' && onDelete ? (
            <button
              type="button"
              onClick={handleDelete}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-300 hover:bg-rose-500/15 border border-transparent hover:border-rose-500/30 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Profile
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                disabled={submitting}
                className="px-4 py-2.5 rounded-xl text-xs font-medium text-slate-300 hover:bg-slate-800 transition cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-xs font-bold text-slate-950 transition cursor-pointer"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {mode === 'edit' ? 'Save Changes' : mode === 'create' ? 'Create Profile' : 'Create Profile & Continue'}
            </button>
          </div>
        </div>
      </form>
    </div>
  )

  if (mode === 'onboarding') {
    return (
      <div className="min-h-screen bg-[#0a0e17] text-slate-100 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md space-y-4">
          {card}
          <p className="text-center text-[11px] text-slate-500">
            {browserMode ? (
              <>Replays are parsed 100% locally in your browser with <code className="text-slate-400">cs2parser</code> WASM and saved in <code className="text-slate-400">localStorage</code>.</>
            ) : (
              <>All replays are parsed locally on your machine with <code className="text-slate-400">demoparser2</code> and stored in SQLite.</>
            )}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={onCancel}
    >
      {card}
    </div>
  )
}
