import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  Crosshair,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Upload,
  User,
} from 'lucide-react'
import { api, formatMapName, formatShortDate, isBrowserMode, ordinalSuffix } from './api'
import CoachingCards from './components/CoachingCards'
import DemoUploadModal from './components/DemoUploadModal'
import EmptyMatchUpload from './components/EmptyMatchUpload'
import MatchDetailsTabs from './components/MatchDetailsTabs'
import MatchSidebar from './components/MatchSidebar'
import ProfileOnboarding from './components/ProfileOnboarding'
import RadarComparisonChart from './components/RadarComparisonChart'
import TrendLineChart from './components/TrendLineChart'

const RESULT_BADGE = {
  WIN: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  LOSS: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  TIE: 'bg-slate-600/25 text-slate-300 border-slate-500/35',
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
      <div className="min-h-screen bg-[#0a0e17] text-slate-300 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
        <span className="text-xs font-medium">Loading CS2 Replay Coach...</span>
      </div>
    )
  }

  if (!loading && error && profiles.length === 0) {
    return (
      <div className="min-h-screen bg-[#0a0e17] text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl border border-rose-500/40 bg-[#111827] p-6 text-center space-y-4">
          <p className="text-sm font-semibold text-rose-300">{error}</p>
          <button
            type="button"
            onClick={() => bootstrap()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer"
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
    <div className="min-h-screen bg-[#0a0e17] text-slate-100 flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 h-[61px] border-b border-slate-800/80 bg-[#0d1320]/90 backdrop-blur px-4 lg:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center shrink-0">
            <Crosshair className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold tracking-tight text-slate-100 truncate">
              CS2 Replay Coach
            </h1>
            <p className="text-[10px] text-slate-400 flex items-center gap-1.5">
              <ShieldCheck className={`w-3 h-3 ${parserReady ? 'text-emerald-400' : 'text-amber-400'}`} />
              <span>
                {parserReady
                  ? browserMode
                    ? 'Browser WASM parser ready'
                    : 'demoparser2 ready'
                  : 'parser unavailable'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {matches.length > 0 && (
            <div className="hidden md:flex items-center gap-2">
              <label htmlFor="rank-tier-select" className="text-[11px] font-medium text-slate-400 whitespace-nowrap">
                Compare vs
              </label>
              <select
                id="rank-tier-select"
                value={compareTier}
                onChange={(e) => handleChangeTier(e.target.value)}
                className="rounded-lg bg-[#111827] border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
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
              className="inline-flex items-center gap-2 rounded-lg bg-[#111827] hover:bg-slate-800/80 border border-slate-700/80 px-2.5 py-1.5 text-xs transition cursor-pointer"
              data-testid="profile-menu-button"
            >
              <User className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="font-semibold text-slate-100 max-w-[110px] truncate">
                {activeProfile.display_name}
              </span>
              <span className="hidden sm:inline text-[10px] text-slate-400 border-l border-slate-700 pl-2">
                {activeProfile.rank_tier}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {profileMenuOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-xl bg-[#111827] border border-slate-700/90 shadow-2xl overflow-hidden z-40">
                <div className="px-3 py-2 border-b border-slate-800 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Player Profiles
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
                          <div className="font-semibold truncate">{p.display_name}</div>
                          <div className="text-[10px] text-slate-400 truncate">{p.rank_tier}</div>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          {p.match_count} {p.match_count === 1 ? 'demo' : 'demos'}
                        </span>
                      </button>
                    )
                  })}
                </div>
                <div className="border-t border-slate-800 p-1.5 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => { setProfileMenuOpen(false); setProfileModal('edit') }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-slate-200 hover:bg-slate-800 transition cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5 text-slate-400" />
                    Edit Active Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => { setProfileMenuOpen(false); setProfileModal('create') }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-cyan-300 hover:bg-slate-800 transition cursor-pointer"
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
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-3 py-1.5 text-xs font-bold text-slate-950 transition cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload .dem
          </button>
        </div>
      </header>

      {/* Main Layout */}
      <div className="flex-1 flex flex-col lg:flex-row min-w-0">
        <MatchSidebar
          matches={matches}
          selectedId={selectedMatchId}
          onSelect={handleSelectMatch}
          onDelete={handleDeleteMatch}
          onOpenUpload={() => setUploadState({ open: true, tab: 'upload' })}
        />

        <main className="flex-1 min-w-0 p-4 lg:p-6 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 flex items-center justify-between gap-4">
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

          {matches.length === 0 ? (
            <EmptyMatchUpload
              profile={activeProfile}
              rankTiers={rankTiers}
              onUploaded={handleUploaded}
              onOpenWatcher={() => setUploadState({ open: true, tab: 'watcher' })}
            />
          ) : matchDetail && insights ? (
            <>
              {/* Mobile Rank Tier Selector */}
              <div className="md:hidden flex items-center justify-between gap-2 bg-[#111827] border border-slate-800 rounded-xl px-3 py-2">
                <span className="text-xs text-slate-400">Compare vs</span>
                <select
                  value={compareTier}
                  onChange={(e) => handleChangeTier(e.target.value)}
                  className="rounded-lg bg-[#0d1320] border border-slate-700 px-2.5 py-1 text-xs text-slate-100"
                >
                  {rankTiers.map((tier) => (
                    <option key={tier} value={tier}>
                      {tier}
                    </option>
                  ))}
                </select>
              </div>

              {/* Match Header Summary */}
              <section className="rounded-2xl bg-[#111827] border border-slate-800/80 p-5 relative overflow-hidden">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-2xl font-extrabold tracking-tight text-slate-100">
                        {formatMapName(matchDetail.map_name)}
                      </h2>
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full border uppercase ${
                          RESULT_BADGE[matchDetail.result] || RESULT_BADGE.TIE
                        }`}
                      >
                        {matchDetail.result} {matchDetail.score_team} – {matchDetail.score_enemy}
                      </span>
                      <span className="text-xs font-mono text-slate-400 bg-slate-800/70 border border-slate-700/70 px-2 py-0.5 rounded-md">
                        {matchDetail.total_rounds} rounds
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
                      {insights.summary}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 pt-0.5">
                      <span>Player: <strong className="text-slate-200">{matchDetail.focus_player_name}</strong></span>
                      <span>Played: <strong className="text-slate-200">{formatShortDate(matchDetail.played_at)}</strong></span>
                      <span>Match Rank: <strong className="text-slate-200">{matchDetail.rank_tier}</strong></span>
                      <span>
                        Benchmarks: <strong className="text-emerald-300">{insights.total_benchmark_samples}</strong> samples
                        ({insights.crowd_sample_count} crowd-sourced)
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    {panelLoading && <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />}
                    <div className="grid grid-cols-3 gap-2.5 text-center font-mono">
                      <div className="rounded-xl bg-[#0d1320] border border-slate-800 px-3 py-2">
                        <div className="text-[10px] text-slate-400 uppercase font-sans">K/D/A</div>
                        <div className="text-sm font-bold text-slate-100 mt-0.5">
                          {matchDetail.kills}/{matchDetail.deaths}/{matchDetail.assists}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#0d1320] border border-slate-800 px-3 py-2">
                        <div className="text-[10px] text-slate-400 uppercase font-sans">ADR</div>
                        <div className="text-sm font-bold text-cyan-300 mt-0.5">
                          {matchDetail.adr.toFixed(1)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#0d1320] border border-slate-800 px-3 py-2">
                        <div className="text-[10px] text-slate-400 uppercase font-sans">Overall</div>
                        <div className="text-sm font-bold text-emerald-300 mt-0.5">
                          {insights.overall_percentile.toFixed(0)}<span className="text-[10px] font-normal text-slate-400">{ordinalSuffix(insights.overall_percentile)}</span>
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

              {/* Coaching Cards */}
              <CoachingCards
                strengths={insights.strengths}
                focusAreas={insights.focus_areas}
              />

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
