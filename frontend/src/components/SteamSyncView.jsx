import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  KeyRound,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react'
import { api, getCustomBackendUrl, isBrowserMode, setCustomBackendUrl } from '../api'

const SHARE_CODE_EXTRACT_RE = /CSGO-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}/i

function extractShareCode(raw) {
  const text = String(raw || '').trim()
  const match = text.match(SHARE_CODE_EXTRACT_RE)
  return match ? match[0] : text
}

export default function SteamSyncView({
  profile,
  rankTiers,
  onProfileUpdated,
  onMatchImported,
  onOpenUpload,
}) {
  const [steamId, setSteamId] = useState(profile?.steam_id || '')
  const [authCode, setAuthCode] = useState(profile?.steam_auth_code || '')
  const [lastShareCode, setLastShareCode] = useState(profile?.last_share_code || '')
  const [apiKey, setApiKey] = useState(profile?.steam_api_key || '')
  const [companionUrl, setCompanionUrl] = useState(getCustomBackendUrl())

  const [newShareCode, setNewShareCode] = useState('')
  const [demoUrl, setDemoUrl] = useState('')
  const [demoRankTier, setDemoRankTier] = useState(profile?.rank_tier || '10k-15k (Blue)')

  const [steamMatches, setSteamMatches] = useState([])
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    setSteamId(profile?.steam_id || '')
    setAuthCode(profile?.steam_auth_code || '')
    setLastShareCode(profile?.last_share_code || '')
    setApiKey(profile?.steam_api_key || '')
    setDemoRankTier(profile?.rank_tier || '10k-15k (Blue)')
  }, [profile])

  const loadMatches = useCallback(async () => {
    if (!profile?.id) return
    try {
      const list = await api.getSteamMatches(profile.id)
      setSteamMatches(Array.isArray(list) ? list : [])
    } catch {
      setSteamMatches([])
    }
  }, [profile?.id])

  useEffect(() => {
    loadMatches()
  }, [loadMatches])

  const handleSaveCredentials = async () => {
    setBusy('save')
    setError('')
    setNotice('')
    try {
      setCustomBackendUrl(companionUrl)
      const cleanedCode = extractShareCode(lastShareCode)
      setLastShareCode(cleanedCode)
      const updated = await api.updateProfile(profile.id, {
        steam_id: steamId,
        steam_auth_code: authCode,
        last_share_code: cleanedCode,
        steam_api_key: apiKey,
      })
      onProfileUpdated(updated)
      setNotice('Steam CS2 credentials saved to your profile.')
    } catch (err) {
      setError(err.message || 'Could not save credentials.')
    } finally {
      setBusy('')
    }
  }

  const handleSync = async () => {
    setBusy('sync')
    setError('')
    setNotice('')
    try {
      setCustomBackendUrl(companionUrl)
      const cleanedCode = extractShareCode(lastShareCode)
      setLastShareCode(cleanedCode)
      const res = await api.syncSteamMatches({
        profile_id: profile.id,
        steam_id: steamId,
        auth_code: authCode,
        last_share_code: cleanedCode,
        api_key: apiKey,
      })
      setSteamMatches(res.matches || [])
      setNotice(`Steam sync complete: discovered ${res.added} new match share code${res.added === 1 ? '' : 's'}.`)
      const refreshedProfiles = await api.getProfiles()
      const updated = refreshedProfiles.find((p) => p.id === profile.id)
      if (updated) onProfileUpdated(updated)
    } catch (err) {
      setError(err.message || 'Steam match sync failed.')
    } finally {
      setBusy('')
    }
  }

  const handleAddShareCode = async (e) => {
    e.preventDefault()
    const extracted = extractShareCode(newShareCode)
    if (!extracted) return
    setBusy('add')
    setError('')
    setNotice('')
    try {
      const rec = await api.addSteamMatch({
        profile_id: profile.id,
        share_code: extracted,
      })
      setNewShareCode('')
      setLastShareCode(rec.share_code)
      await loadMatches()
      setNotice(`Added & decoded share code (Match ID: ${rec.match_id_decoded}).`)
    } catch (err) {
      setError(err.message || 'Invalid share code.')
    } finally {
      setBusy('')
    }
  }

  const handleDownloadAnalyze = async (e) => {
    e.preventDefault()
    if (!demoUrl.trim()) return
    setBusy('dl')
    setError('')
    setNotice('')
    try {
      setCustomBackendUrl(companionUrl)
      const res = await api.downloadAndAnalyzeDemo({
        profile_id: profile.id,
        demo_url: demoUrl.trim(),
        rank_tier: demoRankTier,
      })
      setDemoUrl('')
      setNotice(`Downloaded & analyzed ${res.match.map_name} (${res.match.score_team}-${res.match.score_enemy})!`)
      await onMatchImported(res)
    } catch (err) {
      setError(err.message || 'Could not download and analyze demo URL.')
    } finally {
      setBusy('')
    }
  }

  const handleDeleteSteamMatch = async (id) => {
    try {
      await api.deleteSteamMatch(id)
      await loadMatches()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="space-y-4">
      {/* Credentials Card */}
      <section className="hud-panel p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold uppercase tracking-[0.08em] text-slate-100 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-cyan-400" />
              Steam CS2 Match Sync &amp; Credentials
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Follow the 4 numbered links below to connect Valve&apos;s official CS2 Match Auth API and track all your matches.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-[10px] font-mono">
            <a
              href="https://store.steampowered.com/account/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-700 bg-[#070d16] text-slate-200 hover:border-cyan-400"
            >
              1. Find SteamID64 <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="https://help.steampowered.com/en/wizard/HelpWithGameIssue/?appid=730&issueid=128"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-cyan-500/35 bg-[#070d16] text-cyan-300 hover:border-cyan-400"
            >
              2. Get Auth Code <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="https://steamcommunity.com/dev/apikey"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-cyan-500/35 bg-[#070d16] text-cyan-300 hover:border-cyan-400"
            >
              4. Get API Key <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {/* Concise numbered checklist */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[10.5px] text-slate-400 font-mono">
          <div className="rounded bg-[#070d16] border border-cyan-500/15 px-2.5 py-2">
            <strong className="text-cyan-300">1.</strong> Steam Account Details → copy 17-digit ID
          </div>
          <div className="rounded bg-[#070d16] border border-cyan-500/15 px-2.5 py-2">
            <strong className="text-cyan-300">2.</strong> Match History page → copy Auth Code
          </div>
          <div className="rounded bg-[#070d16] border border-cyan-500/15 px-2.5 py-2">
            <strong className="text-cyan-300">3.</strong> CS2 Watch → Copy Share Link (auto-parsed)
          </div>
          <div className="rounded bg-[#070d16] border border-cyan-500/15 px-2.5 py-2">
            <strong className="text-cyan-300">4.</strong> Steam API Key → enter <code className="text-slate-200">localhost</code>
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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <label className="block">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              1. SteamID64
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
              2. CS2 Match Authentication Code
            </span>
            <input
              type="password"
              value={authCode}
              onChange={(e) => setAuthCode(e.target.value)}
              placeholder="XXXX-XXXXX-XXXX"
              className="mt-1 w-full rounded-lg bg-[#070d16] border border-cyan-500/30 px-3 py-2 text-xs font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              3. Last Known Share Code (CSGO-... or steam:// link)
            </span>
            <input
              type="text"
              value={lastShareCode}
              onChange={(e) => setLastShareCode(extractShareCode(e.target.value))}
              placeholder="CSGO-xxxxx-xxxxx-xxxxx-xxxxx-xxxxx"
              className="mt-1 w-full rounded-lg bg-[#070d16] border border-cyan-500/30 px-3 py-2 text-xs font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              4. Steam Web API Key
            </span>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="32-char Steam Web API key"
              className="mt-1 w-full rounded-lg bg-[#070d16] border border-cyan-500/30 px-3 py-2 text-xs font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </label>
        </div>

        {isBrowserMode() && (
          <div className="rounded-lg bg-[#070d16] border border-cyan-500/20 p-3 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1 text-[11px] text-slate-400">
              <strong className="text-cyan-300 font-mono uppercase text-[10px]">Optional Companion Backend:</strong>{' '}
              Valve&apos;s Steam API blocks browser CORS. To sync directly from GitHub Pages, run{' '}
              <code className="text-slate-200">Start-CS2ReplayCoach.bat</code> locally and enter its URL here.
            </div>
            <input
              type="text"
              value={companionUrl}
              onChange={(e) => setCompanionUrl(e.target.value)}
              placeholder="http://127.0.0.1:8000"
              className="w-full sm:w-56 rounded-lg bg-[#0b1320] border border-cyan-500/30 px-3 py-1.5 text-xs font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleSaveCredentials}
            disabled={busy !== ''}
            className="hud-btn-cyan px-4 py-2 rounded-lg font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
          >
            {busy === 'save' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save Credentials
          </button>
          <button
            type="button"
            onClick={handleSync}
            disabled={busy !== ''}
            className="hud-btn-orange px-4 py-2 rounded-lg font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
          >
            {busy === 'sync' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            Sync Match History
          </button>
        </div>
      </section>

      {/* Quick Tools: Add Share Code + Direct URL Download */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <form onSubmit={handleAddShareCode} className="hud-panel p-5 space-y-3">
          <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100 flex items-center gap-2">
            <Plus className="w-4 h-4 text-cyan-400" />
            Decode &amp; Track Share Code
          </h3>
          <p className="text-xs text-slate-400">
            Paste a CS2 <code className="text-cyan-300">CSGO-...</code> code or full <code className="text-cyan-300">steam://</code> link to decode it and generate a 1-click download launcher.
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={newShareCode}
              onChange={(e) => setNewShareCode(extractShareCode(e.target.value))}
              placeholder="CSGO-xxxxx-xxxxx-xxxxx-xxxxx-xxxxx"
              className="flex-1 rounded-lg bg-[#070d16] border border-cyan-500/30 px-3 py-2 text-xs font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy !== '' || !newShareCode.trim()}
              className="hud-btn-cyan px-4 py-2 rounded-lg font-display text-xs font-bold uppercase tracking-wider disabled:opacity-50 cursor-pointer"
            >
              Add
            </button>
          </div>
        </form>

        <form onSubmit={handleDownloadAnalyze} className="hud-panel p-5 space-y-3">
          <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100 flex items-center gap-2">
            <Link2 className="w-4 h-4 text-orange-400" />
            Download &amp; Analyze Demo URL
          </h3>
          <p className="text-xs text-slate-400">
            Paste a direct <code className="text-cyan-300">.dem</code> or <code className="text-cyan-300">.dem.bz2</code> replay URL (local backend auto-decompresses &amp; analyzes it).
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={demoUrl}
              onChange={(e) => setDemoUrl(e.target.value)}
              placeholder="https://replay.../match.dem.bz2"
              className="flex-1 rounded-lg bg-[#070d16] border border-cyan-500/30 px-3 py-2 text-xs font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
            <select
              value={demoRankTier}
              onChange={(e) => setDemoRankTier(e.target.value)}
              className="rounded-lg bg-[#070d16] border border-cyan-500/30 px-2.5 py-2 text-xs text-slate-100"
            >
              {rankTiers.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <button
              type="submit"
              disabled={busy !== '' || !demoUrl.trim()}
              className="hud-btn-orange px-4 py-2 rounded-lg font-display text-xs font-bold uppercase tracking-wider disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {busy === 'dl' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Analyze
            </button>
          </div>
        </form>
      </div>

      {/* Discovered Matches Table */}
      <section className="hud-panel overflow-hidden">
        <div className="px-5 py-3.5 border-b border-cyan-500/20 flex items-center justify-between bg-[#08101c]/70">
          <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100">
            Discovered Steam Matches
          </h3>
          <span className="text-[10px] font-mono uppercase text-slate-400">
            [ {steamMatches.length} TRACKED ]
          </span>
        </div>

        {steamMatches.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 font-mono">
            No share codes tracked yet. Sync with your CS2 Match Auth Code or paste a CSGO-... share code above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#08101c]/90 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-2.5">Share Code</th>
                  <th className="px-3 py-2.5">Match ID</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {steamMatches.map((sm) => (
                  <tr key={sm.id} className="border-t border-cyan-500/12 hover:bg-cyan-500/5">
                    <td className="px-4 py-3 text-xs font-mono text-cyan-200 whitespace-nowrap">
                      {sm.share_code}
                    </td>
                    <td className="px-3 py-3 text-xs font-mono text-slate-400">
                      {sm.match_id_decoded || '—'}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`text-[9px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${
                          sm.status === 'ANALYZED'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/45'
                            : 'bg-cyan-500/15 text-cyan-300 border-cyan-400/45'
                        }`}
                      >
                        {sm.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                      {sm.steam_launch_url && (
                        <a
                          href={sm.steam_launch_url}
                          className="hud-btn-cyan inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-display font-bold uppercase"
                        >
                          <Download className="w-3 h-3" />
                          Download in CS2
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={onOpenUpload}
                        className="hud-btn-orange inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-display font-bold uppercase cursor-pointer"
                      >
                        <Upload className="w-3 h-3" />
                        Analyze .dem
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSteamMatch(sm.id)}
                        className="p-1.5 rounded hover:bg-rose-500/20 text-slate-500 hover:text-rose-300 align-middle cursor-pointer"
                        aria-label="Remove share code"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
