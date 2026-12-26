import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  Download,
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
  Upload,
  User,
} from 'lucide-react'
import {
  api,
  formatMapName,
  formatOrdinal,
  formatShortDate,
  getCustomBackendUrl,
  isBrowserMode,
  ordinalSuffix,
} from './api'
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

const CROSSHAIR_URL = `${import.meta.env.BASE_URL}assets/drawful/doodle-crosshair.png`

const RESULT_BADGE = {
  WIN: 'drawful-stamp drawful-stamp-green',
  LOSS: 'drawful-stamp drawful-stamp-coral',
  TIE: 'drawful-stamp text-[#52525b] bg-[#f3efe4]',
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
    <section className="drawful-card overflow-hidden">
      <div className="px-5 py-4 border-b-2 border-[#18181b] flex flex-wrap items-center justify-between gap-3 bg-[#f0ece1]">
        <div>
          <h2 className="font-display text-xl text-[#18181b]">
            Premier Rank Benchmarks
          </h2>
          <p className="text-xs font-mono text-[#52525b] mt-0.5">
            Static seed baselines blended with crowd-sourced lobby players from your uploaded <code className="text-[#e6007e] font-bold">.dem</code> matches.
          </p>
        </div>

        <select
          value={selectedTier}
          onChange={(e) => onChangeTier(e.target.value)}
          className="drawful-input px-3 py-1.5 text-xs font-mono cursor-pointer"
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
          <Loader2 className="w-5 h-5 animate-spin text-[#e6007e]" />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f9f7f2] text-[10px] font-mono font-bold uppercase tracking-wider text-[#52525b] border-b-2 border-[#18181b]/15">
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
                  <td className="px-3 py-3 text-xs font-mono font-bold text-right text-[#e6007e]">
                    {Number(b.win_correlation).toFixed(2)}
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
                  <td className="px-4 py-3 text-[11px] font-mono text-right text-[#52525b] whitespace-nowrap">
                    {b.static_sample_count} + <span className="text-[#22864b] font-bold">{b.crowd_sample_count} crowd</span>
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

function MatchesTableView({
  matches,
  steamMatches = [],
  leetifyMatches = [],
  selectedId,
  onSelect,
  onDelete,
  onOpenUpload,
  onOpenSettings,
}) {
  return (
    <div className="space-y-4">
      <section className="drawful-card overflow-hidden">
        <div className="px-5 py-4 border-b-2 border-[#18181b] flex flex-wrap items-center justify-between gap-3 bg-[#f0ece1]">
          <div>
            <h2 className="font-display text-xl text-[#18181b]">
              Analyzed .dem Matches
            </h2>
            <p className="text-xs font-mono text-[#52525b] mt-0.5">
              {matches.length} {matches.length === 1 ? 'demo' : 'demos'} analyzed
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenUpload}
            className="drawful-btn-ink inline-flex items-center gap-1.5 px-3.5 py-2 font-mono text-xs font-bold uppercase cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Upload .dem
          </button>
        </div>

        {matches.length === 0 ? (
          <div className="py-10 text-center text-xs font-mono text-[#52525b]">
            No <code className="text-[#e6007e] font-bold">.dem</code> demos uploaded for this profile yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f9f7f2] text-[10px] font-mono font-bold uppercase tracking-wider text-[#52525b]">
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
                    className={`border-t border-[#18181b]/12 cursor-pointer transition ${
                      m.id === selectedId ? 'bg-[#fff0f7]' : 'hover:bg-[#f6f4ee]'
                    }`}
                  >
                    <td className="px-4 py-3 font-display text-sm text-[#18181b]">
                      {formatMapName(m.map_name)}
                    </td>
                    <td className="px-3 py-3">
                      <span className={`text-[9.5px] ${RESULT_BADGE[m.result] || RESULT_BADGE.TIE}`}>
                        {m.result} {m.score_team}-{m.score_enemy}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-xs font-mono text-[#52525b] whitespace-nowrap">{m.rank_tier}</td>
                    <td className="px-3 py-3 text-xs font-mono text-right text-[#18181b]">
                      {m.kills}/{m.deaths}/{m.assists}
                    </td>
                    <td className="px-3 py-3 text-xs font-mono font-bold text-right text-[#e6007e]">
                      {m.adr.toFixed(1)}
                    </td>
                    <td className="px-3 py-3 text-xs font-mono text-right text-[#18181b]">
                      {m.kast_pct.toFixed(1)}%
                    </td>
                    <td className="px-3 py-3 text-xs font-display text-right text-[#1f7a44]">
                      {formatOrdinal(m.overall_percentile)}
                    </td>
                    <td className="px-3 py-3 text-[11px] font-mono text-right text-[#52525b]">
                      {formatShortDate(m.played_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onDelete(m.id)
                        }}
                        className="p-1.5 rounded hover:bg-[#fff0ed] text-[#71717a] hover:text-[#b43c2c] transition cursor-pointer"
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

      {/* Synced Steam & Leetify Matches */}
      <section className="drawful-card-gold overflow-hidden">
        <div className="px-5 py-4 border-b-2 border-[#18181b] flex flex-wrap items-center justify-between gap-3 bg-[#fff3d1]">
          <div>
            <h3 className="font-display text-lg text-[#18181b]">
              Synced Games (Steam &amp; Leetify)
            </h3>
            <p className="text-xs font-mono text-[#52525b] mt-0.5">
              {steamMatches.length} Steam share code{steamMatches.length === 1 ? '' : 's'} · {leetifyMatches.length} Leetify recent
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="drawful-btn-paper px-3 py-1.5 text-xs font-mono font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            Manage Sync
          </button>
        </div>

        {steamMatches.length === 0 && leetifyMatches.length === 0 ? (
          <div className="py-8 text-center text-xs font-mono text-[#52525b]">
            No synced Steam share codes or Leetify matches yet. Add your share code or Leetify key in Settings.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#fffbf0] text-[10px] font-mono font-bold uppercase text-[#52525b]">
                  <th className="px-4 py-2.5">Source</th>
                  <th className="px-3 py-2.5">Match / Code</th>
                  <th className="px-3 py-2.5">Status / Outcome</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {steamMatches.map((sm) => (
                  <tr key={`tbl-sm-${sm.id}`} className="border-t border-[#18181b]/15 text-xs">
                    <td className="px-4 py-3">
                      <span className="drawful-stamp drawful-stamp-magenta text-[9px]">Steam</span>
                    </td>
                    <td className="px-3 py-3 font-mono font-bold text-[#18181b] whitespace-nowrap">
                      {sm.share_code}
                    </td>
                    <td className="px-3 py-3 font-mono text-[#52525b]">
                      {sm.status} {sm.match_id_decoded ? `· ID ${sm.match_id_decoded}` : ''}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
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
                    </td>
                  </tr>
                ))}
                {leetifyMatches.map((rm, idx) => (
                  <tr key={`tbl-lf-${rm.id || idx}`} className="border-t border-[#18181b]/15 text-xs">
                    <td className="px-4 py-3">
                      <span className="drawful-stamp drawful-stamp-green text-[9px]">Leetify</span>
                    </td>
                    <td className="px-3 py-3 font-display text-[#18181b]">
                      {formatMapName(rm.map_name || rm.map || 'CS2 Match')}
                    </td>
                    <td className="px-3 py-3 font-mono text-[#52525b]">
                      {rm.outcome || rm.result || 'Recent'} · {rm.data_source || rm.dataSource || 'matchmaking'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={onOpenUpload}
                        className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono font-bold uppercase cursor-pointer"
                      >
                        <Upload className="w-3 h-3" />
                        Upload .dem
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
  const [profileModal, setProfileModal] = useState(null)
  const profileMenuRef = useRef(null)

  const [matches, setMatches] = useState([])
  const [steamMatches, setSteamMatches] = useState([])
  const [leetifyMatches, setLeetifyMatches] = useState([])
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

  const loadSyncedGames = useCallback(async (profile) => {
    if (!profile) {
      setSteamMatches([])
      setLeetifyMatches([])
      return
    }
    try {
      const smList = await api.getSteamMatches(profile.id)
      setSteamMatches(Array.isArray(smList) ? smList : [])
    } catch {
      setSteamMatches([])
    }

    // Non-blocking Leetify recent matches fetch when user configured API key + SteamID64
    if (profile.leetify_api_key && profile.steam_id) {
      api.fetchLeetifyStats({
        steam_id: profile.steam_id,
        api_key: profile.leetify_api_key,
      })
        .then((data) => {
          setLeetifyMatches(Array.isArray(data?.recent_matches) ? data.recent_matches : [])
        })
        .catch(() => {
          setLeetifyMatches([])
        })
    } else {
      setLeetifyMatches([])
    }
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
      setSteamMatches([])
      setLeetifyMatches([])
      setSelectedMatchId(null)
      setMatchDetail(null)
      setInsights(null)
      setTrends(null)
      return
    }
    const tier = profile.rank_tier || '10k-15k (Blue)'
    setCompareTier(tier)
    const [matchList] = await Promise.all([
      api.getMatches(profile.id),
      loadSyncedGames(profile),
    ])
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
  }, [loadMatchData, loadSyncedGames])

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

  const tryAutoSteamSync = useCallback(async (profile) => {
    const canHitBackend = !isBrowserMode() || Boolean(getCustomBackendUrl())
    if (
      canHitBackend &&
      profile?.steam_id &&
      profile?.steam_auth_code &&
      profile?.last_share_code &&
      profile?.steam_api_key
    ) {
      try {
        const res = await api.syncSteamMatches({
          profile_id: profile.id,
          steam_id: profile.steam_id,
          auth_code: profile.steam_auth_code,
          last_share_code: profile.last_share_code,
          api_key: profile.steam_api_key,
        })
        if (Array.isArray(res?.matches)) setSteamMatches(res.matches)
      } catch {
        // Non-blocking: user can inspect errors inside Settings > Steam Sync
      }
    }
  }, [])

  const handleCreateProfile = async (payload) => {
    const created = await api.createProfile(payload)
    setProfileModal(null)
    setProfileMenuOpen(false)
    await bootstrap(created.id, null)
    tryAutoSteamSync(created)
  }

  const handleUpdateProfile = async (payload) => {
    if (!activeProfile) return
    const updated = await api.updateProfile(activeProfile.id, payload)
    setProfileModal(null)
    setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
    setCompareTier(updated.rank_tier)
    await loadSyncedGames(updated)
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
      const [matchList] = await Promise.all([
        api.getMatches(activeProfile.id),
        loadSyncedGames(activeProfile),
      ])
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

  const handleCompanionConnected = async () => {
    if (!activeProfile) return
    await tryAutoSteamSync(activeProfile)
    await loadSyncedGames(activeProfile)
  }

  if (loading) {
    return (
      <div className="drawful-paper min-h-screen text-[#52525b] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-[#e6007e]" />
        <span className="text-xs font-mono font-bold uppercase tracking-wider">Sharpening pencils...</span>
      </div>
    )
  }

  if (!loading && error && profiles.length === 0) {
    return (
      <div className="drawful-paper min-h-screen text-[#18181b] flex items-center justify-center p-4">
        <div className="drawful-card max-w-md w-full p-6 text-center space-y-4">
          <p className="text-sm font-mono font-bold text-[#b43c2c]">{error}</p>
          <button
            type="button"
            onClick={() => bootstrap()}
            className="drawful-btn-ink inline-flex items-center gap-1.5 px-4 py-2 font-mono text-xs font-bold uppercase cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry Connection
          </button>
        </div>
      </div>
    )
  }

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
    <div className="drawful-paper min-h-screen text-[#18181b] flex flex-col">
      {/* Sketchbook Top Navbar */}
      <header className="sticky top-0 z-30 h-[68px] border-b-2 border-[#18181b] bg-[#f6f4ee]/95 backdrop-blur-sm px-4 lg:px-5 flex items-center justify-between gap-3">
        {/* Left: Brand */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <img
            src={CROSSHAIR_URL}
            alt=""
            className="w-10 h-10 object-contain ink-blend shrink-0 select-none"
          />
          <div className="min-w-0">
            <h1 className="font-display text-lg text-[#18181b] leading-none truncate">
              CS2 Replay Coach
              <span className="font-hand text-2xl text-[#e6007e] ml-1">2</span>
            </h1>
            <p className="text-[10px] font-mono text-[#52525b] truncate mt-0.5">
              {parserReady ? (browserMode ? 'browser wasm ready' : 'demoparser2 ready') : 'parser unavailable'}
            </p>
          </div>
        </div>

        {/* Center: Primary Navigation Tabs */}
        <nav className="hidden xl:flex items-center gap-1" aria-label="Primary">
          {NAV_TABS.map(({ key, label, icon: Icon }) => {
            const active = activeNav === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveNav(key)}
                className={`px-3.5 py-2 rounded-md inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wide border-2 transition cursor-pointer ${
                  active
                    ? 'bg-[#18181b] text-[#fffdf8] border-[#18181b] shadow-[2px_2px_0_#e6007e]'
                    : 'border-transparent text-[#52525b] hover:text-[#18181b] hover:bg-[#e8e3d6]'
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
              <label htmlFor="rank-tier-select" className="text-[10px] font-mono font-bold uppercase text-[#52525b] whitespace-nowrap">
                vs
              </label>
              <select
                id="rank-tier-select"
                value={compareTier}
                onChange={(e) => handleChangeTier(e.target.value)}
                className="drawful-input px-2.5 py-1.5 text-xs font-mono cursor-pointer"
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
              className="drawful-btn-paper inline-flex items-center gap-2 px-2.5 py-1.5 text-xs cursor-pointer"
              data-testid="profile-menu-button"
            >
              <User className="w-3.5 h-3.5 text-[#e6007e] shrink-0" />
              <span className="font-display text-sm text-[#18181b] max-w-[100px] truncate">
                {activeProfile.display_name}
              </span>
              <span className="hidden lg:inline text-[10px] font-mono text-[#52525b] border-l border-[#18181b]/20 pl-2">
                {activeProfile.rank_tier}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#52525b]" />
            </button>

            {profileMenuOpen && (
              <div className="absolute right-0 mt-2 w-64 drawful-card overflow-hidden z-50">
                <div className="px-3 py-2 border-b-2 border-[#18181b]/15 bg-[#f0ece1] text-[10px] font-mono font-bold uppercase tracking-wider text-[#18181b]">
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
                            ? 'bg-[#fff0f7] text-[#e6007e]'
                            : 'text-[#18181b] hover:bg-[#f6f4ee]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-display text-sm truncate">{p.display_name}</div>
                          <div className="text-[10px] font-mono text-[#52525b] truncate">{p.rank_tier}</div>
                        </div>
                        <span className="text-[10px] font-mono text-[#52525b] shrink-0">
                          {p.match_count} {p.match_count === 1 ? 'demo' : 'demos'}
                        </span>
                      </button>
                    )
                  })}
                </div>
                <div className="border-t-2 border-[#18181b]/15 p-1.5 space-y-0.5 bg-[#f9f7f2]">
                  <button
                    type="button"
                    onClick={() => { setProfileMenuOpen(false); setActiveNav('settings') }}
                    className="w-full flex items-center gap-2 rounded-md px-2.5 py-2 text-xs font-mono font-bold text-[#18181b] hover:bg-[#e8e3d6] transition cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5 text-[#e6007e]" />
                    Settings &amp; Steam Sync
                  </button>
                  <button
                    type="button"
                    onClick={() => { setProfileMenuOpen(false); setProfileModal('edit') }}
                    className="w-full flex items-center gap-2 rounded-md px-2.5 py-2 text-xs font-mono text-[#18181b] hover:bg-[#e8e3d6] transition cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#52525b]" />
                    Quick Edit Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => { setProfileMenuOpen(false); setProfileModal('create') }}
                    className="w-full flex items-center gap-2 rounded-md px-2.5 py-2 text-xs font-mono font-bold text-[#22864b] hover:bg-[#e8e3d6] transition cursor-pointer"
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
            className="drawful-btn-magenta inline-flex items-center gap-1.5 px-3.5 py-1.5 font-mono text-xs font-bold uppercase cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Upload .dem</span>
            <span className="sm:hidden">.dem</span>
          </button>
        </div>
      </header>

      {/* Compact sub-nav on <xl screens */}
      <div className="xl:hidden flex items-center gap-1.5 px-4 py-2 border-b-2 border-[#18181b]/20 bg-[#f0ece1] overflow-x-auto">
        {NAV_TABS.map(({ key, label, icon: Icon }) => {
          const active = activeNav === key
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveNav(key)}
              className={`px-3 py-1 rounded-md inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase shrink-0 border-2 transition cursor-pointer ${
                active
                  ? 'bg-[#18181b] text-[#fffdf8] border-[#18181b]'
                  : 'text-[#52525b] border-transparent hover:text-[#18181b]'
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
          steamMatches={steamMatches}
          leetifyMatches={leetifyMatches}
          selectedId={selectedMatchId}
          onSelect={handleSelectMatch}
          onDelete={handleDeleteMatch}
          onOpenUpload={() => setUploadState({ open: true, tab: 'upload' })}
        />

        <main className="flex-1 min-w-0 p-4 lg:p-5 space-y-4">
          {error && (
            <div className="rounded-lg border-2 border-[#b43c2c] bg-[#fff0ed] px-4 py-3 text-xs font-mono text-[#8f2418] flex items-center justify-between gap-4">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => bootstrap(activeProfile.id, selectedMatchId)}
                className="inline-flex items-center gap-1 font-bold underline cursor-pointer"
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
              onProfileUpdated={(updated) => {
                setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
                loadSyncedGames(updated)
              }}
              onDeleteProfile={handleDeleteProfile}
              onMatchImported={handleUploaded}
              onSteamMatchesChanged={setSteamMatches}
              onOpenUpload={() => setUploadState({ open: true, tab: 'upload' })}
              onOpenWatcher={() => setUploadState({ open: true, tab: 'watcher' })}
              onOpenExternalStats={() => setActiveNav('external')}
            />
          ) : activeNav === 'external' ? (
            <ExternalStatsView
              profile={activeProfile}
              onProfileUpdated={(updated) => {
                setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
                loadSyncedGames(updated)
              }}
              onOpenSettings={() => setActiveNav('settings')}
            />
          ) : activeNav === 'matches' ? (
            <MatchesTableView
              matches={matches}
              steamMatches={steamMatches}
              leetifyMatches={leetifyMatches}
              selectedId={selectedMatchId}
              onSelect={handleSelectMatch}
              onDelete={handleDeleteMatch}
              onOpenUpload={() => setUploadState({ open: true, tab: 'upload' })}
              onOpenSettings={() => setActiveNav('settings')}
            />
          ) : matches.length === 0 ? (
            <EmptyMatchUpload
              profile={activeProfile}
              rankTiers={rankTiers}
              steamMatches={steamMatches}
              leetifyMatches={leetifyMatches}
              onUploaded={handleUploaded}
              onOpenWatcher={() => setUploadState({ open: true, tab: 'watcher' })}
              onOpenSettings={() => setActiveNav('settings')}
              onCompanionConnected={handleCompanionConnected}
            />
          ) : activeNav === 'replay' ? (
            <Replay2DViewer
              matchDetail={matchDetail}
              onOpenUpload={() => setUploadState({ open: true, tab: 'upload' })}
            />
          ) : matchDetail && insights ? (
            <>
              <div className="md:hidden flex items-center justify-between gap-2 drawful-card px-3 py-2">
                <span className="text-[11px] font-mono font-bold uppercase text-[#52525b]">Compare vs</span>
                <select
                  value={compareTier}
                  onChange={(e) => handleChangeTier(e.target.value)}
                  className="drawful-input px-2.5 py-1 text-xs font-mono"
                >
                  {rankTiers.map((tier) => (
                    <option key={tier} value={tier}>
                      {tier}
                    </option>
                  ))}
                </select>
              </div>

              {/* Match Hero Card */}
              <section className="drawful-card p-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-3">
                      <h2 className="font-display text-3xl text-[#18181b] leading-none">
                        {formatMapName(matchDetail.map_name)}
                      </h2>
                      <span className={`text-[10.5px] ${RESULT_BADGE[matchDetail.result] || RESULT_BADGE.TIE}`}>
                        {matchDetail.result} {matchDetail.score_team}-{matchDetail.score_enemy}
                      </span>
                      <span className="text-[10.5px] font-mono font-bold uppercase text-[#18181b] bg-[#fff3d1] border-2 border-[#18181b] px-2.5 py-0.5 rounded">
                        {matchDetail.total_rounds} Rounds
                      </span>
                    </div>
                    <p className="text-xs font-mono text-[#3f3f46] leading-relaxed max-w-2xl">
                      {insights.summary}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10.5px] font-mono">
                      <span className="px-2 py-0.5 rounded bg-[#f6f4ee] border border-[#18181b]/30 text-[#52525b]">
                        Player: <strong className="text-[#18181b]">{matchDetail.focus_player_name}</strong>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#f6f4ee] border border-[#18181b]/30 text-[#52525b]">
                        Played: <strong className="text-[#18181b]">{formatShortDate(matchDetail.played_at)}</strong>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#f6f4ee] border border-[#18181b]/30 text-[#52525b]">
                        Rank: <strong className="text-[#18181b]">{matchDetail.rank_tier}</strong>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#f4fbf6] border border-[#22864b] text-[#1f7a44]">
                        Pool: <strong>{insights.total_benchmark_samples}</strong> ({insights.crowd_sample_count} crowd)
                      </span>
                    </div>
                  </div>

                  {/* 3 Colored Pencil KPI Pills */}
                  <div className="flex items-center gap-3 shrink-0">
                    {panelLoading && <Loader2 className="w-4 h-4 animate-spin text-[#e6007e]" />}
                    <div className="grid grid-cols-3 gap-2.5 text-center">
                      <div className="drawful-pencil-pill bg-[#c86455] text-[#fffdf8] px-3.5 py-2.5 min-w-[96px]">
                        <div className="text-[9.5px] font-mono font-bold uppercase opacity-90">
                          K/D/A
                        </div>
                        <div className="font-display text-xl mt-1">
                          {matchDetail.kills}/{matchDetail.deaths}/{matchDetail.assists}
                        </div>
                      </div>
                      <div className="drawful-pencil-pill bg-[#cc6d84] text-[#fffdf8] px-3.5 py-2.5 min-w-[88px]">
                        <div className="text-[9.5px] font-mono font-bold uppercase opacity-90">
                          ADR
                        </div>
                        <div className="font-display text-xl mt-1">
                          {matchDetail.adr.toFixed(1)}
                        </div>
                      </div>
                      <div className="drawful-pencil-pill bg-[#c99a32] text-[#18181b] px-3.5 py-2.5 min-w-[96px]">
                        <div className="text-[9.5px] font-mono font-bold uppercase opacity-80">
                          Overall
                        </div>
                        <div className="font-display text-xl mt-1 leading-none">
                          {insights.overall_percentile.toFixed(0)}
                          <span className="text-xs font-mono font-bold ml-0.5">
                            {ordinalSuffix(insights.overall_percentile)}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full rounded-[1px] bg-[#18181b]/20 overflow-hidden">
                          <div
                            className="h-full bg-[#18181b]"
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

              {/* Coaching Cards */}
              {activeNav === 'dashboard' && (
                <CoachingCards
                  strengths={insights.strengths}
                  focusAreas={insights.focus_areas}
                />
              )}

              {/* Stat Breakdown + Scoreboard */}
              <MatchDetailsTabs insights={insights} matchDetail={matchDetail} />
            </>
          ) : (
            <div className="h-[40vh] flex items-center justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-[#e6007e]" />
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
