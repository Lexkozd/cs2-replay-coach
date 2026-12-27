import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Link2,
  Loader2,
  PlugZap,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react'
import {
  api,
  copyTextToClipboard,
  extractShareCode,
  getCustomBackendUrl,
  isBrowserMode,
  probeLocalCompanion,
  setCustomBackendUrl,
} from '../api'

export default function SteamSyncView({
  profile,
  rankTiers,
  onProfileUpdated,
  onMatchImported,
  onSteamMatchesChanged,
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
  const [copiedId, setCopiedId] = useState(null)

  const handleCopyLink = async (id, text) => {
    const ok = await copyTextToClipboard(text)
    if (ok) {
      setCopiedId(id)
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800)
    }
  }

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
      const arr = Array.isArray(list) ? list : []
      setSteamMatches(arr)
      if (onSteamMatchesChanged) onSteamMatchesChanged(arr)
    } catch {
      setSteamMatches([])
    }
  }, [profile?.id, onSteamMatchesChanged])

  useEffect(() => {
    loadMatches()
  }, [loadMatches])

  const handleProbeCompanion = async () => {
    setBusy('probe')
    setError('')
    setNotice('')
    const target = companionUrl.trim() || 'http://127.0.0.1:8000'
    const res = await probeLocalCompanion(target)
    setBusy('')
    if (res.ok) {
      setCompanionUrl(res.url)
      setNotice(`Connected to local companion backend at ${res.url}! You can now click Sync Match History.`)
    } else {
      setError(res.error)
    }
  }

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
      await loadMatches()
      setNotice('Steam CS2 credentials saved (and share code decoded into your list).')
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
      const list = res.matches || []
      setSteamMatches(list)
      if (onSteamMatchesChanged) onSteamMatchesChanged(list)
      setNotice(
        `Steam sync complete: added ${res.added} match share code${res.added === 1 ? '' : 's'} (${list.length} total tracked).`,
      )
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
      <section className="drawful-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg text-[#18181b] flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#e6007e]" />
              Steam CS2 Match Sync &amp; Credentials
            </h2>
            <p className="text-xs font-mono text-[#52525b] mt-1 max-w-2xl">
              Follow the 4 numbered links below. Tip: use the share link of your <strong className="text-[#e6007e]">oldest visible match</strong> so Valve walks forward across all newer matches!
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[10px] font-mono font-bold">
            <a
              href="https://store.steampowered.com/account/"
              target="_blank"
              rel="noreferrer"
              className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1"
            >
              1. SteamID64 <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="https://help.steampowered.com/en/wizard/HelpWithGameIssue/?appid=730&issueid=128"
              target="_blank"
              rel="noreferrer"
              className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1"
            >
              2. Auth Code <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="https://steamcommunity.com/dev/apikey"
              target="_blank"
              rel="noreferrer"
              className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1"
            >
              4. API Key <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[10.5px] text-[#3f3f46] font-mono">
          <div className="rounded-md bg-[#f6f4ee] border border-[#18181b]/30 px-2.5 py-2">
            <strong className="text-[#e6007e]">1.</strong> Account Details → 17-digit ID
          </div>
          <div className="rounded-md bg-[#f6f4ee] border border-[#18181b]/30 px-2.5 py-2">
            <strong className="text-[#e6007e]">2.</strong> Match History → Auth Code
          </div>
          <div className="rounded-md bg-[#fffbf0] border border-[#c99a32] px-2.5 py-2">
            <strong className="text-[#e6007e]">3.</strong> Oldest visible match share link
          </div>
          <div className="rounded-md bg-[#f6f4ee] border border-[#18181b]/30 px-2.5 py-2">
            <strong className="text-[#e6007e]">4.</strong> Steam API Key (<code className="font-bold">localhost</code>)
          </div>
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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <label className="block">
            <span className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#18181b]">
              1. SteamID64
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
              2. CS2 Match Authentication Code
            </span>
            <input
              type="password"
              value={authCode}
              onChange={(e) => setAuthCode(e.target.value)}
              placeholder="XXXX-XXXXX-XXXX"
              className="drawful-input mt-1 w-full px-3 py-2 text-xs font-mono"
            />
          </label>
          <label className="block">
            <span className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#18181b]">
              3. Oldest Visible Match Share Code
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
            <span className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#18181b]">
              4. Steam Web API Key
            </span>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="32-char Steam Web API key"
              className="drawful-input mt-1 w-full px-3 py-2 text-xs font-mono"
            />
          </label>
        </div>

        {isBrowserMode() && (
          <div className="rounded-lg bg-[#fff7fb] border-2 border-[#e6007e] p-3.5 flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="flex-1 text-[11px] font-mono text-[#3f3f46]">
              <strong className="text-[#e6007e] uppercase">Companion Backend (for CORS):</strong>{' '}
              Run <code className="font-bold text-[#18181b]">Start-CS2ReplayCoach.bat</code> locally so GitHub Pages can pull your full Valve match list.
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={companionUrl}
                onChange={(e) => setCompanionUrl(e.target.value)}
                placeholder="http://127.0.0.1:8000"
                className="drawful-input w-full sm:w-52 px-3 py-1.5 text-xs font-mono"
              />
              <button
                type="button"
                onClick={handleProbeCompanion}
                disabled={busy !== ''}
                className="drawful-btn-magenta px-3 py-1.5 font-mono text-[11px] font-bold uppercase inline-flex items-center gap-1 cursor-pointer"
              >
                {busy === 'probe' ? <Loader2 className="w-3 h-3 animate-spin" /> : <PlugZap className="w-3 h-3" />}
                Check Local
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleSaveCredentials}
            disabled={busy !== ''}
            className="drawful-btn-paper px-4 py-2 font-mono text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
          >
            {busy === 'save' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save Credentials
          </button>
          <button
            type="button"
            onClick={handleSync}
            disabled={busy !== ''}
            className="drawful-btn-ink px-4 py-2 font-mono text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
          >
            {busy === 'sync' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            Sync Match History
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <form onSubmit={handleAddShareCode} className="drawful-card p-5 space-y-3">
          <h3 className="font-display text-base text-[#18181b] flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#e6007e]" />
            Decode &amp; Track Share Code
          </h3>
          <p className="text-xs font-mono text-[#52525b]">
            Paste a CS2 <code className="text-[#e6007e] font-bold">CSGO-...</code> code or full <code className="font-bold">steam://</code> link to decode it instantly.
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={newShareCode}
              onChange={(e) => setNewShareCode(extractShareCode(e.target.value))}
              placeholder="CSGO-xxxxx-xxxxx-xxxxx-xxxxx-xxxxx"
              className="drawful-input flex-1 px-3 py-2 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={busy !== '' || !newShareCode.trim()}
              className="drawful-btn-ink px-4 py-2 font-mono text-xs font-bold uppercase disabled:opacity-45 cursor-pointer"
            >
              Add
            </button>
          </div>
        </form>

        <form onSubmit={handleDownloadAnalyze} className="drawful-card p-5 space-y-3">
          <h3 className="font-display text-base text-[#18181b] flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#c86455]" />
            Download &amp; Analyze Demo URL
          </h3>
          <p className="text-xs font-mono text-[#52525b]">
            Paste a direct <code className="font-bold">.dem</code> or <code className="font-bold">.dem.bz2</code> replay URL (local backend auto-decompresses).
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={demoUrl}
              onChange={(e) => setDemoUrl(e.target.value)}
              placeholder="https://replay.../match.dem.bz2"
              className="drawful-input flex-1 px-3 py-2 text-xs font-mono"
            />
            <select
              value={demoRankTier}
              onChange={(e) => setDemoRankTier(e.target.value)}
              className="drawful-input px-2.5 py-2 text-xs font-mono"
            >
              {rankTiers.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <button
              type="submit"
              disabled={busy !== '' || !demoUrl.trim()}
              className="drawful-btn-magenta px-4 py-2 font-mono text-xs font-bold uppercase disabled:opacity-45 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {busy === 'dl' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Analyze
            </button>
          </div>
        </form>
      </div>

      <section className="drawful-card overflow-hidden">
        <div className="px-5 py-3.5 border-b-2 border-[#18181b] flex items-center justify-between bg-[#f0ece1]">
          <h3 className="font-display text-base text-[#18181b]">
            Discovered Steam Matches
          </h3>
          <span className="text-[10.5px] font-mono font-bold uppercase text-[#52525b]">
            {steamMatches.length} tracked
          </span>
        </div>

        {steamMatches.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#52525b] font-mono">
            No share codes tracked yet. Sync with your CS2 Match Auth Code or paste a CSGO-... code above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f9f7f2] text-[10px] font-mono font-bold uppercase tracking-wider text-[#52525b]">
                  <th className="px-4 py-2.5">Share Code</th>
                  <th className="px-3 py-2.5">Match ID</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {steamMatches.map((sm) => (
                  <tr key={sm.id} className="border-t border-[#18181b]/12 hover:bg-[#f6f4ee]">
                    <td className="px-4 py-3 text-xs font-mono font-bold text-[#18181b] whitespace-nowrap">
                      {sm.share_code}
                    </td>
                    <td className="px-3 py-3 text-xs font-mono text-[#52525b]">
                      {sm.match_id_decoded || '—'}
                    </td>
                    <td className="px-3 py-3">
                      <span className={`text-[9px] drawful-stamp ${sm.status === 'ANALYZED' ? 'drawful-stamp-green' : 'drawful-stamp-magenta'}`}>
                        {sm.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopyLink(sm.id, sm.demo_url || sm.steam_launch_url || sm.share_code)}
                        className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono font-bold uppercase cursor-pointer"
                      >
                        {copiedId === sm.id ? <Check className="w-3 h-3 text-[#22864b]" /> : <Copy className="w-3 h-3" />}
                        {copiedId === sm.id ? 'Copied!' : 'Copy Link'}
                      </button>
                      {sm.steam_launch_url && (
                        <a
                          href={sm.steam_launch_url}
                          className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono font-bold uppercase"
                        >
                          <Download className="w-3 h-3" />
                          Download in CS2
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={onOpenUpload}
                        className="drawful-btn-ink inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono font-bold uppercase cursor-pointer"
                      >
                        <Upload className="w-3 h-3" />
                        Analyze .dem
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSteamMatch(sm.id)}
                        className="p-1.5 rounded hover:bg-[#fff0ed] text-[#71717a] hover:text-[#b43c2c] align-middle cursor-pointer"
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
