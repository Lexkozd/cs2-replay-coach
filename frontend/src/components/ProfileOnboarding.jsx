import { useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ExternalLink,
  Globe,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
  User,
  X,
} from 'lucide-react'
import { extractShareCode } from '../api'

const OWL_URL = `${import.meta.env.BASE_URL}assets/drawful/mascot-owl-cs2.png`
const CROSSHAIR_URL = `${import.meta.env.BASE_URL}assets/drawful/doodle-crosshair.png`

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

  const [displayName, setDisplayName] = useState(initialProfile?.display_name || '')
  const [steamId, setSteamId] = useState(initialProfile?.steam_id || '')
  const [rankTier, setRankTier] = useState(initialProfile?.rank_tier || rankTiers[2] || '10k-15k (Blue)')

  const [steamAuthCode, setSteamAuthCode] = useState(initialProfile?.steam_auth_code || '')
  const [lastShareCode, setLastShareCode] = useState(initialProfile?.last_share_code || '')
  const [steamApiKey, setSteamApiKey] = useState(initialProfile?.steam_api_key || '')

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
      : 'CS2 Replay Coach'

  const subtitle =
    mode === 'edit'
      ? 'Quickly update your identity. Manage Steam Match Auth, Share Codes, and API keys anytime in Settings.'
      : 'Quick 3-step setup to connect CS2, Steam Match Sync, and Leetify — Steps 2 & 3 are optional.'

  const card = (
    <div
      className={`drawful-card w-full ${isWizard ? 'max-w-xl' : 'max-w-md'} overflow-hidden`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="px-6 pt-5 pb-4 border-b-2 border-[#18181b]/15 flex items-start justify-between gap-4 bg-[#fffdf8]">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            {mode === 'onboarding' ? (
              <img src={CROSSHAIR_URL} alt="" className="w-10 h-10 object-contain ink-blend shrink-0" />
            ) : (
              <div className="w-9 h-9 rounded-md bg-[#f6f4ee] border-2 border-[#18181b] flex items-center justify-center shrink-0">
                <User className="w-4 h-4 text-[#18181b]" />
              </div>
            )}
            <div>
              <h2 className="font-display text-2xl text-[#18181b] leading-none">
                {title}
                {mode === 'onboarding' && (
                  <span className="text-[#e6007e] ml-1.5 font-hand text-3xl">2</span>
                )}
              </h2>
              {mode === 'onboarding' && (
                <p className="text-[10.5px] font-mono text-[#52525b] flex items-center gap-1 mt-1">
                  <ShieldCheck className={`w-3 h-3 ${parserReady ? 'text-[#22864b]' : 'text-[#c86455]'}`} />
                  <span>
                    {parserReady
                      ? browserMode
                        ? 'Browser WASM Ready'
                        : 'demoparser2 Ready'
                      : 'Tactical Sketchbook'}
                  </span>
                </p>
              )}
            </div>
          </div>
          <p className="text-xs font-mono text-[#52525b] leading-relaxed pt-1">{subtitle}</p>
        </div>

        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-md text-[#52525b] hover:text-[#18181b] hover:bg-[#f0ece1] transition cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Stepper Bar */}
      {isWizard && (
        <div className="px-6 py-3 border-b-2 border-[#18181b]/15 bg-[#f6f4ee] flex items-center gap-2">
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
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border-2 text-[10.5px] font-mono font-bold transition w-full justify-center cursor-pointer ${
                    active
                      ? 'bg-[#18181b] border-[#18181b] text-[#fffdf8] shadow-[2px_2px_0_#e6007e]'
                      : done
                      ? 'bg-[#f4fbf6] border-[#22864b] text-[#1f7a44]'
                      : 'bg-[#fffdf8] border-[#18181b]/25 text-[#52525b] hover:border-[#18181b]'
                  }`}
                >
                  {done ? <Check className="w-3 h-3 shrink-0" /> : <Icon className="w-3 h-3 shrink-0" />}
                  <span className="truncate">{id}. {label}</span>
                </button>
                {idx < WIZARD_STEPS.length - 1 && (
                  <span className="w-2.5 h-0.5 bg-[#18181b]/25 shrink-0 mx-1 hidden sm:block" />
                )}
              </div>
            )
          })}
        </div>
      )}

      <div className="p-6 space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-lg border-2 border-[#b43c2c] bg-[#fff0ed] p-3 text-xs font-mono text-[#8f2418]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#b43c2c]" />
            <span>{error}</span>
          </div>
        )}

        {/* STEP 1 */}
        {(!isWizard || step === 1) && (
          <div className="space-y-4">
            <label className="block">
              <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-[#18181b]">
                In-Game CS2 Name <span className="text-[#e6007e]">*</span>
              </span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. donk"
                autoFocus
                className="drawful-input mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono"
              />
              <span className="block text-[11px] font-mono text-[#71717a] mt-1">
                Used to match your stats inside uploaded <code className="text-[#e6007e] font-bold">.dem</code> replays.
              </span>
            </label>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-[#18181b]">
                  SteamID64 <span className="text-[#71717a] font-normal">(recommended)</span>
                </span>
                <div className="flex items-center gap-1.5 text-[10px] font-mono">
                  <a
                    href="https://store.steampowered.com/account/"
                    target="_blank"
                    rel="noreferrer"
                    className="drawful-btn-paper inline-flex items-center gap-1 px-2 py-0.5"
                  >
                    Steam Account <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                  <a
                    href="https://steamid.io/"
                    target="_blank"
                    rel="noreferrer"
                    className="drawful-btn-paper inline-flex items-center gap-1 px-2 py-0.5"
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
                className="drawful-input w-full px-3.5 py-2.5 text-sm font-mono"
              />
              <span className="block text-[11px] font-mono text-[#71717a]">
                17-digit number under your Steam username on Account Details. Needed for Steam Sync &amp; Leetify.
              </span>
            </div>

            <label className="block">
              <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-[#18181b]">
                Current CS2 Premier Rank Tier
              </span>
              <select
                value={rankTier}
                onChange={(e) => setRankTier(e.target.value)}
                className="drawful-input mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono cursor-pointer"
              >
                {rankTiers.map((tier) => (
                  <option key={tier} value={tier}>
                    {tier}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {/* STEP 2 */}
        {isWizard && step === 2 && (
          <div className="space-y-3">
            <p className="text-[11px] font-mono uppercase tracking-wider font-bold text-[#e6007e]">
              Optional — skip now &amp; finish anytime in Settings
            </p>

            <div className="rounded-lg border-2 border-[#18181b] bg-[#f9f7f2] p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-sm text-[#18181b]">
                  1. CS2 Match Authentication Code
                </span>
                <a
                  href="https://help.steampowered.com/en/wizard/HelpWithGameIssue/?appid=730&issueid=128"
                  target="_blank"
                  rel="noreferrer"
                  className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono font-bold"
                >
                  Open Steam Page <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <p className="text-[11px] font-mono text-[#52525b]">
                Sign in → click <strong className="text-[#18181b]">Access to Your Match History</strong> → copy your code (`XXXX-XXXXX-XXXX`).
              </p>
              <input
                type="password"
                value={steamAuthCode}
                onChange={(e) => setSteamAuthCode(e.target.value)}
                placeholder="XXXX-XXXXX-XXXX"
                className="drawful-input w-full px-3 py-2 text-xs font-mono"
              />
            </div>

            <div className="rounded-lg border-2 border-[#18181b] bg-[#fffbf0] p-3.5 space-y-2">
              <span className="font-display text-sm text-[#18181b] block">
                2. Oldest Visible Match Share Code
              </span>
              <p className="text-[11px] font-mono text-[#52525b]">
                In CS2: <strong className="text-[#18181b]">Watch → Your Matches</strong> → copy the Share Link of your <strong className="text-[#e6007e]">oldest visible match</strong> (Valve only walks forward from that code, and we save it immediately too!).
              </p>
              <input
                type="text"
                value={lastShareCode}
                onChange={(e) => setLastShareCode(extractShareCode(e.target.value))}
                placeholder="CSGO-xxxxx-xxxxx-xxxxx-xxxxx-xxxxx"
                className="drawful-input w-full px-3 py-2 text-xs font-mono"
              />
            </div>

            <div className="rounded-lg border-2 border-[#18181b] bg-[#f9f7f2] p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-sm text-[#18181b]">
                  3. Steam Web API Key
                </span>
                <a
                  href="https://steamcommunity.com/dev/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono font-bold"
                >
                  Get API Key <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <p className="text-[11px] font-mono text-[#52525b]">
                Enter any domain name (e.g. <code className="font-bold text-[#18181b]">localhost</code>), accept the terms, and copy the 32-char key.
              </p>
              <input
                type="password"
                value={steamApiKey}
                onChange={(e) => setSteamApiKey(e.target.value)}
                placeholder="32-char Steam Web API key"
                className="drawful-input w-full px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>
        )}

        {/* STEP 3 */}
        {isWizard && step === 3 && (
          <div className="space-y-3">
            <p className="text-[11px] font-mono uppercase tracking-wider font-bold text-[#e6007e]">
              Optional — auto-pull Leetify ratings &amp; link csstats.gg
            </p>

            <div className="rounded-lg border-2 border-[#18181b] bg-[#f4fbf6] p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-sm text-[#18181b]">
                  1. Leetify Free Public API Key
                </span>
                <a
                  href="https://leetify.com/app/developer"
                  target="_blank"
                  rel="noreferrer"
                  className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono font-bold"
                >
                  Open Leetify Developer <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <p className="text-[11px] font-mono text-[#52525b]">
                Sign in with Steam on Leetify → <strong className="text-[#18181b]">Create API Key</strong> → paste below to auto-list your recent matches &amp; ratings.
              </p>
              <input
                type="password"
                value={leetifyApiKey}
                onChange={(e) => setLeetifyApiKey(e.target.value)}
                placeholder="Paste free Leetify API key"
                className="drawful-input w-full px-3 py-2 text-xs font-mono"
              />
            </div>

            <div className="rounded-lg border-2 border-[#18181b] bg-[#fff6f4] p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-sm text-[#18181b]">
                  2. csstats.gg Profile Link
                </span>
                <a
                  href={csstatsPreviewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono font-bold"
                >
                  Preview csstats.gg <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <p className="text-[11px] font-mono text-[#52525b]">
                No API key needed — save your headline stats anytime in the <strong className="text-[#18181b]">External Stats</strong> tab.
              </p>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t-2 border-dashed border-[#18181b]/20">
          {mode === 'edit' && onDelete ? (
            <button
              type="button"
              onClick={handleDelete}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-mono font-bold text-[#b43c2c] hover:bg-[#fff0ed] border-2 border-transparent hover:border-[#b43c2c] transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          ) : isWizard && step > 1 ? (
            <button
              type="button"
              onClick={() => { setError(''); setStep((s) => Math.max(1, s - 1)) }}
              disabled={submitting}
              className="drawful-btn-paper inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono font-bold cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
          ) : isWizard && step === 1 ? (
            <button
              type="button"
              onClick={submitNow}
              disabled={submitting || !displayName.trim()}
              className="text-[11px] font-mono text-[#52525b] hover:text-[#e6007e] underline disabled:opacity-40 cursor-pointer"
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
                className="drawful-btn-paper px-4 py-2 text-xs font-mono font-bold cursor-pointer"
              >
                Cancel
              </button>
            )}

            {isWizard && step === 2 && (
              <button
                type="button"
                onClick={handleNext}
                className="px-3 py-2 text-[11px] font-mono text-[#52525b] hover:text-[#e6007e] underline cursor-pointer"
              >
                Skip
              </button>
            )}

            {isWizard && step < 3 ? (
              <button
                type="button"
                onClick={handleNext}
                className="drawful-btn-ink inline-flex items-center justify-center gap-1.5 px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                {step === 1 ? 'Next: Steam Sync' : 'Next: External Stats'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={submitNow}
                disabled={submitting}
                className="drawful-btn-magenta inline-flex items-center justify-center gap-2 px-5 py-2.5 disabled:opacity-50 font-mono text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {mode === 'edit' ? 'Save Changes' : mode === 'create' ? 'Create Profile' : 'Start Coaching!'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )

  if (mode === 'onboarding') {
    return (
      <div className="drawful-paper min-h-screen text-[#18181b] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-xl space-y-3">
          <div className="flex justify-center">
            <img
              src={OWL_URL}
              alt="CS2 Replay Coach mascot"
              className="w-32 h-32 object-contain ink-blend select-none"
            />
          </div>
          {card}
          <p className="text-center text-[11px] font-mono text-[#52525b]">
            {browserMode ? (
              <>100% local in-browser parsing via <strong className="text-[#e6007e]">cs2parser WASM</strong> · saved in <strong className="text-[#18181b]">localStorage</strong></>
            ) : (
              <>100% local parsing via <strong className="text-[#e6007e]">demoparser2</strong> · saved in <strong className="text-[#18181b]">SQLite</strong></>
            )}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181b]/55 backdrop-blur-xs p-4 overflow-y-auto"
      onClick={onCancel}
    >
      {card}
    </div>
  )
}
