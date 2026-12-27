import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  FolderDown,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  UserCircle2,
  X,
} from 'lucide-react'
import {
  addSavedDownloadLink,
  api,
  extractShareCode,
  formatMapName,
  getCustomBackendUrl,
  getSavedDownloadLinks,
  hasShareCode,
  isBrowserMode,
  isHttpDemoUrl,
  removeSavedDownloadLink,
} from './api'
import DashboardView from './components/DashboardView'
import DemoUploadModal from './components/DemoUploadModal'
import DemoWorkspacePage from './components/DemoWorkspacePage'
import ProfileHubView from './components/ProfileHubView'
import ProfileSetupView from './components/ProfileSetupView'
import { computeCareerStatEngine } from './utils/statEngine'

const CROSSHAIR_URL = `${import.meta.env.BASE_URL}assets/drawful/doodle-crosshair.png`

const MAIN_TABS = [
  { key: 'setup', label: 'Profile Setup', icon: SlidersHorizontal },
  { key: 'dashboard', label: 'Dashboard', icon: FolderDown },
  { key: 'profile', label: 'Profile', icon: UserCircle2 },
]

function parseDemoQuery() {
  try {
    const params = new URLSearchParams(window.location.search)
    const demoRaw = params.get('demo')
    const demoId = demoRaw ? Number(demoRaw) : null
    const tab = params.get('tab') || 'replay'
    return {
      demoId: Number.isFinite(demoId) && demoId > 0 ? demoId : null,
      tab,
    }
  } catch {
    return { demoId: null, tab: 'replay' }
  }
}

export default function App() {
  const [{ demoId, tab: demoInitialTab }] = useState(() => parseDemoQuery())

  const [rankTiers, setRankTiers] = useState([
    '0-5k (Grey)',
    '5k-10k (Light Blue)',
    '10k-15k (Blue)',
    '15k-20k (Purple)',
    '20k+ (Pink/Red)',
  ])
  const [parserReady, setParserReady] = useState(true)
  const [browserMode, setBrowserMode] = useState(isBrowserMode())

  // Always start on the Profile Setup tab when the site loads
  const [activeTab, setActiveTab] = useState('setup')

  const [profiles, setProfiles] = useState([])
  const [activeProfileId, setActiveProfileId] = useState(null)
  const [matches, setMatches] = useState([])
  const [steamMatches, setSteamMatches] = useState([])
  const [leetifyData, setLeetifyData] = useState(null)
  const [onlineIntel, setOnlineIntel] = useState(null)
  const [savedLinks, setSavedLinks] = useState([])

  const [compareTier, setCompareTier] = useState('10k-15k (Blue)')
  const [benchmarks, setBenchmarks] = useState([])
  const [trends, setTrends] = useState(null)

  const [loading, setLoading] = useState(true)
  const [downloadingKey, setDownloadingKey] = useState('')
  const [downloadNotice, setDownloadNotice] = useState('')
  const [error, setError] = useState('')
  const [watcherModalOpen, setWatcherModalOpen] = useState(false)
  const [monitorStatus, setMonitorStatus] = useState(null)
  const [livePolling, setLivePolling] = useState(false)

  const activeProfile = profiles.find((p) => p.id === activeProfileId) || null
  const leetifyMatches = useMemo(
    () => (Array.isArray(leetifyData?.recent_matches) ? leetifyData.recent_matches : []),
    [leetifyData],
  )

  const careerStats = useMemo(
    () => computeCareerStatEngine(matches, benchmarks, compareTier, onlineIntel),
    [matches, benchmarks, compareTier, onlineIntel],
  )

  const handleOnlineIntelUpdated = useCallback((intel) => {
    setOnlineIntel(intel)
    if (activeProfileId && intel) {
      try {
        localStorage.setItem(`cs2_online_intel_${activeProfileId}`, JSON.stringify(intel))
      } catch {
        // ignore storage quota
      }
    }
  }, [activeProfileId])

  const loadSyncedGames = useCallback(async (profile) => {
    if (!profile) {
      setSteamMatches([])
      setLeetifyData(null)
      setOnlineIntel(null)
      setSavedLinks([])
      return
    }
    setSavedLinks(getSavedDownloadLinks(profile.id))
    // Restore cached online crawl intel for this profile if present
    try {
      const cached = localStorage.getItem(`cs2_online_intel_${profile.id}`)
      setOnlineIntel(cached ? JSON.parse(cached) : null)
    } catch {
      setOnlineIntel(null)
    }
    try {
      const smList = await api.getSteamMatches(profile.id)
      setSteamMatches(Array.isArray(smList) ? smList : [])
    } catch {
      setSteamMatches([])
    }

    // Auto-crawl online sources in background when backend/companion is connected and SteamID64 is set
    if (profile.steam_id && (!isBrowserMode() || Boolean(getCustomBackendUrl()))) {
      api.crawlPlayerOnline({
        query: profile.steam_id,
        steam_api_key: profile.steam_api_key || '',
        leetify_api_key: profile.leetify_api_key || '',
      })
        .then((intel) => {
          setOnlineIntel(intel)
          try {
            localStorage.setItem(`cs2_online_intel_${profile.id}`, JSON.stringify(intel))
          } catch {
            // ignore
          }
          if (intel?.leetify) setLeetifyData(intel.leetify)
        })
        .catch(() => {})
    } else if (profile.leetify_api_key && profile.steam_id) {
      api.fetchLeetifyStats({
        steam_id: profile.steam_id,
        api_key: profile.leetify_api_key,
      })
        .then((data) => setLeetifyData(data))
        .catch(() => setLeetifyData(null))
    } else {
      setLeetifyData(null)
    }
  }, [])

  const loadAnalyticsForTier = useCallback(async (profileId, tier) => {
    try {
      const [benchList, trendData] = await Promise.all([
        api.getBenchmarks(tier),
        profileId ? api.getTrends(profileId, tier) : Promise.resolve(null),
      ])
      setBenchmarks(Array.isArray(benchList) ? benchList : [])
      setTrends(trendData)
    } catch {
      setBenchmarks([])
      setTrends(null)
    }
  }, [])

  const loadProfileWorkspace = useCallback(async (profile) => {
    if (!profile) {
      setMatches([])
      setSteamMatches([])
      setLeetifyData(null)
      setSavedLinks([])
      await loadAnalyticsForTier(null, '10k-15k (Blue)')
      return
    }
    const tier = profile.rank_tier || '10k-15k (Blue)'
    setCompareTier(tier)
    const [matchList] = await Promise.all([
      api.getMatches(profile.id),
      loadSyncedGames(profile),
      loadAnalyticsForTier(profile.id, tier),
    ])
    setMatches(Array.isArray(matchList) ? matchList : [])
  }, [loadAnalyticsForTier, loadSyncedGames])

  const bootstrap = useCallback(async (preferredProfileId = null) => {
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
        await loadProfileWorkspace(chosen)
      } else {
        localStorage.removeItem('cs2_active_profile_id')
        await loadProfileWorkspace(null)
      }
    } catch (err) {
      setError(err.message || 'Could not initialize CS2 Replay Coach.')
    } finally {
      setLoading(false)
    }
  }, [loadProfileWorkspace])

  useEffect(() => {
    if (demoId) {
      // Load rank tiers for the dedicated demo tab header
      api.getHealth()
        .then((h) => {
          if (h.rank_tiers?.length) setRankTiers(h.rank_tiers)
        })
        .catch(() => {})
        .finally(() => setLoading(false))
      return
    }
    bootstrap()
  }, [demoId, bootstrap])

  // Refresh live monitor status & poll every 60s when Live Match Alerts are enabled
  const refreshMonitor = useCallback(async () => {
    const st = await api.getMonitorStatus()
    setMonitorStatus(st)
  }, [])

  useEffect(() => {
    if (demoId) return
    refreshMonitor()
  }, [demoId, refreshMonitor])

  const fireBrowserNotification = useCallback((notif) => {
    if (!notif) return
    setDownloadNotice(
      `Live match finished: ${formatMapName(notif.map_name)} (${notif.result} ${notif.score}) — click Review in Post-Match Alerts!`,
    )
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        const n = new Notification(
          `CS2 Match Ready: ${formatMapName(notif.map_name)} (${notif.result} ${notif.score})`,
          {
            body: `K/D/A ${notif.kda} · ADR ${Number(notif.adr || 0).toFixed(1)} · Click to open Round-by-Round Coach!`,
          },
        )
        n.onclick = () => {
          if (notif.review_url) window.open(notif.review_url, '_blank', 'noopener,noreferrer')
        }
      } catch {
        // ignore OS notification error
      }
    }
  }, [])

  useEffect(() => {
    if (!livePolling || !activeProfile || demoId) return
    let cancelled = false
    const runCheck = async () => {
      try {
        const canBackend = !isBrowserMode() || Boolean(getCustomBackendUrl())
        if (canBackend) {
          const res = await api.checkMonitorNow(activeProfile.id)
          if (cancelled) return
          if (res?.status) setMonitorStatus(res.status)
          if (res?.new_notifications?.length > 0) {
            res.new_notifications.forEach(fireBrowserNotification)
            const [profileList, matchList] = await Promise.all([
              api.getProfiles(),
              api.getMatches(activeProfile.id),
            ])
            if (!cancelled) {
              setProfiles(profileList)
              setMatches(Array.isArray(matchList) ? matchList : [])
            }
          }
        } else if (activeProfile.leetify_api_key && activeProfile.steam_id) {
          // Browser-only mode: poll Leetify for newly finished match
          const prevFirstId = leetifyData?.recent_matches?.[0]?.id
          const latest = await api.fetchLeetifyStats({
            steam_id: activeProfile.steam_id,
            api_key: activeProfile.leetify_api_key,
          })
          if (cancelled) return
          const newFirst = latest?.recent_matches?.[0]
          setLeetifyData(latest)
          if (prevFirstId && newFirst && newFirst.id && newFirst.id !== prevFirstId) {
            fireBrowserNotification({
              map_name: newFirst.map_name,
              result: newFirst.outcome || 'MATCH',
              score: newFirst.score_display || '',
              kda: newFirst.kda_display || '',
              adr: 0,
              review_url: newFirst.replay_url || newFirst.match_url || '',
            })
          }
        }
      } catch {
        // keep polling quietly
      }
    }
    const timer = setInterval(runCheck, 60000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [livePolling, activeProfile, demoId, leetifyData, fireBrowserNotification])

  const handleToggleLivePolling = async () => {
    const next = !livePolling
    if (next && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      try {
        await Notification.requestPermission()
      } catch {
        // ignore
      }
    }
    setLivePolling(next)
    const canBackend = !isBrowserMode() || Boolean(getCustomBackendUrl())
    if (canBackend && activeProfile) {
      try {
        const st = await api.configureMonitor({
          enabled: next,
          profile_id: activeProfile.id,
          interval_seconds: 60,
          app_base_url: `${window.location.origin}${window.location.pathname}`,
        })
        setMonitorStatus(st)
      } catch {
        // local timer still works
      }
    }
  }

  // Dedicated New-Tab Demo Workspace (?demo=<id>)
  if (demoId) {
    return (
      <DemoWorkspacePage
        matchId={demoId}
        initialTab={demoInitialTab}
        rankTiers={rankTiers}
      />
    )
  }

  const tryAutoSteamSync = async (profile) => {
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
        // Non-blocking
      }
    }
  }

  const handleCreateProfile = async (payload) => {
    const created = await api.createProfile(payload)
    await bootstrap(created.id)
    tryAutoSteamSync(created)
  }

  const handleUpdateProfile = async (payload) => {
    if (!activeProfile) return
    const updated = await api.updateProfile(activeProfile.id, payload)
    setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
    setCompareTier(updated.rank_tier)
    await Promise.all([
      loadSyncedGames(updated),
      loadAnalyticsForTier(updated.id, updated.rank_tier),
    ])
  }

  const handleDeleteProfile = async (profileId) => {
    await api.deleteProfile(profileId)
    await bootstrap(null)
    setActiveTab('setup')
  }

  const handleSelectProfile = async (profile) => {
    setActiveProfileId(profile.id)
    localStorage.setItem('cs2_active_profile_id', String(profile.id))
    await loadProfileWorkspace(profile)
  }

  const handleChangeTier = async (newTier) => {
    setCompareTier(newTier)
    await loadAnalyticsForTier(activeProfile?.id || null, newTier)
  }

  const handleUploaded = async () => {
    if (!activeProfile) return
    const [profileList, matchList] = await Promise.all([
      api.getProfiles(),
      api.getMatches(activeProfile.id),
      loadSyncedGames(activeProfile),
      loadAnalyticsForTier(activeProfile.id, compareTier),
    ])
    setProfiles(profileList)
    setMatches(Array.isArray(matchList) ? matchList : [])
  }

  const handleMatchUpdated = async (updatedSummary) => {
    setMatches((prev) => prev.map((m) => (m.id === updatedSummary.id ? updatedSummary : m)))
    if (activeProfile) {
      await loadAnalyticsForTier(activeProfile.id, compareTier)
    }
  }

  const handleDeleteMatch = async (matchId) => {
    if (!activeProfile) return
    try {
      await api.deleteMatch(matchId)
      const [profileList, matchList] = await Promise.all([
        api.getProfiles(),
        api.getMatches(activeProfile.id),
        loadAnalyticsForTier(activeProfile.id, compareTier),
      ])
      setProfiles(profileList)
      setMatches(Array.isArray(matchList) ? matchList : [])
    } catch (err) {
      setError(err.message || 'Failed to delete demo.')
    }
  }

  const handleDownloadSteamMatch = async (sm) => {
    if (!activeProfile || !sm) return
    const key = `steam-${sm.id}`
    setError('')
    setDownloadNotice('')

    const canBackendDownload = !isBrowserMode() || Boolean(getCustomBackendUrl())
    if (sm.demo_url && canBackendDownload) {
      setDownloadingKey(key)
      try {
        const res = await api.downloadAndAnalyzeDemo({
          profile_id: activeProfile.id,
          demo_url: sm.demo_url,
          rank_tier: activeProfile.rank_tier,
          steam_match_id: sm.id,
        })
        setDownloadNotice(
          `Downloaded & parsed ${formatMapName(res.match.map_name)} (${res.match.score_team}-${res.match.score_enemy})! Click "Open 2D Replay" to inspect it in a new tab.`,
        )
        await handleUploaded()
      } catch (err) {
        setError(err.message || 'Could not download Steam demo.')
      } finally {
        setDownloadingKey('')
      }
      return
    }

    if (sm.demo_url) {
      const a = document.createElement('a')
      a.href = sm.demo_url
      a.target = '_blank'
      a.rel = 'noreferrer'
      a.download = ''
      document.body.appendChild(a)
      a.click()
      a.remove()
      setDownloadNotice(`Started browser download for Match #${sm.match_id_decoded || sm.share_code}.`)
      return
    }

    if (sm.steam_launch_url) {
      window.location.href = sm.steam_launch_url
      setDownloadNotice(
        `Sent download request to CS2 for ${sm.share_code}. CS2 saves demos in your csgo\\replays folder — drag & drop it on the Dashboard to parse & open 2D Replay.`,
      )
    } else {
      setError('No Steam launch URL or direct demo URL found for this share code.')
    }
  }

  const handleDownloadLeetifyMatch = async (rm, dlKey) => {
    if (!activeProfile || !rm) return
    setError('')
    setDownloadNotice('')

    const canBackendDownload = !isBrowserMode() || Boolean(getCustomBackendUrl())
    if (rm.replay_url && canBackendDownload) {
      setDownloadingKey(dlKey)
      try {
        const res = await api.downloadAndAnalyzeDemo({
          profile_id: activeProfile.id,
          demo_url: rm.replay_url,
          rank_tier: activeProfile.rank_tier,
        })
        setDownloadNotice(
          `Downloaded & analyzed ${formatMapName(res.match.map_name)} (${res.match.score_team}-${res.match.score_enemy})!`,
        )
        await handleUploaded()
      } catch (err) {
        setError(err.message || 'Could not download Leetify replay.')
      } finally {
        setDownloadingKey('')
      }
      return
    }

    if (rm.replay_url) {
      const a = document.createElement('a')
      a.href = rm.replay_url
      a.target = '_blank'
      a.rel = 'noreferrer'
      a.download = ''
      document.body.appendChild(a)
      a.click()
      a.remove()
      setDownloadNotice(
        `Started download for ${formatMapName(rm.map_name)} ${rm.score_display ? `(${rm.score_display})` : ''}. Drop the extracted .dem onto the Dashboard to parse it.`,
      )
      return
    }

    if (rm.match_url) {
      window.open(rm.match_url, '_blank', 'noopener,noreferrer')
      setDownloadNotice(
        `Opened ${formatMapName(rm.map_name)} ${rm.score_display ? `(${rm.score_display})` : ''} on Leetify.`,
      )
    } else {
      setError('Leetify did not include a replay URL or match page link for this game.')
    }
  }

  const handlePasteDownloadLink = async (rawInput, rankTier) => {
    if (!activeProfile) throw new Error('Create or select a profile in Profile Setup first.')
    const cleaned = String(rawInput || '').trim()
    if (!cleaned) throw new Error('Paste a download link or CSGO-... share code first.')

    if (hasShareCode(cleaned)) {
      const code = extractShareCode(cleaned)
      const rec = await api.addSteamMatch({
        profile_id: activeProfile.id,
        share_code: code,
      })
      const list = await api.getSteamMatches(activeProfile.id)
      setSteamMatches(Array.isArray(list) ? list : [])
      const msg = `Decoded & added ${rec.share_code} (Match #${rec.match_id_decoded}) — ready to copy or download in CS2.`
      setDownloadNotice(msg)
      return msg
    }

    if (isHttpDemoUrl(cleaned)) {
      const canBackendDownload = !isBrowserMode() || Boolean(getCustomBackendUrl())
      if (canBackendDownload) {
        const res = await api.downloadAndAnalyzeDemo({
          profile_id: activeProfile.id,
          demo_url: cleaned,
          rank_tier: rankTier || activeProfile.rank_tier,
        })
        const msg = `Downloaded & parsed ${formatMapName(res.match.map_name)} (${res.match.score_team}-${res.match.score_enemy})!`
        setDownloadNotice(msg)
        await handleUploaded()
        return msg
      }

      const filename = cleaned.split('/').pop()?.split('?')[0] || 'demo_download'
      setSavedLinks(addSavedDownloadLink(activeProfile.id, cleaned, filename))

      const a = document.createElement('a')
      a.href = cleaned
      a.target = '_blank'
      a.rel = 'noreferrer'
      a.download = ''
      document.body.appendChild(a)
      a.click()
      a.remove()

      const msg = `Saved link & started download for ${filename}. Drop the .dem above to parse it (or run Start-CS2ReplayCoach.bat to auto-parse URLs).`
      setDownloadNotice(msg)
      return msg
    }

    throw new Error(
      'Unrecognized link. Paste an http(s):// .dem/.dem.bz2 URL, a steam:// CS2 link, or a CSGO-xxxxx-... share code.',
    )
  }

  const handleRemoveSavedLink = (linkId) => {
    if (!activeProfile) return
    setSavedLinks(removeSavedDownloadLink(activeProfile.id, linkId))
  }

  if (loading) {
    return (
      <div className="drawful-paper min-h-screen text-[#52525b] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-[#e6007e]" />
        <span className="text-xs font-mono font-bold uppercase tracking-wider">Sharpening pencils...</span>
      </div>
    )
  }

  return (
    <div className="drawful-paper min-h-screen text-[#18181b] flex flex-col">
      {/* Clean 3-Tab Top Header */}
      <header className="sticky top-0 z-30 border-b-2 border-[#18181b] bg-[#f6f4ee]/95 backdrop-blur-sm px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 shrink-0">
          <img
            src={CROSSHAIR_URL}
            alt=""
            className="w-10 h-10 object-contain ink-blend shrink-0 select-none"
          />
          <div>
            <h1 className="font-display text-lg text-[#18181b] leading-none">
              CS2 Replay Coach
              <span className="font-hand text-2xl text-[#e6007e] ml-1">2</span>
            </h1>
            <p className="text-[10px] font-mono text-[#52525b] mt-0.5">
              {activeProfile ? `${activeProfile.display_name} · ${activeProfile.rank_tier}` : 'create a profile to start'}
            </p>
          </div>
        </div>

        {/* 3 Primary Tabs: Profile Setup · Dashboard · Profile */}
        <nav className="flex items-center gap-1.5" aria-label="Primary">
          {MAIN_TABS.map(({ key, label, icon: Icon }) => {
            const active = activeTab === key
            const disabled = key !== 'setup' && !activeProfile
            return (
              <button
                key={key}
                type="button"
                disabled={disabled}
                onClick={() => setActiveTab(key)}
                className={`px-4 py-2 rounded-md inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wide border-2 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  active
                    ? 'bg-[#18181b] text-[#fffdf8] border-[#18181b] shadow-[2px_2px_0_#e6007e]'
                    : 'bg-[#fffdf8] text-[#3f3f46] border-[#18181b]/30 hover:border-[#18181b] hover:text-[#18181b]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
                {key === 'dashboard' && matches.length > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded text-[10px] ${
                      active ? 'bg-[#e6007e] text-[#fffdf8]' : 'bg-[#f0ece1] text-[#18181b]'
                    }`}
                  >
                    {matches.length}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        <div className="hidden md:flex items-center gap-2 text-[10.5px] font-mono text-[#52525b]">
          <span className="w-2 h-2 rounded-full bg-[#22864b] border border-[#18181b]" />
          <span>{browserMode ? 'Browser WASM' : 'Local Engine'}</span>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 p-4 lg:p-6 space-y-4">
        {downloadNotice && (
          <div className="max-w-7xl mx-auto drawful-card-green px-4 py-3 text-xs font-mono text-[#1f7a44] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{downloadNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setDownloadNotice('')}
              className="p-1 rounded hover:bg-[#22864b]/15 cursor-pointer"
              aria-label="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {error && (
          <div className="max-w-7xl mx-auto rounded-lg border-2 border-[#b43c2c] bg-[#fff0ed] px-4 py-3 text-xs font-mono text-[#8f2418] flex items-center justify-between gap-4">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => bootstrap(activeProfile?.id || null)}
              className="inline-flex items-center gap-1 font-bold underline cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        )}

        {activeTab === 'setup' && (
          <ProfileSetupView
            profiles={profiles}
            activeProfile={activeProfile}
            rankTiers={rankTiers}
            parserReady={parserReady}
            browserMode={browserMode}
            onSelectProfile={handleSelectProfile}
            onCreateProfile={handleCreateProfile}
            onUpdateProfile={handleUpdateProfile}
            onDeleteProfile={handleDeleteProfile}
            onSteamMatchesChanged={setSteamMatches}
            onGoToDashboard={() => setActiveTab('dashboard')}
            onOpenWatcher={() => setWatcherModalOpen(true)}
          />
        )}

        {activeTab === 'dashboard' && activeProfile && (
          <DashboardView
            profile={activeProfile}
            matches={matches}
            steamMatches={steamMatches}
            leetifyMatches={leetifyMatches}
            savedLinks={savedLinks}
            careerStats={careerStats}
            rankTiers={rankTiers}
            downloadingKey={downloadingKey}
            monitorStatus={monitorStatus}
            livePolling={livePolling}
            onToggleLivePolling={handleToggleLivePolling}
            onMonitorRefresh={refreshMonitor}
            onBatchCrawlComplete={handleUploaded}
            onProfileUpdated={(updated) => {
              setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
            }}
            onLeetifyFetched={setLeetifyData}
            onSteamMatchesChanged={setSteamMatches}
            onUploaded={handleUploaded}
            onMatchUpdated={handleMatchUpdated}
            onDeleteMatch={handleDeleteMatch}
            onDownloadSteamMatch={handleDownloadSteamMatch}
            onDownloadLeetifyMatch={handleDownloadLeetifyMatch}
            onPasteDownloadLink={handlePasteDownloadLink}
            onRemoveSavedLink={handleRemoveSavedLink}
            onGoToSetup={() => setActiveTab('setup')}
            onGoToProfile={() => setActiveTab('profile')}
          />
        )}

        {activeTab === 'profile' && activeProfile && (
          <ProfileHubView
            profile={activeProfile}
            rankTiers={rankTiers}
            selectedTier={compareTier}
            onChangeTier={handleChangeTier}
            benchmarks={benchmarks}
            careerStats={careerStats}
            trends={trends}
            onlineIntel={onlineIntel}
            leetifyData={leetifyData}
            downloadingKey={downloadingKey}
            onProfileUpdated={(updated) => {
              setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
            }}
            onOnlineIntelUpdated={handleOnlineIntelUpdated}
            onLeetifyFetched={setLeetifyData}
            onDownloadLeetifyMatch={handleDownloadLeetifyMatch}
            onGoToDashboard={() => setActiveTab('dashboard')}
          />
        )}
      </main>

      {activeProfile && (
        <DemoUploadModal
          open={watcherModalOpen}
          initialTab="watcher"
          profile={activeProfile}
          rankTiers={rankTiers}
          defaultRankTier={compareTier || activeProfile.rank_tier}
          onClose={() => setWatcherModalOpen(false)}
          onUploaded={handleUploaded}
          onPasteDownloadLink={handlePasteDownloadLink}
        />
      )}
    </div>
  )
}
