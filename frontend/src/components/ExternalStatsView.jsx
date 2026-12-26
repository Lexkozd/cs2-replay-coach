import { useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  RefreshCw,
  Save,
} from 'lucide-react'
import { api } from '../api'

function RatingBar({ label, value, max = 100 }) {
  const num = Number(value)
  if (!Number.isFinite(num)) return null
  const pct = Math.max(4, Math.min(100, (num / max) * 100))
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[11px] font-mono">
        <span className="text-slate-300">{label}</span>
        <span className="text-cyan-300 font-bold">{num.toFixed(1)}</span>
      </div>
      <div className="h-1.5 w-full rounded-[2px] bg-slate-800 overflow-hidden">
        <div
          className="h-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.45)]"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

export default function ExternalStatsView({ profile, onProfileUpdated, onOpenSettings }) {
  const [steamId, setSteamId] = useState(profile?.steam_id || '')
  const [leetifyKey, setLeetifyKey] = useState(profile?.leetify_api_key || '')
  const [steamApiKey, setSteamApiKey] = useState(profile?.steam_api_key || '')

  const [leetifyData, setLeetifyData] = useState(null)
  const [steamStats, setSteamStats] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // csstats.gg saved snapshot (manual sync since csstats.gg has no public API)
  const snap = profile?.csstats_snapshot || {}
  const [csRating, setCsRating] = useState(snap.rating ?? '')
  const [csKd, setCsKd] = useState(snap.kd ?? '')
  const [csAdr, setCsAdr] = useState(snap.adr ?? '')
  const [csHs, setCsHs] = useState(snap.hs_pct ?? '')
  const [csWr, setCsWr] = useState(snap.win_pct ?? '')
  const [csBestMap, setCsBestMap] = useState(snap.best_map ?? '')

  useEffect(() => {
    setSteamId(profile?.steam_id || '')
    setLeetifyKey(profile?.leetify_api_key || '')
    setSteamApiKey(profile?.steam_api_key || '')
    const s = profile?.csstats_snapshot || {}
    setCsRating(s.rating ?? '')
    setCsKd(s.kd ?? '')
    setCsAdr(s.adr ?? '')
    setCsHs(s.hs_pct ?? '')
    setCsWr(s.win_pct ?? '')
    setCsBestMap(s.best_map ?? '')
  }, [profile])

  const handleFetchLeetify = async () => {
    setBusy('leetify')
    setError('')
    setNotice('')
    try {
      const updated = await api.updateProfile(profile.id, {
        steam_id: steamId,
        leetify_api_key: leetifyKey,
      })
      onProfileUpdated(updated)
      const data = await api.fetchLeetifyStats({ steam_id: steamId, api_key: leetifyKey })
      setLeetifyData(data)
      setNotice('Loaded live Leetify profile stats.')
    } catch (err) {
      setError(err.message || 'Failed to fetch Leetify stats.')
    } finally {
      setBusy('')
    }
  }

  const handleFetchSteam = async () => {
    setBusy('steam')
    setError('')
    setNotice('')
    try {
      const updated = await api.updateProfile(profile.id, {
        steam_id: steamId,
        steam_api_key: steamApiKey,
      })
      onProfileUpdated(updated)
      const data = await api.fetchSteamLifetimeStats({ steam_id: steamId, api_key: steamApiKey })
      setSteamStats(data)
      setNotice('Loaded official Valve lifetime CS2 stats.')
    } catch (err) {
      setError(err.message || 'Failed to fetch Steam CS2 stats.')
    } finally {
      setBusy('')
    }
  }

  const handleSaveCsstats = async (e) => {
    e.preventDefault()
    setBusy('csstats')
    setError('')
    setNotice('')
    try {
      const updated = await api.updateProfile(profile.id, {
        steam_id: steamId,
        csstats_snapshot: {
          rating: csRating,
          kd: csKd,
          adr: csAdr,
          hs_pct: csHs,
          win_pct: csWr,
          best_map: csBestMap,
          updated_at: new Date().toISOString(),
        },
      })
      onProfileUpdated(updated)
      setNotice('Saved csstats.gg stat snapshot to your profile.')
    } catch (err) {
      setError(err.message || 'Failed to save csstats.gg snapshot.')
    } finally {
      setBusy('')
    }
  }

  const lp = leetifyData?.profile || {}
  const lr = lp.rating || {}
  const lRanks = lp.ranks || {}
  const csstatsUrl = steamId.trim()
    ? `https://csstats.gg/player/${encodeURIComponent(steamId.trim())}`
    : 'https://csstats.gg/'
  const leetifyUrl = steamId.trim()
    ? `https://leetify.com/app/profile/${encodeURIComponent(steamId.trim())}`
    : 'https://leetify.com/'

  return (
    <div className="space-y-4">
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

      {/* Leetify Live Panel */}
      <section className="hud-panel p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold uppercase tracking-[0.08em] text-slate-100 flex items-center gap-2">
              <Globe className="w-4 h-4 text-cyan-400" />
              Leetify Live CS2 Stats
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Connects to Leetify&apos;s official Public CS API (<code className="text-cyan-300">api-public.cs-prod.leetify.com</code>).
            </p>
          </div>
          <div className="flex gap-2 text-[10px] font-mono">
            <a
              href="https://leetify.com/app/developer"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-cyan-500/35 bg-[#070d16] text-cyan-300 hover:border-cyan-400"
            >
              Get Free API Key <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href={leetifyUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-700 bg-[#070d16] text-slate-300 hover:border-cyan-400"
            >
              Open Leetify <ExternalLink className="w-3 h-3" />
            </a>
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-cyan-500/35 bg-[#070d16] text-cyan-300 hover:border-cyan-400 cursor-pointer"
              >
                Manage Keys in Settings
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-3 items-end">
          <label className="block">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">SteamID64</span>
            <input
              type="text"
              value={steamId}
              onChange={(e) => setSteamId(e.target.value)}
              placeholder="76561198000000000"
              className="mt-1 w-full rounded-lg bg-[#070d16] border border-cyan-500/30 px-3 py-2 text-xs font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Leetify API Key</span>
            <input
              type="password"
              value={leetifyKey}
              onChange={(e) => setLeetifyKey(e.target.value)}
              placeholder="Paste Leetify developer key"
              className="mt-1 w-full rounded-lg bg-[#070d16] border border-cyan-500/30 px-3 py-2 text-xs font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </label>
          <button
            type="button"
            onClick={handleFetchLeetify}
            disabled={busy !== ''}
            className="hud-btn-orange px-4 py-2 rounded-lg font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {busy === 'leetify' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            Fetch Leetify
          </button>
        </div>

        {leetifyData && (
          <div className="pt-2 space-y-4 border-t border-cyan-500/15">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="hud-card-cyan rounded-lg p-3 text-center">
                <div className="text-[9.5px] font-mono uppercase text-slate-400">[ Player ]</div>
                <div className="font-display text-base font-bold text-slate-100 mt-1 truncate">
                  {lp.name || '—'}
                </div>
              </div>
              <div className="hud-card-cyan rounded-lg p-3 text-center">
                <div className="text-[9.5px] font-mono uppercase text-slate-400">[ Premier ]</div>
                <div className="font-display text-lg font-bold text-cyan-300 mt-1">
                  {lRanks.premier ?? '—'}
                </div>
              </div>
              <div className="hud-card-cyan rounded-lg p-3 text-center">
                <div className="text-[9.5px] font-mono uppercase text-slate-400">[ FACEIT ]</div>
                <div className="font-display text-lg font-bold text-orange-300 mt-1">
                  {lRanks.faceit ?? '—'}
                </div>
              </div>
              <div className="hud-card-orange rounded-lg p-3 text-center">
                <div className="text-[9.5px] font-mono uppercase text-orange-200/80">[ Win Rate ]</div>
                <div className="font-display text-lg font-bold text-orange-400 mt-1">
                  {typeof lp.winrate === 'number'
                    ? `${(lp.winrate <= 1 ? lp.winrate * 100 : lp.winrate).toFixed(1)}%`
                    : '—'}
                </div>
              </div>
            </div>

            {lr && Object.keys(lr).length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <RatingBar label="Aim" value={lr.aim} />
                <RatingBar label="Positioning" value={lr.positioning} />
                <RatingBar label="Utility" value={lr.utility} />
                <RatingBar label="Opening" value={(lr.opening ?? 0) * 100} />
                <RatingBar label="Clutch" value={(lr.clutch ?? 0) * 100} />
                <RatingBar label="CT / T Avg" value={((lr.ct_leetify ?? 0) + (lr.t_leetify ?? 0)) * 50} />
              </div>
            )}

            {leetifyData.recent_matches?.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-cyan-500/20">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#08101c] text-[10px] font-mono uppercase text-slate-400">
                      <th className="px-3 py-2">Map</th>
                      <th className="px-3 py-2">Outcome</th>
                      <th className="px-3 py-2 text-right">Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leetifyData.recent_matches.slice(0, 8).map((rm, i) => (
                      <tr key={rm.id || i} className="border-t border-cyan-500/10 text-xs">
                        <td className="px-3 py-2 font-display uppercase font-bold text-slate-100">
                          {rm.map_name || rm.map || '—'}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-300">
                          {rm.outcome || rm.result || '—'}
                        </td>
                        <td className="px-3 py-2 font-mono text-right text-slate-400">
                          {rm.data_source || rm.dataSource || 'matchmaking'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* csstats.gg + Steam Lifetime Row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <form onSubmit={handleSaveCsstats} className="hud-panel-orange p-5 space-y-4">
          <div className="hud-hazard-bar opacity-80" />
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold uppercase tracking-[0.08em] text-orange-100">
                csstats.gg Profile Snapshot
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                <code className="text-orange-300">csstats.gg</code> has no public API and uses Cloudflare protection. Open your profile in 1 click and save your headline stats here.
              </p>
            </div>
            <a
              href={csstatsUrl}
              target="_blank"
              rel="noreferrer"
              className="hud-btn-orange inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-display font-bold uppercase shrink-0"
            >
              Open csstats.gg <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {[
              ['Rating', csRating, setCsRating, '1.15'],
              ['K/D Ratio', csKd, setCsKd, '1.22'],
              ['ADR', csAdr, setCsAdr, '84.5'],
              ['HS %', csHs, setCsHs, '49.2'],
              ['Win %', csWr, setCsWr, '54.0'],
              ['Best Map', csBestMap, setCsBestMap, 'Mirage'],
            ].map(([label, val, setter, placeholder]) => (
              <label key={label} className="block">
                <span className="text-[9.5px] font-mono uppercase text-slate-400">{label}</span>
                <input
                  type="text"
                  value={val}
                  onChange={(e) => setter(e.target.value)}
                  placeholder={placeholder}
                  className="mt-1 w-full rounded bg-[#0c0a0d] border border-orange-500/30 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:border-orange-400 focus:outline-none"
                />
              </label>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy !== ''}
              className="hud-btn-orange inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              {busy === 'csstats' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save Snapshot
            </button>
          </div>
        </form>

        <section className="hud-panel p-5 space-y-4">
          <div className="hud-cyan-bar opacity-80" />
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold uppercase tracking-[0.08em] text-slate-100">
                Steam Lifetime CS2 Stats
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Official Valve <code className="text-cyan-300">ISteamUserStats</code> lifetime totals (requires Steam Web API key + local backend).
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <input
              type="password"
              value={steamApiKey}
              onChange={(e) => setSteamApiKey(e.target.value)}
              placeholder="Steam Web API Key"
              className="flex-1 rounded-lg bg-[#070d16] border border-cyan-500/30 px-3 py-2 text-xs font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleFetchSteam}
              disabled={busy !== ''}
              className="hud-btn-cyan inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              {busy === 'steam' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Fetch
            </button>
          </div>

          {steamStats ? (
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="hud-card-cyan rounded-lg p-2.5">
                <div className="text-[9px] font-mono uppercase text-slate-400">[ K/D ]</div>
                <div className="font-display text-lg font-bold text-cyan-300 mt-0.5">{steamStats.kd_ratio}</div>
              </div>
              <div className="hud-card-cyan rounded-lg p-2.5">
                <div className="text-[9px] font-mono uppercase text-slate-400">[ HS % ]</div>
                <div className="font-display text-lg font-bold text-slate-100 mt-0.5">{steamStats.hs_pct}%</div>
              </div>
              <div className="hud-card-cyan rounded-lg p-2.5">
                <div className="text-[9px] font-mono uppercase text-slate-400">[ Win % ]</div>
                <div className="font-display text-lg font-bold text-emerald-300 mt-0.5">{steamStats.win_pct}%</div>
              </div>
              <div className="hud-card-cyan rounded-lg p-2.5">
                <div className="text-[9px] font-mono uppercase text-slate-400">[ Kills ]</div>
                <div className="font-display text-base font-bold text-slate-100 mt-0.5">{steamStats.kills.toLocaleString()}</div>
              </div>
              <div className="hud-card-cyan rounded-lg p-2.5">
                <div className="text-[9px] font-mono uppercase text-slate-400">[ MVPs ]</div>
                <div className="font-display text-base font-bold text-orange-300 mt-0.5">{steamStats.mvps.toLocaleString()}</div>
              </div>
              <div className="hud-card-cyan rounded-lg p-2.5">
                <div className="text-[9px] font-mono uppercase text-slate-400">[ Hours ]</div>
                <div className="font-display text-base font-bold text-slate-100 mt-0.5">{steamStats.time_played_hours}h</div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-cyan-500/20 bg-[#070d16]/70 py-8 text-center text-xs font-mono text-slate-500">
              Click Fetch to load Valve lifetime CS2 stats.
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
