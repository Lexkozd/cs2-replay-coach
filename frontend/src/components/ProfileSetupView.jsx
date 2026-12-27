import { useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ExternalLink,
  FolderSync,
  Globe,
  KeyRound,
  Loader2,
  PlugZap,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react'
import {
  api,
  extractShareCode,
  getCustomBackendUrl,
  isBrowserMode,
  probeLocalCompanion,
  setCustomBackendUrl,
} from '../api'

const OWL_URL = `${import.meta.env.BASE_URL}assets/drawful/mascot-owl-cs2.png`

export default function ProfileSetupView({
  profiles = [],
  activeProfile = null,
  rankTiers = [],
  parserReady = true,
  browserMode = false,
  onSelectProfile,
  onCreateProfile,
  onUpdateProfile,
  onDeleteProfile,
  onSteamMatchesChanged,
  onGoToDashboard,
  onOpenWatcher,
}) {
  const [creatingNew, setCreatingNew] = useState(profiles.length === 0)

  const [displayName, setDisplayName] = useState('')
  const [steamId, setSteamId] = useState('')
  const [rankTier, setRankTier] = useState(rankTiers[2] || '10k-15k (Blue)')
  const [steamAuthCode, setSteamAuthCode] = useState('')
  const [lastShareCode, setLastShareCode] = useState('')
  const [steamApiKey, setSteamApiKey] = useState('')
  const [steamSessionCookie, setSteamSessionCookie] = useState('')
  const [faceitApiKey, setFaceitApiKey] = useState('')
  const [companionUrl, setCompanionUrl] = useState(getCustomBackendUrl())

  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (profiles.length === 0) {
      setCreatingNew(true)
    }
  }, [profiles.length])

  useEffect(() => {
    setError('')
    setNotice('')
    setConfirmDelete(false)
    if (creatingNew || !activeProfile) {
      setDisplayName('')
      setSteamId('')
      setRankTier(rankTiers[2] || '10k-15k (Blue)')
      setSteamAuthCode('')
      setLastShareCode('')
      setSteamApiKey('')
      setSteamSessionCookie('')
      setFaceitApiKey('')
    } else {
      setDisplayName(activeProfile.display_name || '')
      setSteamId(activeProfile.steam_id || '')
      setRankTier(activeProfile.rank_tier || rankTiers[2] || '10k-15k (Blue)')
      setSteamAuthCode(activeProfile.steam_auth_code || '')
      setLastShareCode(activeProfile.last_share_code || '')
      setSteamApiKey(activeProfile.steam_api_key || '')
      setSteamSessionCookie(activeProfile.steam_session_cookie || '')
      setFaceitApiKey(activeProfile.faceit_api_key || '')
    }
  }, [activeProfile, creatingNew, rankTiers])

  const handleSave = async (goAfter = false) => {
    const cleanedName = displayName.trim()
    if (!cleanedName) {
      setError('Enter your in-game CS2 display name to continue.')
      return
    }
    setBusy(goAfter ? 'save-go' : 'save')
    setError('')
    setNotice('')
    try {
      setCustomBackendUrl(companionUrl)
      const cleanedShare = extractShareCode(lastShareCode)
      setLastShareCode(cleanedShare)
      const payload = {
        display_name: cleanedName,
        steam_id: steamId.trim(),
        rank_tier: rankTier,
        steam_auth_code: steamAuthCode.trim(),
        last_share_code: cleanedShare,
        steam_api_key: steamApiKey.trim(),
        steam_session_cookie: steamSessionCookie.trim(),
        faceit_api_key: faceitApiKey.trim(),
      }
      if (creatingNew || !activeProfile) {
        await onCreateProfile(payload)
        setCreatingNew(false)
        setNotice(`Profile "${cleanedName}" created!`)
      } else {
        await onUpdateProfile(payload)
        setNotice(`Saved settings for "${cleanedName}".`)
      }
      if (goAfter && onGoToDashboard) {
        onGoToDashboard()
      }
    } catch (err) {
      setError(err.message || 'Could not save profile.')
    } finally {
      setBusy('')
    }
  }

  const handleSyncSteam = async () => {
    if (!activeProfile || creatingNew) {
      setError('Save your profile first before running Steam Match Sync.')
      return
    }
    setBusy('sync')
    setError('')
    setNotice('')
    try {
      setCustomBackendUrl(companionUrl)
      const cleanedShare = extractShareCode(lastShareCode)
      setLastShareCode(cleanedShare)
      const res = await api.syncSteamMatches({
        profile_id: activeProfile.id,
        steam_id: steamId,
        auth_code: steamAuthCode,
        last_share_code: cleanedShare,
        api_key: steamApiKey,
      })
      const list = res.matches || []
      if (onSteamMatchesChanged) onSteamMatchesChanged(list)
      setNotice(`Synced Steam! Discovered ${res.added} new match${res.added === 1 ? '' : 'es'} (${list.length} total tracked).`)
    } catch (err) {
      setError(err.message || 'Steam match sync failed.')
    } finally {
      setBusy('')
    }
  }

  const handleProbeCompanion = async () => {
    setBusy('probe')
    setError('')
    setNotice('')
    const res = await probeLocalCompanion(companionUrl.trim() || 'http://127.0.0.1:8000')
    setBusy('')
    if (res.ok) {
      setCompanionUrl(res.url)
      setNotice(`Connected to local companion (${res.url})! You can now click Sync Steam Matches.`)
    } else {
      setError(res.error)
    }
  }

  const handleDelete = async () => {
    if (!activeProfile) return
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    setBusy('delete')
    try {
      await onDeleteProfile(activeProfile.id)
      setConfirmDelete(false)
    } catch (err) {
      setError(err.message || 'Could not delete profile.')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Mascot Hero Banner */}
      <section className="drawful-card p-5 md:p-6 flex flex-col md:flex-row items-center justify-between gap-5">
        <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
          <img
            src={OWL_URL}
            alt="CS2 Replay Coach owl mascot"
            className="w-28 h-28 object-contain ink-blend shrink-0 select-none"
          />
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span className="drawful-stamp drawful-stamp-green text-[9.5px]">
                <ShieldCheck className="w-3 h-3" />
                {parserReady ? (browserMode ? 'Browser WASM Ready' : 'demoparser2 Ready') : 'Setup'}
              </span>
              {activeProfile && !creatingNew && (
                <span className="text-[11px] font-mono text-[#52525b]">
                  Active: <strong className="text-[#e6007e]">{activeProfile.display_name}</strong> ({activeProfile.match_count || 0} demos)
                </span>
              )}
            </div>
            <h2 className="font-display text-3xl text-[#18181b] leading-tight">
              Profile Setup <span className="text-[#e6007e]">&amp; Sync</span>
            </h2>
            <p className="text-xs font-mono text-[#52525b] max-w-xl leading-relaxed">
              Set up your CS2 identity, link Steam Match History to download demos directly from Steam servers, and optionally connect FACEIT. Then head to the Dashboard to download, label, and open demos in 2D Replay.
            </p>
          </div>
        </div>

        {activeProfile && !creatingNew && (
          <button
            type="button"
            onClick={onGoToDashboard}
            className="drawful-btn-magenta px-5 py-3 font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 shrink-0 cursor-pointer"
          >
            Open Dashboard
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </section>

      {/* Profile Selector Ribbon */}
      {profiles.length > 0 && (
        <section className="drawful-card-gold p-3.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10.5px] font-mono font-bold uppercase text-[#52525b] mr-1">
              Profiles:
            </span>
            {profiles.map((p) => {
              const isSelected = !creatingNew && activeProfile?.id === p.id
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setCreatingNew(false)
                    onSelectProfile(p)
                  }}
                  className={`px-3 py-1.5 rounded-md border-2 text-xs font-mono font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                    isSelected
                      ? 'bg-[#18181b] text-[#fffdf8] border-[#18181b] shadow-[2px_2px_0_#e6007e]'
                      : 'bg-[#fffdf8] text-[#18181b] border-[#18181b]/35 hover:border-[#18181b]'
                  }`}
                >
                  {isSelected && <Check className="w-3 h-3 text-[#e6007e]" />}
                  <span>{p.display_name}</span>
                  <span className="text-[10px] opacity-70">({p.match_count || 0})</span>
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => setCreatingNew((v) => !v)}
            className={`px-3 py-1.5 rounded-md border-2 text-xs font-mono font-bold inline-flex items-center gap-1 cursor-pointer ${
              creatingNew
                ? 'bg-[#e6007e] text-[#fffdf8] border-[#18181b]'
                : 'drawful-btn-paper'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            {creatingNew ? 'Creating New Profile' : 'New Profile'}
          </button>
        </section>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-lg border-2 border-[#b43c2c] bg-[#fff0ed] p-3 text-xs font-mono text-[#8f2418]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#b43c2c]" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-start gap-2 rounded-lg border-2 border-[#22864b] bg-[#f4fbf6] p-3 text-xs font-mono text-[#1f7a44]">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#22864b]" />
          <span>{notice}</span>
        </div>
      )}

      {/* Step 1: CS2 Identity */}
      <section className="drawful-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg text-[#18181b] flex items-center gap-2">
            <User className="w-4 h-4 text-[#e6007e]" />
            1. CS2 Player Identity
          </h3>
          <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold">
            <a
              href="https://store.steampowered.com/account/"
              target="_blank"
              rel="noreferrer"
              className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1"
            >
              Find SteamID64 <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="https://steamid.io/"
              target="_blank"
              rel="noreferrer"
              className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1"
            >
              steamid.io <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <label className="block">
            <span className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#18181b]">
              In-Game CS2 Name <span className="text-[#e6007e]">*</span>
            </span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. donk"
              className="drawful-input mt-1 w-full px-3 py-2 text-xs font-mono"
            />
          </label>

          <label className="block">
            <span className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#18181b]">
              SteamID64
            </span>
            <input
              type="text"
              value={steamId}
              onChange={(e) => setSteamId(e.target.value)}
              placeholder="76561198000000000"
              className="drawful-input mt-1 w-full px-3 py-2 text-xs font-mono"
            />
          </label>

          <label className="block">
            <span className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#18181b]">
              Premier Rank Tier
            </span>
            <select
              value={rankTier}
              onChange={(e) => setRankTier(e.target.value)}
              className="drawful-input mt-1 w-full px-3 py-2 text-xs font-mono cursor-pointer"
            >
              {rankTiers.map((tier) => (
                <option key={tier} value={tier}>{tier}</option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {/* Step 2 & Step 3 side-by-side on large screens */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Step 2: Steam CS2 Match Sync */}
        <section className="drawful-card p-5 space-y-3.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-lg text-[#18181b] flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#e6007e]" />
                2. Steam Match Sync <span className="text-xs font-mono text-[#71717a]">(optional)</span>
              </h3>
              <p className="text-[11px] font-mono text-[#52525b] mt-0.5">
                Tip: paste the share link of your <strong className="text-[#e6007e]">oldest visible match</strong> in CS2 Watch so Valve walks forward across newer games.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 text-[10px] font-mono font-bold">
            <a
              href="https://help.steampowered.com/en/wizard/HelpWithGameIssue/?appid=730&issueid=128"
              target="_blank"
              rel="noreferrer"
              className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1"
            >
              Get Auth Code <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="https://steamcommunity.com/dev/apikey"
              target="_blank"
              rel="noreferrer"
              className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1"
            >
              Get Steam API Key <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="space-y-2.5">
            <label className="block">
              <span className="text-[10px] font-mono font-bold uppercase text-[#18181b]">
                CS2 Match Authentication Code
              </span>
              <input
                type="password"
                value={steamAuthCode}
                onChange={(e) => setSteamAuthCode(e.target.value)}
                placeholder="XXXX-XXXXX-XXXX"
                className="drawful-input mt-1 w-full px-3 py-2 text-xs font-mono"
              />
            </label>

            <label className="block">
              <span className="text-[10px] font-mono font-bold uppercase text-[#18181b]">
                Oldest Visible Match Share Code (or steam:// link)
              </span>
              <input
                type="text"
                value={lastShareCode}
                onChange={(e) => setLastShareCode(extractShareCode(e.target.value))}
                placeholder="CSGO-xxxxx-xxxxx-xxxxx-xxxxx-xxxxx"
                className="drawful-input mt-1 w-full px-3 py-2 text-xs font-mono"
              />
            </label>

            <label className="block">
              <span className="text-[10px] font-mono font-bold uppercase text-[#18181b]">
                Steam Web API Key
              </span>
              <input
                type="password"
                value={steamApiKey}
                onChange={(e) => setSteamApiKey(e.target.value)}
                placeholder="32-char Steam Web API key"
                className="drawful-input mt-1 w-full px-3 py-2 text-xs font-mono"
              />
            </label>

            <div className="pt-2 border-t border-dashed border-[#18181b]/20 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="text-[10px] font-mono font-bold uppercase text-[#18181b]">
                  Steam Session Cookie (<code className="text-[#e6007e]">steamLoginSecure</code>)
                </span>
                <a
                  href={
                    steamId.trim()
                      ? `https://steamcommunity.com/profiles/${encodeURIComponent(steamId.trim())}/gcpd/730?tab=matchhistorypremier`
                      : 'https://steamcommunity.com/my/gcpd/730?tab=matchhistorypremier'
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="drawful-btn-paper inline-flex items-center gap-1 px-2 py-0.5 text-[9.5px] font-mono font-bold"
                >
                  Open Steam Personal Game Data <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </div>
              <input
                type="password"
                value={steamSessionCookie}
                onChange={(e) => setSteamSessionCookie(e.target.value)}
                placeholder="Optional: paste steamLoginSecure cookie value to auto-scan Steam Personal CS2 Game Data"
                className="drawful-input w-full px-3 py-2 text-xs font-mono"
              />
              <p className="text-[10px] font-mono text-[#52525b]">
                Stored locally in your SQLite DB only. Lets the crawler &amp; Refresh button scan your Premier, Competitive &amp; Wingman Personal Game Data directly from Steam servers.
              </p>
            </div>
          </div>

          {isBrowserMode() && (
            <div className="rounded-lg bg-[#fff7fb] border-2 border-[#e6007e] p-3 space-y-2">
              <p className="text-[10.5px] font-mono text-[#3f3f46]">
                <strong className="text-[#e6007e]">Local Companion (for Valve CORS):</strong> Run{' '}
                <code className="font-bold text-[#18181b]">Start-CS2ReplayCoach.bat</code> locally to auto-walk all Steam matches from GitHub Pages.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={companionUrl}
                  onChange={(e) => setCompanionUrl(e.target.value)}
                  placeholder="http://127.0.0.1:8000"
                  className="drawful-input flex-1 px-2.5 py-1.5 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={handleProbeCompanion}
                  disabled={busy !== ''}
                  className="drawful-btn-magenta px-3 py-1.5 text-[10.5px] font-mono font-bold uppercase inline-flex items-center gap-1 cursor-pointer"
                >
                  {busy === 'probe' ? <Loader2 className="w-3 h-3 animate-spin" /> : <PlugZap className="w-3 h-3" />}
                  Check
                </button>
              </div>
            </div>
          )}

          {activeProfile && !creatingNew && (
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={handleSyncSteam}
                disabled={busy !== ''}
                className="drawful-btn-paper px-3.5 py-2 text-xs font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
              >
                {busy === 'sync' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 text-[#e6007e]" />}
                Sync Steam Matches
              </button>
            </div>
          )}
        </section>

        {/* Step 3: FACEIT + Local Watcher */}
        <div className="space-y-4">
          <section className="drawful-card-green p-5 space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-lg text-[#18181b] flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#22864b]" />
                  3. FACEIT Match Downloads <span className="text-xs font-mono text-[#71717a]">(optional)</span>
                </h3>
                <p className="text-[11px] font-mono text-[#52525b] mt-0.5">
                  Connect a free FACEIT Data API key to list &amp; download your FACEIT CS2 matches with 10-player scoreboards right on the website.
                </p>
              </div>
              <a
                href="https://developers.faceit.com/"
                target="_blank"
                rel="noreferrer"
                className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono font-bold"
              >
                Get Free Key <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <label className="block">
              <span className="text-[10px] font-mono font-bold uppercase text-[#18181b]">
                FACEIT Data API v4 Key
              </span>
              <input
                type="password"
                value={faceitApiKey}
                onChange={(e) => setFaceitApiKey(e.target.value)}
                placeholder="Paste free FACEIT Data API v4 key"
                className="drawful-input mt-1 w-full px-3 py-2 text-xs font-mono"
              />
            </label>
          </section>

          <section className="drawful-card p-5 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display text-base text-[#18181b] flex items-center gap-2">
                <FolderSync className="w-4 h-4 text-[#2563eb]" />
                Replay Folder Watcher
              </h3>
              <p className="text-xs font-mono text-[#52525b]">
                Auto-import <code className="text-[#e6007e] font-bold">.dem</code> files from your local Steam replays directory.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenWatcher}
              className="drawful-btn-paper px-3.5 py-2 text-xs font-mono font-bold uppercase shrink-0 cursor-pointer"
            >
              Configure
            </button>
          </section>

          {activeProfile && !creatingNew && (
            <section className="drawful-card-coral p-4 flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <h3 className="font-display text-sm text-[#b43c2c] flex items-center gap-1.5">
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Profile
                </h3>
                <p className="text-[11px] font-mono text-[#52525b]">
                  Removes <strong>{activeProfile.display_name}</strong> and its demos.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDelete}
                disabled={busy === 'delete'}
                className={`px-3 py-1.5 rounded-md font-mono text-[11px] font-bold uppercase border-2 border-[#18181b] cursor-pointer ${
                  confirmDelete
                    ? 'bg-[#b43c2c] text-[#fffdf8]'
                    : 'bg-[#fffdf8] text-[#b43c2c] hover:bg-[#fff0ed]'
                }`}
              >
                {confirmDelete ? 'Confirm Delete' : 'Delete'}
              </button>
            </section>
          )}
        </div>
      </div>

      {/* Primary Save Footer */}
      <div className="drawful-card p-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] font-mono text-[#52525b]">
          {browserMode
            ? '100% local in-browser WASM parsing · saved in your browser storage.'
            : '100% local demoparser2 parsing · saved in SQLite.'}
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleSave(false)}
            disabled={busy !== ''}
            className="drawful-btn-paper px-4 py-2.5 font-mono text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
          >
            {busy === 'save' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {creatingNew || !activeProfile ? 'Create Profile' : 'Save Setup'}
          </button>
          <button
            type="button"
            onClick={() => handleSave(true)}
            disabled={busy !== ''}
            className="drawful-btn-ink px-5 py-2.5 font-mono text-xs font-bold uppercase inline-flex items-center gap-2 cursor-pointer"
          >
            {busy === 'save-go' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {creatingNew || !activeProfile ? 'Create & Go to Dashboard' : 'Save & Go to Dashboard'}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}
