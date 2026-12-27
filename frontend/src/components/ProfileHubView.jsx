import { useEffect, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Gauge,
  Globe,
  Loader2,
  RefreshCw,
} from 'lucide-react'
import {
  api,
  copyTextToClipboard,
  formatMapName,
  formatOrdinal,
} from '../api'
import RadarComparisonChart from './RadarComparisonChart'
import TrendLineChart from './TrendLineChart'

const WINNER_URL = `${import.meta.env.BASE_URL}assets/drawful/winner-stamp.png`

const PILLAR_CARD = {
  magenta: 'drawful-card-magenta',
  coral: 'drawful-card-coral',
  green: 'drawful-card-green',
  gold: 'drawful-card-gold',
  blue: 'drawful-card',
  paper: 'drawful-card',
}

const PILLAR_BAR = {
  magenta: 'bg-[#e6007e]',
  coral: 'bg-[#c86455]',
  green: 'bg-[#22864b]',
  gold: 'bg-[#c99a32]',
  blue: 'bg-[#2563eb]',
  paper: 'bg-[#18181b]',
}

function LeetifyRatingBar({ label, value, max = 100 }) {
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
        <div className="h-full bg-[#22864b]" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

export default function ProfileHubView({
  profile,
  rankTiers = [],
  selectedTier,
  onChangeTier,
  benchmarks = [],
  careerStats,
  trends,
  leetifyData,
  downloadingKey = '',
  onProfileUpdated,
  onLeetifyFetched,
  onDownloadLeetifyMatch,
  onGoToDashboard,
}) {
  const [subTab, setSubTab] = useState('engine') // engine | benchmarks | leetify
  const [steamId, setSteamId] = useState(profile?.steam_id || '')
  const [leetifyKey, setLeetifyKey] = useState(profile?.leetify_api_key || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [copiedKey, setCopiedKey] = useState('')

  useEffect(() => {
    setSteamId(profile?.steam_id || '')
    setLeetifyKey(profile?.leetify_api_key || '')
  }, [profile])

  const handleCopy = async (key, text) => {
    const ok = await copyTextToClipboard(text)
    if (ok) {
      setCopiedKey(key)
      setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 1800)
    }
  }

  const handleFetchLeetify = async () => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const updated = await api.updateProfile(profile.id, {
        steam_id: steamId,
        leetify_api_key: leetifyKey,
      })
      onProfileUpdated(updated)
      const data = await api.fetchLeetifyStats({ steam_id: steamId, api_key: leetifyKey })
      onLeetifyFetched(data)
      setNotice('Loaded live Leetify stats!')
    } catch (err) {
      setError(err.message || 'Failed to fetch Leetify stats.')
    } finally {
      setBusy(false)
    }
  }

  const careerByKey = Object.fromEntries((careerStats?.radarStats || []).map((r) => [r.stat_key, r]))
  const lp = leetifyData?.profile || {}
  const lr = lp.rating || {}
  const lRanks = lp.ranks || {}
  const leetifyUrl = steamId.trim()
    ? `https://leetify.com/app/profile/${encodeURIComponent(steamId.trim())}`
    : 'https://leetify.com/'

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Profile Header + Sub-Nav */}
      <section className="drawful-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-2xl text-[#18181b]">
              {profile.display_name}&apos;s Stat Profile
            </h2>
            <span className="drawful-stamp drawful-stamp-magenta text-[9.5px]">
              {profile.rank_tier}
            </span>
          </div>
          <p className="text-xs font-mono text-[#52525b] mt-1">
            Built-in CS2 Stat Engine, Premier Rank Benchmarks, and live Leetify stats — all in one sketchbook.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 mr-1">
            <span className="text-[10px] font-mono font-bold uppercase text-[#52525b]">Compare vs</span>
            <select
              value={selectedTier}
              onChange={(e) => onChangeTier(e.target.value)}
              className="drawful-input px-2.5 py-1.5 text-xs font-mono cursor-pointer"
            >
              {rankTiers.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          {[
            { key: 'engine', label: 'My Stat Engine', icon: Cpu },
            { key: 'benchmarks', label: 'Benchmarks', icon: Gauge },
            { key: 'leetify', label: 'Leetify', icon: Globe },
          ].map(({ key, label, icon: Icon }) => {
            const active = subTab === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSubTab(key)}
                className={`px-3 py-1.5 rounded-md border-2 text-xs font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer transition ${
                  active
                    ? 'bg-[#18181b] text-[#fffdf8] border-[#18181b] shadow-[2px_2px_0_#e6007e]'
                    : 'bg-[#fffdf8] text-[#52525b] border-[#18181b]/30 hover:border-[#18181b]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            )
          })}
        </div>
      </section>

      {/* SUB-TAB 1: OUR OWN CS2 STAT ENGINE */}
      {subTab === 'engine' && (
        <div className="space-y-5">
          {careerStats?.totalMatches === 0 ? (
            <div className="drawful-card p-10 text-center space-y-3">
              <Cpu className="w-8 h-8 mx-auto text-[#e6007e]" />
              <h3 className="font-display text-xl text-[#18181b]">
                CS2 Stat Engine Waiting for Demos
              </h3>
              <p className="text-xs font-mono text-[#52525b] max-w-md mx-auto">
                Import at least one <code className="text-[#e6007e] font-bold">.dem</code> on the Dashboard to compute your 6-pillar Coach Rating, career radar, map pool win rates, and trend lines.
              </p>
              <button
                type="button"
                onClick={onGoToDashboard}
                className="drawful-btn-ink px-4 py-2 text-xs font-mono font-bold uppercase cursor-pointer"
              >
                Go to Dashboard
              </button>
            </div>
          ) : (
            <>
              {/* Composite Rating Hero + 6 Skill Pillars */}
              <div className="grid grid-cols-1 xl:grid-cols-[280px_1fr] gap-4">
                <section className="drawful-card-magenta p-5 flex flex-col items-center justify-center text-center gap-2">
                  <span className="drawful-stamp drawful-stamp-green text-[9.5px]">
                    Local CS2 Stat Engine
                  </span>
                  <div className="font-display text-6xl text-[#18181b] leading-none mt-1">
                    {careerStats.coachRating.toFixed(0)}
                  </div>
                  <div className="text-xs font-mono font-bold uppercase text-[#e6007e]">
                    Coach Rating · Grade {careerStats.grade}
                  </div>
                  <div className="drawful-rule w-full my-1" />
                  <div className="grid grid-cols-3 gap-2 w-full text-center font-mono text-[11px]">
                    <div>
                      <div className="text-[#52525b] text-[9.5px] uppercase">Record</div>
                      <div className="font-bold text-[#18181b]">
                        {careerStats.wins}W-{careerStats.losses}L
                      </div>
                    </div>
                    <div>
                      <div className="text-[#52525b] text-[9.5px] uppercase">Win %</div>
                      <div className="font-bold text-[#1f7a44]">{careerStats.winRate.toFixed(0)}%</div>
                    </div>
                    <div>
                      <div className="text-[#52525b] text-[9.5px] uppercase">K/D</div>
                      <div className="font-bold text-[#18181b]">
                        {(careerStats.totalKills / Math.max(1, careerStats.totalDeaths)).toFixed(2)}
                      </div>
                    </div>
                  </div>
                </section>

                <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {careerStats.pillars.map((pillar) => (
                    <div key={pillar.key} className={`${PILLAR_CARD[pillar.color] || 'drawful-card'} p-4 flex flex-col justify-between gap-2`}>
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="font-display text-base text-[#18181b]">{pillar.label}</h3>
                        <span className="font-display text-2xl text-[#18181b]">{pillar.score}</span>
                      </div>
                      <div className="h-2.5 w-full rounded-[2px] border border-[#18181b] bg-[#ede9de] overflow-hidden">
                        <div
                          className={`h-full ${PILLAR_BAR[pillar.color] || 'bg-[#18181b]'}`}
                          style={{ width: `${Math.max(4, Math.min(100, pillar.score))}%` }}
                        />
                      </div>
                      <p className="text-[11px] font-mono text-[#52525b]">{pillar.detail}</p>
                    </div>
                  ))}
                </section>
              </div>

              {/* Career Radar + Match-by-Match Trends */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <RadarComparisonChart
                  stats={careerStats.radarStats}
                  comparedRankTier={selectedTier}
                />
                <TrendLineChart
                  trends={trends}
                  selectedMatchId={null}
                />
              </div>

              {/* Career Strengths & Focus Areas */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <section className="drawful-card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <img src={WINNER_URL} alt="" className="w-8 h-8 object-contain ink-blend" />
                      <h3 className="font-display text-lg text-[#18181b]">Career Strengths</h3>
                    </div>
                    <span className="drawful-stamp drawful-stamp-green text-[9px]">vs {selectedTier}</span>
                  </div>
                  {careerStats.strengths.length > 0 ? (
                    <div className="space-y-2">
                      {careerStats.strengths.map((s) => (
                        <div key={s.stat_key} className="drawful-card-green p-3 flex items-center justify-between gap-3">
                          <div>
                            <div className="font-display text-sm text-[#18181b]">{s.label}</div>
                            <div className="text-[11px] font-mono text-[#52525b]">
                              You <strong className="text-[#1f7a44]">{s.player_display}</strong> vs avg {s.rank_avg_display}
                            </div>
                          </div>
                          <span className="drawful-stamp drawful-stamp-green text-[10px]">
                            {formatOrdinal(s.percentile)} %ile
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs font-mono text-[#52525b]">Play more matches or compare a lower tier to highlight standout strengths.</p>
                  )}
                </section>

                <section className="drawful-card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-5 h-5 text-[#c86455]" />
                      <h3 className="font-display text-lg text-[#18181b]">Top Career Leaks</h3>
                    </div>
                    <span className="drawful-stamp drawful-stamp-coral text-[9px]">Win-Weighted</span>
                  </div>
                  {careerStats.focusAreas.length > 0 ? (
                    <div className="space-y-2">
                      {careerStats.focusAreas.map((s) => (
                        <div key={s.stat_key} className="drawful-card-coral p-3 flex items-center justify-between gap-3">
                          <div>
                            <div className="font-display text-sm text-[#18181b]">{s.label}</div>
                            <div className="text-[11px] font-mono text-[#52525b]">
                              You <strong className="text-[#b43c2c]">{s.player_display}</strong> vs avg {s.rank_avg_display}
                            </div>
                          </div>
                          <span className="drawful-stamp drawful-stamp-coral text-[10px]">
                            {formatOrdinal(s.percentile)} %ile
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs font-mono text-[#1f7a44]">No major career leaks against {selectedTier} — try benchmarking the next rank tier up!</p>
                  )}
                </section>
              </div>

              {/* Map Pool Breakdown */}
              <section className="drawful-card overflow-hidden">
                <div className="px-5 py-3.5 border-b-2 border-[#18181b] bg-[#f0ece1] flex items-center justify-between">
                  <h3 className="font-display text-lg text-[#18181b]">Map Pool Breakdown</h3>
                  <span className="text-[11px] font-mono text-[#52525b]">
                    {careerStats.mapBreakdown.length} map{careerStats.mapBreakdown.length === 1 ? '' : 's'} played
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#f9f7f2] text-[10px] font-mono font-bold uppercase text-[#52525b] border-b-2 border-[#18181b]/15">
                        <th className="px-4 py-2.5">Map</th>
                        <th className="px-3 py-2.5 text-right">Matches</th>
                        <th className="px-3 py-2.5 text-right">W-L-T</th>
                        <th className="px-3 py-2.5 text-right">Win %</th>
                        <th className="px-3 py-2.5 text-right">Avg Score</th>
                        <th className="px-3 py-2.5 text-right">Avg ADR</th>
                        <th className="px-3 py-2.5 text-right">Avg KAST</th>
                        <th className="px-3 py-2.5 text-right">Avg K/D</th>
                        <th className="px-4 py-2.5 text-right">Avg %ile</th>
                      </tr>
                    </thead>
                    <tbody>
                      {careerStats.mapBreakdown.map((row) => (
                        <tr key={row.map_name} className="border-t border-[#18181b]/12 hover:bg-[#f6f4ee] text-xs font-mono">
                          <td className="px-4 py-3 font-display text-sm text-[#18181b]">
                            {formatMapName(row.map_name)}
                          </td>
                          <td className="px-3 py-3 text-right">{row.matches}</td>
                          <td className="px-3 py-3 text-right text-[#52525b]">
                            {row.wins}-{row.losses}-{row.ties}
                          </td>
                          <td className="px-3 py-3 text-right font-bold text-[#1f7a44]">
                            {row.winRate.toFixed(0)}%
                          </td>
                          <td className="px-3 py-3 text-right">
                            {row.avgTeamScore.toFixed(1)}-{row.avgEnemyScore.toFixed(1)}
                          </td>
                          <td className="px-3 py-3 text-right font-bold text-[#e6007e]">
                            {row.avgAdr.toFixed(1)}
                          </td>
                          <td className="px-3 py-3 text-right">{row.avgKast.toFixed(1)}%</td>
                          <td className="px-3 py-3 text-right">{row.avgKd.toFixed(2)}</td>
                          <td className="px-4 py-3 text-right font-bold">
                            {formatOrdinal(row.avgPercentile)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {/* SUB-TAB 2: RANK BENCHMARKS (with Your Career Avg side-by-side!) */}
      {subTab === 'benchmarks' && (
        <section className="drawful-card overflow-hidden">
          <div className="px-5 py-4 border-b-2 border-[#18181b] flex flex-wrap items-center justify-between gap-3 bg-[#f0ece1]">
            <div>
              <h3 className="font-display text-xl text-[#18181b]">
                Premier Rank Benchmarks — {selectedTier}
              </h3>
              <p className="text-xs font-mono text-[#52525b] mt-0.5">
                Static seed baselines blended with crowd-sourced lobby players, compared side-by-side against your career average.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f9f7f2] text-[10px] font-mono font-bold uppercase tracking-wider text-[#52525b] border-b-2 border-[#18181b]/15">
                  <th className="px-4 py-2.5">Metric</th>
                  <th className="px-3 py-2.5">Category</th>
                  <th className="px-3 py-2.5 text-right">Your Avg</th>
                  <th className="px-3 py-2.5 text-right">p25</th>
                  <th className="px-3 py-2.5 text-right">Rank Avg (p50)</th>
                  <th className="px-3 py-2.5 text-right">p75</th>
                  <th className="px-3 py-2.5 text-right">Win Corr.</th>
                  <th className="px-4 py-2.5 text-right">Samples</th>
                </tr>
              </thead>
              <tbody>
                {benchmarks.map((b) => {
                  const mine = careerByKey[b.stat_key]
                  return (
                    <tr key={b.stat_key} className="border-t border-[#18181b]/12 hover:bg-[#f6f4ee] transition">
                      <td className="px-4 py-3 text-sm font-display text-[#18181b] whitespace-nowrap">
                        {b.label}
                        {!b.higher_is_better && (
                          <span className="ml-1.5 text-[9.5px] font-mono text-[#b43c2c]">
                            (lower is better)
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-[11px] font-mono text-[#52525b]">{b.category}</td>
                      <td className="px-3 py-3 text-xs font-mono font-bold text-right">
                        {mine ? (
                          <span className={mine.status === 'strength' ? 'text-[#1f7a44]' : mine.status === 'focus' ? 'text-[#b43c2c]' : 'text-[#e6007e]'}>
                            {mine.player_display} ({formatOrdinal(mine.percentile)})
                          </span>
                        ) : (
                          <span className="text-[#a1a1aa]">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs font-mono text-right text-[#52525b]">
                        {Number(b.p25).toFixed(1)}
                      </td>
                      <td className="px-3 py-3 text-xs font-mono font-bold text-right text-[#18181b]">
                        {Number(b.mean).toFixed(b.stat_key === 'kd_ratio' ? 2 : 1)}
                      </td>
                      <td className="px-3 py-3 text-xs font-mono font-bold text-right text-[#1f7a44]">
                        {Number(b.p75).toFixed(1)}
                      </td>
                      <td className="px-3 py-3 text-xs font-mono text-right text-[#e6007e] font-bold">
                        {Number(b.win_correlation).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-[11px] font-mono text-right text-[#52525b] whitespace-nowrap">
                        {b.static_sample_count} + <span className="text-[#22864b] font-bold">{b.crowd_sample_count} crowd</span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SUB-TAB 3: LEETIFY LIVE STATS (csstats.gg removed!) */}
      {subTab === 'leetify' && (
        <section className="drawful-card p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-xl text-[#18181b] flex items-center gap-2">
                <Globe className="w-5 h-5 text-[#22864b]" />
                Leetify Live CS2 Stats
              </h3>
              <p className="text-xs font-mono text-[#52525b] mt-0.5">
                Official Leetify Public CS API (<code className="text-[#e6007e] font-bold">api-public.cs-prod.leetify.com</code>) — no csstats clutter.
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
              disabled={busy}
              className="drawful-btn-ink px-4 py-2 font-mono text-xs font-bold uppercase inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Fetch Leetify
            </button>
          </div>

          {leetifyData ? (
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
                  <LeetifyRatingBar label="Aim" value={lr.aim} />
                  <LeetifyRatingBar label="Positioning" value={lr.positioning} />
                  <LeetifyRatingBar label="Utility" value={lr.utility} />
                  <LeetifyRatingBar label="Opening" value={(lr.opening ?? 0) * 100} />
                  <LeetifyRatingBar label="Clutch" value={(lr.clutch ?? 0) * 100} />
                  <LeetifyRatingBar label="CT / T Avg" value={((lr.ct_leetify ?? 0) + (lr.t_leetify ?? 0)) * 50} />
                </div>
              )}

              {leetifyData.recent_matches?.length > 0 && (
                <div className="overflow-x-auto rounded-lg border-2 border-[#18181b]">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#f0ece1] text-[10px] font-mono font-bold uppercase text-[#52525b]">
                        <th className="px-3 py-2">Map</th>
                        <th className="px-3 py-2">Score</th>
                        <th className="px-3 py-2">K/D/A</th>
                        <th className="px-3 py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {leetifyData.recent_matches.slice(0, 10).map((rm, i) => {
                        const dlKey = `prof-lf-${rm.id || i}`
                        const copyUrl = rm.replay_url || rm.match_url || ''
                        const isCopied = copiedKey === dlKey
                        const isBusy = downloadingKey === dlKey
                        return (
                          <tr key={dlKey} className="border-t border-[#18181b]/15 text-xs">
                            <td className="px-3 py-2 font-display text-[#18181b]">
                              {formatMapName(rm.map_name || rm.map || 'Match')}
                            </td>
                            <td className="px-3 py-2 font-mono font-bold text-[#3f3f46]">
                              {rm.outcome} {rm.score_display}
                            </td>
                            <td className="px-3 py-2 font-mono text-[#52525b]">
                              {rm.kda_display || '—'}
                            </td>
                            <td className="px-3 py-2 text-right whitespace-nowrap space-x-1.5">
                              {copyUrl && (
                                <button
                                  type="button"
                                  onClick={() => handleCopy(dlKey, copyUrl)}
                                  className="drawful-btn-paper inline-flex items-center gap-1 px-2 py-1 text-[10px] font-mono font-bold uppercase cursor-pointer"
                                >
                                  {isCopied ? <Check className="w-3 h-3 text-[#22864b]" /> : <Copy className="w-3 h-3" />}
                                  {isCopied ? 'Copied' : 'Copy'}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onDownloadLeetifyMatch && onDownloadLeetifyMatch(rm, dlKey)}
                                className="drawful-btn-ink inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono font-bold uppercase cursor-pointer"
                              >
                                {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                                {rm.replay_url ? 'Download' : 'Leetify'}
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-lg border-2 border-dashed border-[#18181b]/25 bg-[#f9f7f2] py-8 text-center text-xs font-mono text-[#52525b]">
              Enter your SteamID64 and free Leetify API key above, then click <strong>Fetch Leetify</strong>.
            </div>
          )}
        </section>
      )}
    </div>
  )
}
