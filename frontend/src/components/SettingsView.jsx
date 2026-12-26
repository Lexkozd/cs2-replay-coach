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
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div>
          <h2 className="font-display text-xl font-bold uppercase tracking-[0.08em] text-slate-100 flex items-center gap-2">
            <Settings className="w-5 h-5 text-cyan-400" />
            Settings &amp; Integrations
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Manage your CS2 profile, Steam Match Auth sync, external API keys, and replay watcher.
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-500/50 bg-rose-950/40 p-3 text-xs text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-start gap-2 rounded-lg border border-emerald-500/50 bg-emerald-950/40 p-3 text-xs text-emerald-200">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
          <span>{notice}</span>
        </div>
      )}

      {/* Section 1: Player Profile & Identity */}
      <form onSubmit={handleSaveIdentity} className="hud-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100 flex items-center gap-2">
            <User className="w-4 h-4 text-cyan-400" />
            Player Profile &amp; Identity
          </h3>
          <a
            href="https://store.steampowered.com/account/"
            target="_blank"
            rel="noreferrer"
            className="text-[10px] font-mono inline-flex items-center gap-1 px-2.5 py-1 rounded border border-cyan-500/35 bg-[#070d16] text-cyan-300 hover:border-cyan-400"
          >
            Find SteamID64 <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <label className="block">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              In-Game CS2 Name
            </span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1 w-full rounded-lg bg-[#070d16] border border-cyan-500/30 px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              SteamID64
            </span>
            <input
              type="text"
              value={steamId}
              onChange={(e) => setSteamId(e.target.value)}
              placeholder="76561198000000000"
              className="mt-1 w-full rounded-lg bg-[#070d16] border border-cyan-500/30 px-3 py-2 text-xs font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Default Premier Rank Tier
            </span>
            <select
              value={rankTier}
              onChange={(e) => setRankTier(e.target.value)}
              className="mt-1 w-full rounded-lg bg-[#070d16] border border-cyan-500/30 px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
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
            className="hud-btn-cyan px-4 py-2 rounded-lg font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
          >
            {busy === 'identity' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Profile
          </button>
        </div>
      </form>

      {/* Section 2: Steam CS2 Match Sync (moved from top-level tab) */}
      <SteamSyncView
        profile={profile}
        rankTiers={rankTiers}
        onProfileUpdated={onProfileUpdated}
        onMatchImported={onMatchImported}
        onOpenUpload={onOpenUpload}
      />

      {/* Section 3: External Stats Keys */}
      <form onSubmit={handleSaveExternal} className="hud-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100 flex items-center gap-2">
            <Globe className="w-4 h-4 text-cyan-400" />
            External Stats Integrations (Leetify &amp; csstats.gg)
          </h3>
          <div className="flex gap-2 text-[10px] font-mono">
            <a
              href="https://leetify.com/app/developer"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-cyan-500/35 bg-[#070d16] text-cyan-300 hover:border-cyan-400"
            >
              Get Leetify Key <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href={csstatsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-orange-500/35 bg-[#070d16] text-orange-300 hover:border-orange-400"
            >
              Open csstats.gg <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-end">
          <label className="block flex-1 w-full">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Leetify Free Public API Key
            </span>
            <input
              type="password"
              value={leetifyKey}
              onChange={(e) => setLeetifyKey(e.target.value)}
              placeholder="Paste Leetify developer API key"
              className="mt-1 w-full rounded-lg bg-[#070d16] border border-cyan-500/30 px-3 py-2 text-xs font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </label>
          <div className="flex gap-2 shrink-0">
            <button
              type="submit"
              disabled={busy !== ''}
              className="hud-btn-cyan px-4 py-2 rounded-lg font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
            >
              {busy === 'external' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save Key
            </button>
            <button
              type="button"
              onClick={onOpenExternalStats}
              className="hud-btn-orange px-4 py-2 rounded-lg font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
            >
              Open Stats
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </form>

      {/* Section 4: Replay Watcher & Danger Zone */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section className="hud-panel p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100 flex items-center gap-2">
              <FolderSync className="w-4 h-4 text-cyan-400" />
              Replay Folder Auto-Watcher
            </h3>
            <p className="text-xs text-slate-400">
              Batch-import CS2 <code className="text-cyan-300">.dem</code> files from your local Steam replays directory.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenWatcher}
            className="hud-btn-cyan px-3.5 py-2 rounded-lg font-display text-xs font-bold uppercase tracking-wider shrink-0 cursor-pointer"
          >
            Configure
          </button>
        </section>

        <section className="hud-panel-orange p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-orange-100 flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-rose-400" />
              Delete Active Profile
            </h3>
            <p className="text-xs text-slate-400">
              Removes <strong className="text-slate-200">{profile.display_name}</strong> and all associated matches &amp; replays.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDelete}
            disabled={busy === 'delete'}
            className={`px-3.5 py-2 rounded-lg font-display text-xs font-bold uppercase tracking-wider shrink-0 border transition cursor-pointer ${
              confirmDelete
                ? 'bg-rose-600/80 border-rose-400 text-white hover:bg-rose-500'
                : 'bg-rose-950/40 border-rose-500/45 text-rose-300 hover:bg-rose-900/50'
            }`}
          >
            {confirmDelete ? 'Confirm Delete' : 'Delete Profile'}
          </button>
        </section>
      </div>
    </div>
  )
}
