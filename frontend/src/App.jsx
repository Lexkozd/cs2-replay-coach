import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  Crosshair,
  Gauge,
  Globe,
  LayoutGrid,
  List,
  Loader2,
  Map as MapIcon,
  Pencil,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
  User,
} from 'lucide-react'
import { api, formatMapName, formatOrdinal, formatShortDate, isBrowserMode, ordinalSuffix } from './api'
import CoachingCards from './components/CoachingCards'
import DemoUploadModal from './components/DemoUploadModal'
import EmptyMatchUpload from './components/EmptyMatchUpload'
import ExternalStatsView from './components/ExternalStatsView'
import MatchDetailsTabs from './components/MatchDetailsTabs'
import MatchSidebar from './components/MatchSidebar'
import ProfileOnboarding from './components/ProfileOnboarding'
import RadarComparisonChart from './components/RadarComparisonChart'
import Replay2DViewer from './components/Replay2DViewer'
import SettingsView from './components/SettingsView'
import TrendLineChart from './components/TrendLineChart'

const RESULT_BADGE = {
  WIN: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/50',
  LOSS: 'bg-rose-500/15 text-rose-300 border-rose-400/50',
  TIE: 'bg-slate-600/25 text-slate-300 border-slate-500/45',
}

const NAV_TABS = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
  { key: 'replay', label: '2D Replay', icon: MapIcon },
  { key: 'external', label: 'External Stats', icon: Globe },
  { key: 'matches', label: 'Matches', icon: List },
  { key: 'benchmarks', label: 'Benchmarks', icon: Gauge },
  { key: 'settings', label: 'Settings', icon: Settings },
]

function BenchmarksView({ rankTiers, selectedTier, onChangeTier }) {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    api.getBenchmarks(selectedTier)
      .then((data) => setRows(Array.isArray(data) ? data : []))
      .catch(() => setRows([]))
      .finally(() => setLoading(false))
  }, [selectedTier])

  return (
    <section className="hud-panel overflow-hidden">
      <div className="px-5 py-4 border-b border-cyan-500/20 flex flex-wrap items-center justify-between gap-3 bg-[#08101c]/70">
        <div>
          <h2 className="font-display text-lg font-bold uppercase tracking-[0.08em] text-slate-100">
            Premier Rank Benchmarks
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Static seed baselines blended with crowd-sourced lobby players from your uploaded <code className="text-cyan-300">.dem</code> matches.
          </p>
        </div>

        <select
          value={selectedTier}
          onChange={(e) => onChangeTier(e.target.value)}
          className="rounded-lg bg-[#070d16] border border-cyan-500/35 px-3 py-1.5 text-xs font-mono text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
        >
          {rankTiers.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="py-12 flex items-center justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#08101c]/90 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                <th className="px-4 py-2.5">Metric</th>
                <th className="px-3 py-2.5">Category</th>
                <th className="px-3 py-2.5 text-right">Win Corr.</th>
                <th className="px-3 py-2.5 text-right">p25</th>
                <th className="px-3 py-2.5 text-right">Avg (p50)</th>
                <th className="px-3 py-2.5 text-right">p75</th>
                <th className="px-4 py-2.5 text-right">Samples</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.stat_key} className="border-t border-cyan-500/12 hover:bg-cyan-500/5 transition">
                  <td className="px-4 py-3 text-xs font-display font-bold uppercase tracking-wide text-slate-100 whitespace-nowrap">
                    {b.label}
                    {!b.higher_is_better && (
                      <span className="ml-1.5 text-[9px] font-mono font-normal lowercase text-orange-300/80">
                        (lower is better)
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-[11px] text-slate-400">{b.category}</td>
                  <td className="px-3 py-3 text-xs font-mono text-right text-cyan-300">
                    {Number(b.win_correlation).toFixed(2)}
                  </td>
                  <td className="px-3 py-3 text-xs font-mono text-right text-slate-400">
                    {Number(b.p25).toFixed(1)}
                  </td>
                  <td className="px-3 py-3 text-xs font-mono font-bold text-right text-slate-100">
                    {Number(b.mean).toFixed(b.stat_key === 'kd_ratio' ? 2 : 1)}
                  </td>
                  <td className="px-3 py-3 text-xs font-mono text-right text-emerald-300">
                    {Number(b.p75).toFixed(1)}
                  </td>
                  <td className="px-4 py-3 text-[11px] font-mono text-right text-slate-400 whitespace-nowrap">
                    {b.static_sample_count} + <span className="text-cyan-300">{b.crowd_sample_count} crowd</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function MatchesTableView({ matches, selectedId, onSelect, onDelete, onOpenUpload }) {
  return (
    <section className="hud-panel overflow-hidden">
      <div className="px-5 py-4 border-b border-cyan-500/20 flex flex-wrap items-center justify-between gap-3 bg-[#08101c]/70">
        <div>
          <h2 className="font-display text-lg font-bold uppercase tracking-[0.08em] text-slate-100">
            Uploaded Matches
          </h2>
          <p className="text-xs font-mono text-slate-400 mt-0.5 uppercase">
            [ {matches.length} {matches.length === 1 ? 'DEMO' : 'DEMOS'} LOGGED ]
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenUpload}
          className="hud-btn-orange inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Upload .dem
        </button>
      </div>

      {matches.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-400">
          No demos uploaded for this profile yet.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#08101c]/90 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                <th className="px-4 py-2.5">Map</th>
                <th className="px-3 py-2.5">Result</th>
                <th className="px-3 py-2.5">Rank Tier</th>
                <th className="px-3 py-2.5 text-right">K/D/A</th>
                <th className="px-3 py-2.5 text-right">ADR</th>
                <th className="px-3 py-2.5 text-right">KAST</th>
                <th className="px-3 py-2.5 text-right">Overall</th>
                <th className="px-3 py-2.5 text-right">Played</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {matches.map((m) => (
                <tr
                  key={m.id}
                  onClick={() => onSelect(m.id)}
                  className={`border-t border-cyan-500/12 cursor-pointer transition ${
                    m.id === selectedId ? 'bg-cyan-500/12' : 'hover:bg-cyan-500/5'
                  }`}
                >
                  <td className="px-4 py-3 font-display font-bold uppercase text-sm text-slate-100">
                    {formatMapName(m.map_name)}
                  </td>
                  <td className="px-3 py-3">
                    <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border uppercase ${RESULT_BADGE[m.result] || RESULT_BADGE.TIE}`}>
                      {m.result} {m.score_team}-{m.score_enemy}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-xs text-slate-300 whitespace-nowrap">{m.rank_tier}</td>
                  <td className="px-3 py-3 text-xs font-mono text-right text-slate-200">
                    {m.kills}/{m.deaths}/{m.assists}
                  </td>
                  <td className="px-3 py-3 text-xs font-mono font-semibold text-right text-cyan-300">
                    {m.adr.toFixed(1)}
                  </td>
                  <td className="px-3 py-3 text-xs font-mono text-right text-slate-200">
                    {m.kast_pct.toFixed(1)}%
                  </td>
                  <td className="px-3 py-3 text-xs font-display font-bold text-right text-orange-400">
                    {formatOrdinal(m.overall_percentile)}
                  </td>
                  <td className="px-3 py-3 text-[11px] font-mono text-right text-slate-400">
                    {formatShortDate(m.played_at)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        onDelete(m.id)
                      }}
                      className="p-1.5 rounded hover:bg-rose-500/20 text-slate-500 hover:text-rose-300 transition cursor-pointer"
                      aria-label="Delete match"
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
  )
}

export default function App() {
  const [rankTiers, setRankTiers] = useState([
    '0-5k (Grey)',
    '5k-10k (Light Blue)',
    '10k-15k (Blue)',
    '15k-20k (Purple)',
    '20k+ (Pink/Red)',
  ])
  const [parserReady, setParserReady] = useState(true)
  const [browserMode, setBrowserMode] = useState(isBrowserMode())
  const [activeNav, setActiveNav] = useState('dashboard')
  const [profiles, setProfiles] = useState([])
  const [activeProfileId, setActiveProfileId] = useState(null)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [profileModal, setProfileModal] = useState(null) // null | 'create' | 'edit'
  const profileMenuRef = useRef(null)

  const [matches, setMatches] = useState([])
  const [selectedMatchId, setSelectedMatchId] = useState(null)
  const [compareTier, setCompareTier] = useState('10k-15k (Blue)')
  const [matchDetail, setMatchDetail] = useState(null)
  const [insights, setInsights] = useState(null)
  const [trends, setTrends] = useState(null)
  const [loading, setLoading] = useState(true)
  const [panelLoading, setPanelLoading] = useState(false)
  const [error, setError] = useState('')
  const [uploadState, setUploadState] = useState({ open: false, tab: 'upload' })

  const activeProfile = profiles.find((p) => p.id === activeProfileId) || null

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setProfileMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const loadMatchData = useCallback(async (profileId, matchId, tierOverride) => {
    if (!matchId) {
      setMatchDetail(null)
      setInsights(null)
      return
    }
    setPanelLoading(true)
    setError('')
    try {
      const [detail, ins, tr] = await Promise.all([
        api.getMatch(matchId),
        api.getMatchInsights(matchId, tierOverride || undefined),
        api.getTrends(profileId, tierOverride || undefined),
      ])
      setMatchDetail(detail)
      setInsights(ins)
      setTrends(tr)
    } catch (err) {
      setError(err.message || 'Failed to load match insights.')
    } finally {
      setPanelLoading(false)
    }
  }, [])

  const loadProfileWorkspace = useCallback(async (profile, preferredMatchId = null) => {
    if (!profile) {
      setMatches([])
      setSelectedMatchId(null)
      setMatchDetail(null)
      setInsights(null)
      setTrends(null)
      return
    }
    const tier = profile.rank_tier || '10k-15k (Blue)'
    setCompareTier(tier)
    const matchList = await api.getMatches(profile.id)
    setMatches(matchList)

    const nextId =
      preferredMatchId && matchList.some((m) => m.id === preferredMatchId)
        ? preferredMatchId
        : matchList[0]?.id || null
    setSelectedMatchId(nextId)
    if (nextId) {
      const targetMatch = matchList.find((m) => m.id === nextId)
      const nextTier = targetMatch?.rank_tier || tier
      setCompareTier(nextTier)
      await loadMatchData(profile.id, nextId, nextTier)
    } else {
      setMatchDetail(null)
      setInsights(null)
      setTrends(null)
    }
  }, [loadMatchData])

  const bootstrap = useCallback(async (preferredProfileId = null, preferredMatchId = null) => {
    setLoading(true)
    setError('')
    try {
      const [health, profileList] = await Promise.all([
        api.getHealth(),
        api.getProfiles(),
      ])
      if (health.rank_tiers?.length) setRankTiers(health.rank_tiers)
      setParserReady(Boolean(health.demoparser2_available))
      setBrowserMode(health.parser_engine === 'browser-wasm' || isBrowserMode())
      setProfiles(profileList)

      const storedId = Number(localStorage.getItem('cs2_active_profile_id'))
      const chosen =
        profileList.find((p) => p.id === preferredProfileId) ||
        profileList.find((p) => p.id === storedId) ||
        profileList[0] ||
        null

      setActiveProfileId(chosen?.id || null)
      if (chosen) {
        localStorage.setItem('cs2_active_profile_id', String(chosen.id))
        await loadProfileWorkspace(chosen, preferredMatchId)
      } else {
        localStorage.removeItem('cs2_active_profile_id')
        await loadProfileWorkspace(null)
      }
    } catch (err) {
      setError(err.message || 'Could not reach backend API on port 8000.')
    } finally {
      setLoading(false)
    }
  }, [loadProfileWorkspace])

  useEffect(() => {
    bootstrap()
  }, [bootstrap])

  const handleCreateProfile = async (payload) => {
    const created = await api.createProfile(payload)
    setProfileModal(null)
    setProfileMenuOpen(false)
    await bootstrap(created.id, null)
  }

  const handleUpdateProfile = async (payload) => {
    if (!activeProfile) return
    const updated = await api.updateProfile(activeProfile.id, payload)
    setProfileModal(null)
    setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
    setCompareTier(updated.rank_tier)
    if (selectedMatchId) {
      await loadMatchData(updated.id, selectedMatchId, updated.rank_tier)
    }
  }

  const handleDeleteProfile = async (profileId) => {
    await api.deleteProfile(profileId)
    setProfileModal(null)
    setProfileMenuOpen(false)
    await bootstrap(null, null)
  }

  const handleSwitchProfile = async (profile) => {
    setProfileMenuOpen(false)
    setActiveProfileId(profile.id)
    localStorage.setItem('cs2_active_profile_id', String(profile.id))
    setPanelLoading(true)
    try {
      await loadProfileWorkspace(profile)
    } catch (err) {
      setError(err.message || 'Failed to switch profile.')
    } finally {
      setPanelLoading(false)
    }
  }

  const handleSelectMatch = async (matchId) => {
    if (!activeProfile) return
    setSelectedMatchId(matchId)
    if (activeNav === 'matches') setActiveNav('dashboard')
    const match = matches.find((m) => m.id === matchId)
    const tier = compareTier || match?.rank_tier || activeProfile.rank_tier
    await loadMatchData(activeProfile.id, matchId, tier)
  }

  const handleChangeTier = async (newTier) => {
    setCompareTier(newTier)
    if (activeProfile && selectedMatchId) {
      await loadMatchData(activeProfile.id, selectedMatchId, newTier)
    }
  }

  const handleUploaded = async (result) => {
    if (!activeProfile) return
    const profileList = await api.getProfiles()
    setProfiles(profileList)
    setActiveNav('dashboard')
    if (result?.match?.id) {
      const nextTier = result.match.rank_tier || compareTier
      setCompareTier(nextTier)
      const matchList = await api.getMatches(activeProfile.id)
      setMatches(matchList)
      setSelectedMatchId(result.match.id)
      await loadMatchData(activeProfile.id, result.match.id, nextTier)
    } else {
      await loadProfileWorkspace(activeProfile, selectedMatchId)
    }
  }

  const handleDeleteMatch = async (matchId) => {
    if (!activeProfile) return
    try {
      await api.deleteMatch(matchId)
      const [matchList, profileList] = await Promise.all([
        api.getMatches(activeProfile.id),
        api.getProfiles(),
      ])
      setProfiles(profileList)
      setMatches(matchList)
      if (matchId === selectedMatchId) {
        const fallback = matchList[0] || null
        setSelectedMatchId(fallback?.id || null)
        if (fallback) {
          await loadMatchData(activeProfile.id, fallback.id, compareTier || fallback.rank_tier)
        } else {
          setMatchDetail(null)
          setInsights(null)
          setTrends(null)
        }
      } else if (selectedMatchId) {
        const tr = await api.getTrends(activeProfile.id, compareTier)
        setTrends(tr)
      }
    } catch (err) {
      setError(err.message || 'Failed to delete match.')
    }
  }

  if (loading) {
    return (
      <div className="hud-bg min-h-screen text-slate-300 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
        <span className="text-xs font-mono uppercase tracking-wider">Initializing CS2 Tactical HUD...</span>
      </div>
    )
  }

  if (!loading && error && profiles.length === 0) {
    return (
      <div className="hud-bg min-h-screen text-slate-100 flex items-center justify-center p-4">
        <div className="hud-panel max-w-md w-full p-6 text-center space-y-4">
          <p className="text-sm font-semibold text-rose-300">{error}</p>
          <button
            type="button"
            onClick={() => bootstrap()}
            className="hud-btn-cyan inline-flex items-center gap-1.5 rounded-lg px-4 py-2 font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry Connection
          </button>
        </div>
      </div>
    )
  }

  // First-run onboarding when no profile exists
  if (profiles.length === 0 || !activeProfile) {
    return (
      <ProfileOnboarding
        mode="onboarding"
        rankTiers={rankTiers}
        parserReady={parserReady}
        browserMode={browserMode}
        onSubmit={handleCreateProfile}
      />
    )
  }

  return (
    <div className="hud-bg min-h-screen text-slate-100 flex flex-col">
      {/* Tactical Top HUD Navbar */}
      <header className="sticky top-0 z-30 h-[66px] border-b border-cyan-500/25 bg-[#070d16]/92 backdrop-blur-md px-4 lg:px-5 flex items-center justify-between gap-3">
        {/* Left: Brand */}
        <div className="flex items-center gap-3 min-w-0 shrink-0">
          <div className="w-9 h-9 rounded-lg bg-cyan-500/15 border border-cyan-400/55 flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(34,211,238,0.22)]">
            <Crosshair className="w-5 h-5 text-cyan-300" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-base font-bold uppercase tracking-[0.08em] text-cyan-200 leading-tight truncate">
              CS2 Replay Coach
            </h1>
            <p className="text-[9.5px] font-mono uppercase tracking-[0.12em] text-slate-400 truncate">
              // {parserReady ? (browserMode ? 'Browser WASM Ready' : 'demoparser2 Ready') : 'Parser Unavailable'}
            </p>
          </div>
        </div>

        {/* Center: Primary Navigation Tabs */}
        <nav className="hidden xl:flex items-center gap-1 h-full" aria-label="Primary">
          {NAV_TABS.map(({ key, label, icon: Icon }) => {
            const active = activeNav === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveNav(key)}
                className={`h-full px-4 inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-[0.1em] border-b-2 transition cursor-pointer ${
                  active
                    ? 'border-cyan-400 text-cyan-200 bg-cyan-500/10'
                    : 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/[0.02]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            )
          })}
        </nav>

        {/* Right: Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {matches.length > 0 && activeNav !== 'benchmarks' && activeNav !== 'settings' && activeNav !== 'external' && (
            <div className="hidden md:flex items-center gap-1.5">
              <label htmlFor="rank-tier-select" className="text-[10px] font-mono uppercase tracking-wider text-slate-400 whitespace-nowrap">
                Compare vs
              </label>
              <select
                id="rank-tier-select"
                value={compareTier}
                onChange={(e) => handleChangeTier(e.target.value)}
                className="rounded-lg bg-[#0b1320] border border-cyan-500/35 px-2.5 py-1.5 text-xs font-medium text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
              >
                {rankTiers.map((tier) => (
                  <option key={tier} value={tier}>
                    {tier}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Profile Switcher Dropdown */}
          <div className="relative" ref={profileMenuRef}>
            <button
              type="button"
              onClick={() => setProfileMenuOpen((v) => !v)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0b1320] hover:bg-[#101c30] border border-cyan-500/35 px-2.5 py-1.5 text-xs transition cursor-pointer"
              data-testid="profile-menu-button"
            >
              <User className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="font-mono text-[10px] uppercase text-slate-400 hidden sm:inline">Player:</span>
              <span className="font-display font-bold text-slate-100 max-w-[100px] truncate">
                {activeProfile.display_name}
              </span>
              <span className="hidden lg:inline text-[10px] font-mono text-slate-400 border-l border-cyan-500/20 pl-2">
                {activeProfile.rank_tier}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {profileMenuOpen && (
              <div className="absolute right-0 mt-2 w-64 rounded-xl bg-[#0b1320] border border-cyan-500/45 shadow-[0_12px_36px_rgba(0,0,0,0.65)] overflow-hidden z-50">
                <div className="px-3 py-2 border-b border-cyan-500/20 text-[10px] font-mono font-semibold uppercase tracking-wider text-cyan-300/80">
                  [ Player Profiles ]
                </div>
                <div className="max-h-48 overflow-y-auto py-1">
                  {profiles.map((p) => {
                    const isActive = p.id === activeProfile.id
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSwitchProfile(p)}
                        className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                          isActive
                            ? 'bg-cyan-500/15 text-cyan-200'
                            : 'text-slate-200 hover:bg-slate-800/70'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-display font-bold truncate">{p.display_name}</div>
                          <div className="text-[10px] font-mono text-slate-400 truncate">{p.rank_tier}</div>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          {p.match_count} {p.match_count === 1 ? 'demo' : 'demos'}
                        </span>
                      </button>
                    )
                  })}
                </div>
                <div className="border-t border-cyan-500/20 p-1.5 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => { setProfileMenuOpen(false); setActiveNav('settings') }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-slate-200 hover:bg-cyan-500/10 transition cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5 text-cyan-400" />
                    Settings &amp; Steam Sync
                  </button>
                  <button
                    type="button"
                    onClick={() => { setProfileMenuOpen(false); setProfileModal('edit') }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-slate-200 hover:bg-cyan-500/10 transition cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5 text-slate-400" />
                    Quick Edit Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => { setProfileMenuOpen(false); setProfileModal('create') }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-cyan-300 hover:bg-cyan-500/10 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Profile
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setUploadState({ open: true, tab: 'upload' })}
            className="hud-btn-orange inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Upload .dem</span>
            <span className="sm:hidden">.dem</span>
          </button>
        </div>
      </header>

      {/* Compact sub-nav on <xl screens */}
      <div className="xl:hidden flex items-center gap-1 px-4 py-1.5 border-b border-cyan-500/15 bg-[#080f1a]/90 overflow-x-auto">
        {NAV_TABS.map(({ key, label, icon: Icon }) => {
          const active = activeNav === key
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveNav(key)}
              className={`px-3 py-1.5 rounded inline-flex items-center gap-1.5 font-display text-[11px] font-bold uppercase tracking-wider shrink-0 transition cursor-pointer ${
                active
                  ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-400/50'
                  : 'text-slate-400 border border-transparent hover:text-slate-200'
              }`}
            >
              <Icon className="w-3 h-3" />
              {label}
            </button>
          )
        })}
      </div>

      {/* Main Layout */}
      <div className="flex-1 flex flex-col lg:flex-row min-w-0">
        <MatchSidebar
          matches={matches}
          selectedId={selectedMatchId}
          onSelect={handleSelectMatch}
          onDelete={handleDeleteMatch}
          onOpenUpload={() => setUploadState({ open: true, tab: 'upload' })}
        />

        <main className="flex-1 min-w-0 p-4 lg:p-5 space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-500/50 bg-rose-950/40 px-4 py-3 text-xs text-rose-200 flex items-center justify-between gap-4">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => bootstrap(activeProfile.id, selectedMatchId)}
                className="inline-flex items-center gap-1 text-rose-300 hover:text-white font-semibold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry
              </button>
            </div>
          )}

          {activeNav === 'benchmarks' ? (
            <BenchmarksView
              rankTiers={rankTiers}
              selectedTier={compareTier}
              onChangeTier={handleChangeTier}
            />
          ) : activeNav === 'settings' ? (
            <SettingsView
              profile={activeProfile}
              rankTiers={rankTiers}
              onProfileUpdated={(updated) =>
                setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
              }
              onDeleteProfile={handleDeleteProfile}
              onMatchImported={handleUploaded}
              onOpenUpload={() => setUploadState({ open: true, tab: 'upload' })}
              onOpenWatcher={() => setUploadState({ open: true, tab: 'watcher' })}
              onOpenExternalStats={() => setActiveNav('external')}
            />
          ) : activeNav === 'external' ? (
            <ExternalStatsView
              profile={activeProfile}
              onProfileUpdated={(updated) =>
                setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
              }
              onOpenSettings={() => setActiveNav('settings')}
            />
          ) : activeNav === 'matches' ? (
            <MatchesTableView
              matches={matches}
              selectedId={selectedMatchId}
              onSelect={handleSelectMatch}
              onDelete={handleDeleteMatch}
              onOpenUpload={() => setUploadState({ open: true, tab: 'upload' })}
            />
          ) : matches.length === 0 ? (
            <EmptyMatchUpload
              profile={activeProfile}
              rankTiers={rankTiers}
              onUploaded={handleUploaded}
              onOpenWatcher={() => setUploadState({ open: true, tab: 'watcher' })}
            />
          ) : activeNav === 'replay' ? (
            <Replay2DViewer
              matchDetail={matchDetail}
              onOpenUpload={() => setUploadState({ open: true, tab: 'upload' })}
            />
          ) : matchDetail && insights ? (
            <>
              {/* Mobile Rank Tier Selector */}
              <div className="md:hidden flex items-center justify-between gap-2 hud-panel px-3 py-2">
                <span className="text-[11px] font-mono uppercase text-slate-400">Compare vs</span>
                <select
                  value={compareTier}
                  onChange={(e) => handleChangeTier(e.target.value)}
                  className="rounded-lg bg-[#070d16] border border-cyan-500/35 px-2.5 py-1 text-xs text-slate-100"
                >
                  {rankTiers.map((tier) => (
                    <option key={tier} value={tier}>
                      {tier}
                    </option>
                  ))}
                </select>
              </div>

              {/* Match Hero HUD Panel */}
              <section className="hud-panel p-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="font-display text-3xl font-bold uppercase tracking-[0.06em] text-slate-100 leading-none">
                        {formatMapName(matchDetail.map_name)}
                      </h2>
                      <span
                        className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded border uppercase tracking-wider ${
                          RESULT_BADGE[matchDetail.result] || RESULT_BADGE.TIE
                        }`}
                      >
                        {matchDetail.result} {matchDetail.score_team}-{matchDetail.score_enemy}
                      </span>
                      <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-orange-300 bg-orange-950/50 border border-orange-500/45 px-2.5 py-0.5 rounded">
                        {matchDetail.total_rounds} Rounds
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
                      {insights.summary}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10.5px] font-mono">
                      <span className="px-2 py-0.5 rounded bg-[#070d16] border border-cyan-500/20 text-slate-400">
                        Player: <strong className="text-slate-100">{matchDetail.focus_player_name}</strong>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#070d16] border border-cyan-500/20 text-slate-400">
                        Played: <strong className="text-slate-100">{formatShortDate(matchDetail.played_at)}</strong>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#070d16] border border-cyan-500/20 text-slate-400">
                        Rank: <strong className="text-slate-100">{matchDetail.rank_tier}</strong>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#070d16] border border-cyan-500/20 text-slate-400">
                        Benchmarks: <strong className="text-cyan-300">{insights.total_benchmark_samples}</strong> ({insights.crowd_sample_count} crowd)
                      </span>
                    </div>
                  </div>

                  {/* 3 Tactical KPI Boxes */}
                  <div className="flex items-center gap-3 shrink-0">
                    {panelLoading && <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />}
                    <div className="grid grid-cols-3 gap-2.5 text-center">
                      <div className="hud-card-cyan rounded-lg px-3.5 py-2.5 min-w-[96px]">
                        <div className="text-[9.5px] font-mono uppercase tracking-wider text-slate-400">
                          [ K/D/A ]
                        </div>
                        <div className="font-display text-xl font-bold text-slate-100 mt-1">
                          {matchDetail.kills}/{matchDetail.deaths}/{matchDetail.assists}
                        </div>
                      </div>
                      <div className="hud-card-cyan rounded-lg px-3.5 py-2.5 min-w-[88px]">
                        <div className="text-[9.5px] font-mono uppercase tracking-wider text-slate-400">
                          [ ADR ]
                        </div>
                        <div className="font-display text-xl font-bold text-cyan-300 mt-1">
                          {matchDetail.adr.toFixed(1)}
                        </div>
                      </div>
                      <div className="hud-card-orange rounded-lg px-3.5 py-2.5 min-w-[96px]">
                        <div className="text-[9.5px] font-mono uppercase tracking-wider text-orange-200/80">
                          [ Overall ]
                        </div>
                        <div className="font-display text-xl font-bold text-orange-400 mt-1 leading-none">
                          {insights.overall_percentile.toFixed(0)}
                          <span className="text-xs font-mono font-normal ml-0.5">
                            {ordinalSuffix(insights.overall_percentile)}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full rounded-[1px] bg-orange-950/70 overflow-hidden">
                          <div
                            className="h-full bg-orange-500 shadow-[0_0_8px_rgba(249,115,22,0.65)]"
                            style={{ width: `${Math.max(5, Math.min(99, insights.overall_percentile))}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Charts Row */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <RadarComparisonChart
                  stats={insights.stats}
                  comparedRankTier={insights.compared_rank_tier}
                />
                <TrendLineChart
                  trends={trends}
                  selectedMatchId={selectedMatchId}
                  onSelectMatch={handleSelectMatch}
                />
              </div>

              {/* Coaching Cards (shown on Dashboard) */}
              {activeNav === 'dashboard' && (
                <CoachingCards
                  strengths={insights.strengths}
                  focusAreas={insights.focus_areas}
                />
              )}

              {/* Stat Breakdown + 10-Player Scoreboard */}
              <MatchDetailsTabs insights={insights} matchDetail={matchDetail} />
            </>
          ) : (
            <div className="h-[40vh] flex items-center justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
            </div>
          )}
        </main>
      </div>

      <DemoUploadModal
        open={uploadState.open}
        initialTab={uploadState.tab}
        profile={activeProfile}
        rankTiers={rankTiers}
        defaultRankTier={compareTier || activeProfile.rank_tier}
        onClose={() => setUploadState({ open: false, tab: 'upload' })}
        onUploaded={handleUploaded}
      />

      {profileModal === 'create' && (
        <ProfileOnboarding
          mode="create"
          rankTiers={rankTiers}
          onSubmit={handleCreateProfile}
          onCancel={() => setProfileModal(null)}
        />
      )}

      {profileModal === 'edit' && (
        <ProfileOnboarding
          mode="edit"
          rankTiers={rankTiers}
          initialProfile={activeProfile}
          onSubmit={handleUpdateProfile}
          onCancel={() => setProfileModal(null)}
          onDelete={handleDeleteProfile}
        />
      )}
    </div>
  )
}
