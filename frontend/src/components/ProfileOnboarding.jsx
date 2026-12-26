import { useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Crosshair,
  ExternalLink,
  Globe,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
  User,
  X,
} from 'lucide-react'

const SHARE_CODE_EXTRACT_RE = /CSGO-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}/i

function extractShareCode(raw) {
  const text = String(raw || '').trim()
  const match = text.match(SHARE_CODE_EXTRACT_RE)
  return match ? match[0] : text
}

const WIZARD_STEPS = [
  { id: 1, label: 'CS2 Identity', icon: User },
  { id: 2, label: 'Steam Sync', icon: KeyRound },
  { id: 3, label: 'External Stats', icon: Globe },
]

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
  const isWizard = mode === 'onboarding' || mode === 'create'
  const [step, setStep] = useState(1)

  // Step 1: Identity
  const [displayName, setDisplayName] = useState(initialProfile?.display_name || '')
  const [steamId, setSteamId] = useState(initialProfile?.steam_id || '')
  const [rankTier, setRankTier] = useState(initialProfile?.rank_tier || rankTiers[2] || '10k-15k (Blue)')

  // Step 2: Steam Sync
  const [steamAuthCode, setSteamAuthCode] = useState(initialProfile?.steam_auth_code || '')
  const [lastShareCode, setLastShareCode] = useState(initialProfile?.last_share_code || '')
  const [steamApiKey, setSteamApiKey] = useState(initialProfile?.steam_api_key || '')

  // Step 3: External Stats
  const [leetifyApiKey, setLeetifyApiKey] = useState(initialProfile?.leetify_api_key || '')

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setStep(1)
    setDisplayName(initialProfile?.display_name || '')
    setSteamId(initialProfile?.steam_id || '')
    setRankTier(initialProfile?.rank_tier || rankTiers[2] || '10k-15k (Blue)')
    setSteamAuthCode(initialProfile?.steam_auth_code || '')
    setLastShareCode(initialProfile?.last_share_code || '')
    setSteamApiKey(initialProfile?.steam_api_key || '')
    setLeetifyApiKey(initialProfile?.leetify_api_key || '')
    setError('')
  }, [initialProfile, rankTiers])

  const buildPayload = () => {
    const cleaned = displayName.trim()
    if (!cleaned) {
      setError('Enter your in-game CS2 display name to continue.')
      return null
    }
    if (mode === 'edit') {
      return {
        display_name: cleaned,
        steam_id: steamId.trim(),
        rank_tier: rankTier,
      }
    }
    return {
      display_name: cleaned,
      steam_id: steamId.trim(),
      rank_tier: rankTier,
      steam_auth_code: steamAuthCode.trim(),
      last_share_code: extractShareCode(lastShareCode),
      steam_api_key: steamApiKey.trim(),
      leetify_api_key: leetifyApiKey.trim(),
    }
  }

  const submitNow = async () => {
    const payload = buildPayload()
    if (!payload) return
    setSubmitting(true)
    setError('')
    try {
      await onSubmit(payload)
    } catch (err) {
      setError(err.message || 'Could not save profile.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleNext = () => {
    if (step === 1 && !displayName.trim()) {
      setError('Enter your in-game CS2 display name to continue.')
      return
    }
    setError('')
    setStep((s) => Math.min(3, s + 1))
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

  const csstatsPreviewUrl = steamId.trim()
    ? `https://csstats.gg/player/${encodeURIComponent(steamId.trim())}`
    : 'https://csstats.gg/'

  const title =
    mode === 'edit'
      ? 'Edit Player Profile'
      : mode === 'create'
      ? 'New Player Profile'
      : 'Create Your CS2 Profile'

  const subtitle =
    mode === 'edit'
      ? 'Quickly update your identity. Manage Steam Match Auth, Share Codes, and API keys anytime in Settings.'
      : 'Follow the quick 3-step setup to connect CS2, Steam Match Sync, and Leetify — Steps 2 and 3 are optional.'

  const card = (
    <div
      className={`hud-panel w-full ${isWizard ? 'max-w-xl' : 'max-w-md'} shadow-[0_0_40px_rgba(34,211,238,0.14)]`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="px-6 pt-5 pb-4 border-b border-cyan-500/20 flex items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-cyan-500/15 border border-cyan-400/50 flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(34,211,238,0.22)]">
              {mode === 'onboarding' ? (
                <Crosshair className="w-5 h-5 text-cyan-300" />
              ) : (
                <User className="w-5 h-5 text-cyan-300" />
              )}
            </div>
            <div>
              <h2 className="font-display text-xl font-bold uppercase tracking-[0.06em] text-slate-100">
                {title}
              </h2>
              {mode === 'onboarding' && (
                <p className="text-[10px] font-mono uppercase tracking-wider text-cyan-300/90 flex items-center gap-1">
                  <ShieldCheck className={`w-3 h-3 ${parserReady ? 'text-cyan-400' : 'text-orange-400'}`} />
                  <span>
                    {parserReady
                      ? browserMode
                        ? '// Browser WASM Ready'
                        : '// demoparser2 Ready'
                      : '// Tactical Performance Coach'}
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
            className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-200 hover:bg-cyan-500/10 transition cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Stepper Bar (Wizard modes only) */}
      {isWizard && (
        <div className="px-6 py-3 border-b border-cyan-500/15 bg-[#08101c]/70 flex items-center gap-2">
          {WIZARD_STEPS.map(({ id, label, icon: Icon }, idx) => {
            const active = step === id
            const done = step > id
            return (
              <div key={id} className="flex items-center flex-1 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    if (id > 1 && !displayName.trim()) {
                      setError('Enter your in-game CS2 display name first.')
                      return
                    }
                    setError('')
                    setStep(id)
                  }}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-[10px] font-display font-bold uppercase tracking-wider transition w-full justify-center cursor-pointer ${
                    active
                      ? 'bg-cyan-500/20 border-cyan-400/70 text-cyan-200 shadow-[0_0_10px_rgba(34,211,238,0.18)]'
                      : done
                      ? 'bg-emerald-500/12 border-emerald-400/45 text-emerald-300'
                      : 'bg-[#070d16] border-slate-800 text-slate-500 hover:text-slate-300'
                  }`}
                >
                  {done ? <Check className="w-3 h-3 shrink-0" /> : <Icon className="w-3 h-3 shrink-0" />}
                  <span className="truncate">{id}. {label}</span>
                </button>
                {idx < WIZARD_STEPS.length - 1 && (
                  <span className="w-3 h-px bg-cyan-500/25 shrink-0 mx-1 hidden sm:block" />
                )}
              </div>
            )
          })}
        </div>
      )}

      <div className="p-6 space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/50 bg-rose-950/40 p-3 text-xs text-rose-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {/* STEP 1 (or Edit Mode): CS2 Identity */}
        {(!isWizard || step === 1) && (
          <div className="space-y-4">
            <label className="block">
              <span className="text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-200">
                In-Game CS2 Name <span className="text-orange-400">*</span>
              </span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. donk"
                autoFocus
                className="mt-1.5 w-full rounded-lg bg-[#070d16] border border-cyan-500/30 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none focus:shadow-[0_0_12px_rgba(34,211,238,0.18)]"
              />
              <span className="block text-[11px] text-slate-500 mt-1">
                Used to identify your stats inside uploaded <code className="text-cyan-400">.dem</code> replays.
              </span>
            </label>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-200">
                  SteamID64 <span className="text-slate-500 font-normal">(recommended)</span>
                </span>
                <div className="flex items-center gap-1.5 text-[10px] font-mono">
                  <a
                    href="https://store.steampowered.com/account/"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-cyan-500/35 bg-[#070d16] text-cyan-300 hover:border-cyan-400"
                  >
                    Steam Account <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                  <a
                    href="https://steamid.io/"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-700 bg-[#070d16] text-slate-300 hover:border-cyan-400"
                  >
                    steamid.io <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                </div>
              </div>
              <input
                type="text"
                value={steamId}
                onChange={(e) => setSteamId(e.target.value)}
                placeholder="76561198000000000"
                className="w-full rounded-lg bg-[#070d16] border border-cyan-500/30 px-3.5 py-2.5 text-sm font-mono text-slate-100 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none focus:shadow-[0_0_12px_rgba(34,211,238,0.18)]"
              />
              <span className="block text-[11px] text-slate-500">
                17-digit number under your Steam username on <strong className="text-slate-400">Account Details</strong>. Required for Steam Sync, Leetify &amp; csstats.gg links.
              </span>
            </div>

            <label className="block">
              <span className="text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-200">
                Current CS2 Premier Rank Tier
              </span>
              <select
                value={rankTier}
                onChange={(e) => setRankTier(e.target.value)}
                className="mt-1.5 w-full rounded-lg bg-[#070d16] border border-cyan-500/30 px-3.5 py-2.5 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
              >
                {rankTiers.map((tier) => (
                  <option key={tier} value={tier}>
                    {tier}
                  </option>
                ))}
              </select>
              <span className="block text-[11px] text-slate-500 mt-1">
                Baseline rank for percentiles and coaching tips (adjustable per match).
              </span>
            </label>
          </div>
        )}

        {/* STEP 2: Guided Steam CS2 Match Sync */}
        {isWizard && step === 2 && (
          <div className="space-y-3">
            <p className="text-[11px] font-mono uppercase tracking-wider text-cyan-300">
              [ Optional — Skip now &amp; finish anytime in Settings ]
            </p>

            {/* Step 2.1: Match Auth Code */}
            <div className="rounded-lg border border-cyan-500/25 bg-[#070d16]/85 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-display font-bold uppercase tracking-wide text-slate-100">
                  1. CS2 Match Authentication Code
                </span>
                <a
                  href="https://help.steampowered.com/en/wizard/HelpWithGameIssue/?appid=730&issueid=128"
                  target="_blank"
                  rel="noreferrer"
                  className="hud-btn-cyan inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-mono font-bold uppercase"
                >
                  Open Steam Page <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <p className="text-[11px] text-slate-400">
                Sign into Steam → click <strong className="text-slate-200">Access to Your Match History</strong> → copy your code (`XXXX-XXXXX-XXXX`).
              </p>
              <input
                type="password"
                value={steamAuthCode}
                onChange={(e) => setSteamAuthCode(e.target.value)}
                placeholder="XXXX-XXXXX-XXXX"
                className="w-full rounded-lg bg-[#0b1320] border border-cyan-500/30 px-3 py-2 text-xs font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            {/* Step 2.2: Latest Match Share Code */}
            <div className="rounded-lg border border-cyan-500/25 bg-[#070d16]/85 p-3.5 space-y-2">
              <span className="text-xs font-display font-bold uppercase tracking-wide text-slate-100 block">
                2. Latest CS2 Match Share Code
              </span>
              <p className="text-[11px] text-slate-400">
                In CS2: <strong className="text-slate-200">Watch → Your Matches → Copy Share Link</strong>. You can paste the full link — we extract the <code className="text-cyan-300">CSGO-...</code> code automatically.
              </p>
              <input
                type="text"
                value={lastShareCode}
                onChange={(e) => setLastShareCode(extractShareCode(e.target.value))}
                placeholder="CSGO-xxxxx-xxxxx-xxxxx-xxxxx-xxxxx"
                className="w-full rounded-lg bg-[#0b1320] border border-cyan-500/30 px-3 py-2 text-xs font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            {/* Step 2.3: Steam Web API Key */}
            <div className="rounded-lg border border-cyan-500/25 bg-[#070d16]/85 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-display font-bold uppercase tracking-wide text-slate-100">
                  3. Steam Web API Key
                </span>
                <a
                  href="https://steamcommunity.com/dev/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="hud-btn-cyan inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-mono font-bold uppercase"
                >
                  Get API Key <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <p className="text-[11px] text-slate-400">
                Enter any domain name (e.g. <code className="text-slate-200">localhost</code>), accept the terms, and copy the 32-character key.
              </p>
              <input
                type="password"
                value={steamApiKey}
                onChange={(e) => setSteamApiKey(e.target.value)}
                placeholder="32-char Steam Web API key"
                className="w-full rounded-lg bg-[#0b1320] border border-cyan-500/30 px-3 py-2 text-xs font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* STEP 3: Guided External Stats (Leetify & csstats.gg) */}
        {isWizard && step === 3 && (
          <div className="space-y-3">
            <p className="text-[11px] font-mono uppercase tracking-wider text-cyan-300">
              [ Optional — Pull Leetify ratings &amp; link csstats.gg ]
            </p>

            {/* Leetify */}
            <div className="rounded-lg border border-cyan-500/25 bg-[#070d16]/85 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-display font-bold uppercase tracking-wide text-slate-100">
                  1. Leetify Free Public API Key
                </span>
                <a
                  href="https://leetify.com/app/developer"
                  target="_blank"
                  rel="noreferrer"
                  className="hud-btn-cyan inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-mono font-bold uppercase"
                >
                  Open Leetify Developer <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <p className="text-[11px] text-slate-400">
                Sign in with Steam on Leetify → click <strong className="text-slate-200">Create API Key</strong> → paste below to fetch Premier/FACEIT ranks &amp; Aim/Pos/Util ratings.
              </p>
              <input
                type="password"
                value={leetifyApiKey}
                onChange={(e) => setLeetifyApiKey(e.target.value)}
                placeholder="Paste free Leetify API key"
                className="w-full rounded-lg bg-[#0b1320] border border-cyan-500/30 px-3 py-2 text-xs font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            {/* csstats.gg */}
            <div className="rounded-lg border border-orange-500/30 bg-[#140d0b]/80 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-display font-bold uppercase tracking-wide text-orange-100">
                  2. csstats.gg Profile Link
                </span>
                <a
                  href={csstatsPreviewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="hud-btn-orange inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-mono font-bold uppercase"
                >
                  Preview csstats.gg <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <p className="text-[11px] text-slate-400">
                No key needed — <code className="text-orange-300">csstats.gg</code> does not offer a public API, so we link directly to your profile and let you save your snapshot in the <strong className="text-slate-200">External Stats</strong> tab.
              </p>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-cyan-500/15">
          {mode === 'edit' && onDelete ? (
            <button
              type="button"
              onClick={handleDelete}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono uppercase text-rose-300 hover:bg-rose-500/15 border border-transparent hover:border-rose-500/35 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          ) : isWizard && step > 1 ? (
            <button
              type="button"
              onClick={() => { setError(''); setStep((s) => Math.max(1, s - 1)) }}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-display font-bold uppercase tracking-wider text-slate-300 hover:bg-slate-800/80 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
          ) : isWizard && step === 1 ? (
            <button
              type="button"
              onClick={submitNow}
              disabled={submitting || !displayName.trim()}
              className="text-[11px] font-mono text-slate-400 hover:text-cyan-300 underline disabled:opacity-40 cursor-pointer"
            >
              Skip setup &amp; finish now
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            {onCancel && step === 1 && (
              <button
                type="button"
                onClick={onCancel}
                disabled={submitting}
                className="px-4 py-2 rounded-lg text-xs font-display font-bold uppercase tracking-wider text-slate-300 hover:bg-slate-800/80 transition cursor-pointer"
              >
                Cancel
              </button>
            )}

            {isWizard && step === 2 && (
              <button
                type="button"
                onClick={handleNext}
                className="px-3 py-2 rounded-lg text-[11px] font-mono text-slate-400 hover:text-cyan-300 cursor-pointer"
              >
                Skip
              </button>
            )}

            {isWizard && step < 3 ? (
              <button
                type="button"
                onClick={handleNext}
                className="hud-btn-orange inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg font-display text-xs font-bold uppercase tracking-[0.1em] cursor-pointer"
              >
                {step === 1 ? 'Next: Steam Sync' : 'Next: External Stats'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={submitNow}
                disabled={submitting}
                className="hud-btn-orange inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg disabled:opacity-50 font-display text-xs font-bold uppercase tracking-[0.1em] cursor-pointer"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {mode === 'edit' ? 'Save Changes' : mode === 'create' ? 'Create Profile' : 'Complete Setup & Enter HUD'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )

  if (mode === 'onboarding') {
    return (
      <div className="hud-bg min-h-screen text-slate-100 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-xl space-y-4">
          {card}
          <p className="text-center text-[11px] font-mono text-slate-500">
            {browserMode ? (
              <>100% local in-browser parsing via <span className="text-cyan-400">cs2parser WASM</span> · stored in <span className="text-slate-300">localStorage</span></>
            ) : (
              <>100% local parsing via <span className="text-cyan-400">demoparser2</span> · stored in <span className="text-slate-300">SQLite</span></>
            )}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onCancel}
    >
      {card}
    </div>
  )
}
