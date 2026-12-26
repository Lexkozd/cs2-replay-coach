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
        <span className="text-[#3f3f46] font-bold">{label}</span>
        <span className="text-[#e6007e] font-bold">{num.toFixed(1)}</span>
      </div>
      <div className="h-2.5 w-full rounded-[2px] border border-[#18181b] bg-[#ede9de] overflow-hidden">
        <div
          className="h-full bg-[#22864b]"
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

      <section className="drawful-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl text-[#18181b] flex items-center gap-2">
              <Globe className="w-5 h-5 text-[#22864b]" />
              Leetify Live CS2 Stats
            </h2>
            <p className="text-xs font-mono text-[#52525b] mt-0.5">
              Connects to Leetify&apos;s official Public CS API (<code className="text-[#e6007e] font-bold">api-public.cs-prod.leetify.com</code>).
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-[10px] font-mono font-bold">
            <a
              href="https://leetify.com/app/developer"
              target="_blank"
              rel="noreferrer"
              className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1"
            >
              Get Free API Key <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href={leetifyUrl}
              target="_blank"
              rel="noreferrer"
              className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1"
            >
              Open Leetify <ExternalLink className="w-3 h-3" />
            </a>
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1 cursor-pointer"
              >
                Keys in Settings
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-3 items-end">
          <label className="block">
            <span className="text-[10.5px] font-mono font-bold uppercase text-[#18181b]">SteamID64</span>
            <input
              type="text"
              value={steamId}
              onChange={(e) => setSteamId(e.target.value)}
              placeholder="76561198000000000"
              className="drawful-input mt-1 w-full px-3 py-2 text-xs font-mono"
            />
          </label>
          <label className="block">
            <span className="text-[10.5px] font-mono font-bold uppercase text-[#18181b]">Leetify API Key</span>
            <input
              type="password"
              value={leetifyKey}
              onChange={(e) => setLeetifyKey(e.target.value)}
              placeholder="Paste Leetify developer key"
              className="drawful-input mt-1 w-full px-3 py-2 text-xs font-mono"
            />
          </label>
          <button
            type="button"
            onClick={handleFetchLeetify}
            disabled={busy !== ''}
            className="drawful-btn-ink px-4 py-2 font-mono text-xs font-bold uppercase inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {busy === 'leetify' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            Fetch Leetify
          </button>
        </div>

        {leetifyData && (
          <div className="pt-3 space-y-4 border-t-2 border-dashed border-[#18181b]/20">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="drawful-card-gold p-3 text-center">
                <div className="text-[9.5px] font-mono uppercase text-[#52525b]">Player</div>
                <div className="font-display text-base text-[#18181b] mt-1 truncate">{lp.name || '—'}</div>
              </div>
              <div className="drawful-card-green p-3 text-center">
                <div className="text-[9.5px] font-mono uppercase text-[#52525b]">Premier</div>
                <div className="font-display text-lg text-[#1f7a44] mt-1">{lRanks.premier ?? '—'}</div>
              </div>
              <div className="drawful-card-coral p-3 text-center">
                <div className="text-[9.5px] font-mono uppercase text-[#52525b]">FACEIT</div>
                <div className="font-display text-lg text-[#b43c2c] mt-1">{lRanks.faceit ?? '—'}</div>
              </div>
              <div className="drawful-card-magenta p-3 text-center">
                <div className="text-[9.5px] font-mono uppercase text-[#52525b]">Win Rate</div>
                <div className="font-display text-lg text-[#e6007e] mt-1">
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
              <div className="overflow-x-auto rounded-lg border-2 border-[#18181b]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#f0ece1] text-[10px] font-mono font-bold uppercase text-[#52525b]">
                      <th className="px-3 py-2">Map</th>
                      <th className="px-3 py-2">Outcome</th>
                      <th className="px-3 py-2 text-right">Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leetifyData.recent_matches.slice(0, 8).map((rm, i) => (
                      <tr key={rm.id || i} className="border-t border-[#18181b]/15 text-xs">
                        <td className="px-3 py-2 font-display text-[#18181b]">
                          {rm.map_name || rm.map || '—'}
                        </td>
                        <td className="px-3 py-2 font-mono text-[#3f3f46]">
                          {rm.outcome || rm.result || '—'}
                        </td>
                        <td className="px-3 py-2 font-mono text-right text-[#52525b]">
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

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <form onSubmit={handleSaveCsstats} className="drawful-card-coral p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-lg text-[#18181b]">
                csstats.gg Profile Snapshot
              </h3>
              <p className="text-[11px] font-mono text-[#52525b] mt-0.5 leading-relaxed">
                <code className="text-[#b43c2c] font-bold">csstats.gg</code> has no public API. Open your page and save your headline stats here.
              </p>
            </div>
            <a
              href={csstatsUrl}
              target="_blank"
              rel="noreferrer"
              className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono font-bold uppercase shrink-0"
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
                <span className="text-[9.5px] font-mono font-bold uppercase text-[#52525b]">{label}</span>
                <input
                  type="text"
                  value={val}
                  onChange={(e) => setter(e.target.value)}
                  placeholder={placeholder}
                  className="drawful-input mt-1 w-full px-2.5 py-1.5 text-xs font-mono"
                />
              </label>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy !== ''}
              className="drawful-btn-ink inline-flex items-center gap-1.5 px-4 py-2 font-mono text-xs font-bold uppercase cursor-pointer"
            >
              {busy === 'csstats' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save Snapshot
            </button>
          </div>
        </form>

        <section className="drawful-card p-5 space-y-4">
          <div>
            <h3 className="font-display text-lg text-[#18181b]">
              Steam Lifetime CS2 Stats
            </h3>
            <p className="text-[11px] font-mono text-[#52525b] mt-0.5">
              Official Valve <code className="font-bold text-[#18181b]">ISteamUserStats</code> lifetime totals (requires Steam Web API key + local backend).
            </p>
          </div>

          <div className="flex gap-2">
            <input
              type="password"
              value={steamApiKey}
              onChange={(e) => setSteamApiKey(e.target.value)}
              placeholder="Steam Web API Key"
              className="drawful-input flex-1 px-3 py-2 text-xs font-mono"
            />
            <button
              type="button"
              onClick={handleFetchSteam}
              disabled={busy !== ''}
              className="drawful-btn-ink inline-flex items-center gap-1.5 px-4 py-2 font-mono text-xs font-bold uppercase cursor-pointer"
            >
              {busy === 'steam' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Fetch
            </button>
          </div>

          {steamStats ? (
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="drawful-card-magenta p-2.5">
                <div className="text-[9px] font-mono uppercase text-[#52525b]">K/D</div>
                <div className="font-display text-lg text-[#e6007e] mt-0.5">{steamStats.kd_ratio}</div>
              </div>
              <div className="drawful-card-gold p-2.5">
                <div className="text-[9px] font-mono uppercase text-[#52525b]">HS %</div>
                <div className="font-display text-lg text-[#18181b] mt-0.5">{steamStats.hs_pct}%</div>
              </div>
              <div className="drawful-card-green p-2.5">
                <div className="text-[9px] font-mono uppercase text-[#52525b]">Win %</div>
                <div className="font-display text-lg text-[#1f7a44] mt-0.5">{steamStats.win_pct}%</div>
              </div>
              <div className="rounded-lg border-2 border-[#18181b] bg-[#f9f7f2] p-2.5">
                <div className="text-[9px] font-mono uppercase text-[#52525b]">Kills</div>
                <div className="font-display text-base text-[#18181b] mt-0.5">{steamStats.kills.toLocaleString()}</div>
              </div>
              <div className="rounded-lg border-2 border-[#18181b] bg-[#f9f7f2] p-2.5">
                <div className="text-[9px] font-mono uppercase text-[#52525b]">MVPs</div>
                <div className="font-display text-base text-[#c86455] mt-0.5">{steamStats.mvps.toLocaleString()}</div>
              </div>
              <div className="rounded-lg border-2 border-[#18181b] bg-[#f9f7f2] p-2.5">
                <div className="text-[9px] font-mono uppercase text-[#52525b]">Hours</div>
                <div className="font-display text-base text-[#18181b] mt-0.5">{steamStats.time_played_hours}h</div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border-2 border-dashed border-[#18181b]/25 bg-[#f9f7f2] py-8 text-center text-xs font-mono text-[#71717a]">
              Click Fetch to load Valve lifetime CS2 stats.
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
