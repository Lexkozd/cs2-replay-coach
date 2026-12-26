import { useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FolderSync,
  Globe,
  Loader2,
  Save,
  Settings,
  Trash2,
  User,
} from 'lucide-react'
import { api } from '../api'
import SteamSyncView from './SteamSyncView'

export default function SettingsView({
  profile,
  rankTiers,
  onProfileUpdated,
  onDeleteProfile,
  onMatchImported,
  onSteamMatchesChanged,
  onOpenUpload,
  onOpenWatcher,
  onOpenExternalStats,
}) {
  const [displayName, setDisplayName] = useState(profile?.display_name || '')
  const [steamId, setSteamId] = useState(profile?.steam_id || '')
  const [rankTier, setRankTier] = useState(profile?.rank_tier || rankTiers[2] || '10k-15k (Blue)')
  const [leetifyKey, setLeetifyKey] = useState(profile?.leetify_api_key || '')

  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    setDisplayName(profile?.display_name || '')
    setSteamId(profile?.steam_id || '')
    setRankTier(profile?.rank_tier || rankTiers[2] || '10k-15k (Blue)')
    setLeetifyKey(profile?.leetify_api_key || '')
    setConfirmDelete(false)
  }, [profile, rankTiers])

  const handleSaveIdentity = async (e) => {
    e.preventDefault()
    if (!displayName.trim()) {
      setError('In-game CS2 display name cannot be empty.')
      return
    }
    setBusy('identity')
    setError('')
    setNotice('')
    try {
      const updated = await api.updateProfile(profile.id, {
        display_name: displayName.trim(),
        steam_id: steamId.trim(),
        rank_tier: rankTier,
      })
      onProfileUpdated(updated)
      setNotice('Player profile identity updated.')
    } catch (err) {
      setError(err.message || 'Could not update profile.')
    } finally {
      setBusy('')
    }
  }

  const handleSaveExternal = async (e) => {
    e.preventDefault()
    setBusy('external')
    setError('')
    setNotice('')
    try {
      const updated = await api.updateProfile(profile.id, {
        leetify_api_key: leetifyKey.trim(),
      })
      onProfileUpdated(updated)
      setNotice('External stats API key saved.')
    } catch (err) {
      setError(err.message || 'Could not save API key.')
    } finally {
      setBusy('')
    }
  }

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    setBusy('delete')
    try {
      await onDeleteProfile(profile.id)
    } catch (err) {
      setError(err.message || 'Could not delete profile.')
      setBusy('')
    }
  }

  const csstatsUrl = steamId.trim()
    ? `https://csstats.gg/player/${encodeURIComponent(steamId.trim())}`
    : 'https://csstats.gg/'

  return (
    <div className="space-y-4">
      <div className="px-1">
        <h2 className="font-display text-2xl text-[#18181b] flex items-center gap-2">
          <Settings className="w-5 h-5 text-[#e6007e]" />
          Settings &amp; Integrations
        </h2>
        <p className="text-xs font-mono text-[#52525b] mt-0.5">
          Manage your CS2 profile, Steam Match Auth sync, external API keys, and replay watcher.
        </p>
      </div>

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

      {/* Identity */}
      <form onSubmit={handleSaveIdentity} className="drawful-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base text-[#18181b] flex items-center gap-2">
            <User className="w-4 h-4 text-[#e6007e]" />
            Player Profile &amp; Identity
          </h3>
          <a
            href="https://store.steampowered.com/account/"
            target="_blank"
            rel="noreferrer"
            className="drawful-btn-paper text-[10px] font-mono font-bold inline-flex items-center gap-1 px-2.5 py-1"
          >
            Find SteamID64 <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <label className="block">
            <span className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#18181b]">
              In-Game CS2 Name
            </span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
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
              Default Premier Rank Tier
            </span>
            <select
              value={rankTier}
              onChange={(e) => setRankTier(e.target.value)}
              className="drawful-input mt-1 w-full px-3 py-2 text-xs font-mono cursor-pointer"
            >
              {rankTiers.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy !== ''}
            className="drawful-btn-ink px-4 py-2 font-mono text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
          >
            {busy === 'identity' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Profile
          </button>
        </div>
      </form>

      {/* Steam Sync */}
      <SteamSyncView
        profile={profile}
        rankTiers={rankTiers}
        onProfileUpdated={onProfileUpdated}
        onMatchImported={onMatchImported}
        onSteamMatchesChanged={onSteamMatchesChanged}
        onOpenUpload={onOpenUpload}
      />

      {/* External Stats Keys */}
      <form onSubmit={handleSaveExternal} className="drawful-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base text-[#18181b] flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#22864b]" />
            External Stats Integrations (Leetify &amp; csstats.gg)
          </h3>
          <div className="flex gap-2 text-[10px] font-mono font-bold">
            <a
              href="https://leetify.com/app/developer"
              target="_blank"
              rel="noreferrer"
              className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1"
            >
              Get Leetify Key <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href={csstatsUrl}
              target="_blank"
              rel="noreferrer"
              className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1"
            >
              Open csstats.gg <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-end">
          <label className="block flex-1 w-full">
            <span className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#18181b]">
              Leetify Free Public API Key
            </span>
            <input
              type="password"
              value={leetifyKey}
              onChange={(e) => setLeetifyKey(e.target.value)}
              placeholder="Paste Leetify developer API key"
              className="drawful-input mt-1 w-full px-3 py-2 text-xs font-mono"
            />
          </label>
          <div className="flex gap-2 shrink-0">
            <button
              type="submit"
              disabled={busy !== ''}
              className="drawful-btn-paper px-4 py-2 font-mono text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
            >
              {busy === 'external' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save Key
            </button>
            <button
              type="button"
              onClick={onOpenExternalStats}
              className="drawful-btn-magenta px-4 py-2 font-mono text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
            >
              Open Stats
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </form>

      {/* Watcher & Danger Zone */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section className="drawful-card p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display text-base text-[#18181b] flex items-center gap-2">
              <FolderSync className="w-4 h-4 text-[#2563eb]" />
              Replay Folder Auto-Watcher
            </h3>
            <p className="text-xs font-mono text-[#52525b]">
              Batch-import CS2 <code className="text-[#e6007e] font-bold">.dem</code> files from your Steam replays directory.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenWatcher}
            className="drawful-btn-paper px-3.5 py-2 font-mono text-xs font-bold uppercase shrink-0 cursor-pointer"
          >
            Configure
          </button>
        </section>

        <section className="drawful-card-coral p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display text-base text-[#b43c2c] flex items-center gap-2">
              <Trash2 className="w-4 h-4" />
              Delete Active Profile
            </h3>
            <p className="text-xs font-mono text-[#52525b]">
              Removes <strong className="text-[#18181b]">{profile.display_name}</strong> and all saved matches.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDelete}
            disabled={busy === 'delete'}
            className={`px-3.5 py-2 rounded-md font-mono text-xs font-bold uppercase shrink-0 border-2 border-[#18181b] transition cursor-pointer ${
              confirmDelete
                ? 'bg-[#b43c2c] text-[#fffdf8]'
                : 'bg-[#fffdf8] text-[#b43c2c] hover:bg-[#fff0ed]'
            }`}
          >
            {confirmDelete ? 'Confirm Delete' : 'Delete Profile'}
          </button>
        </section>
      </div>
    </div>
  )
}
