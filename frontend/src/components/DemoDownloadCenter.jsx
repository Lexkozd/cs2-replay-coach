import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  FileUp,
  FolderOpen,
  KeyRound,
  Loader2,
  Map as MapIcon,
  RefreshCw,
  Server,
  Trash2,
} from 'lucide-react'
import {
  api,
  copyTextToClipboard,
  formatMapName,
  formatShortDate,
  getCustomBackendUrl,
  isBrowserMode,
} from '../api'
import {
  getStoredSteamServerMatches,
  parseSteamGcpdInput,
  removeStoredSteamServerMatch,
  saveStoredSteamServerMatches,
} from '../utils/steamGcpdParser'

const MAP_THEMES = {
  de_mirage: { bg: 'from-[#d99b52] to-[#9b5b2a]', code: 'MIRAGE' },
  de_dust2: { bg: 'from-[#d4a65a] to-[#8f672b]', code: 'DUST II' },
  de_anubis: { bg: 'from-[#c7954a] to-[#3f7a8a]', code: 'ANUBIS' },
  de_inferno: { bg: 'from-[#c86455] to-[#7d352a]', code: 'INFERNO' },
  de_ancient: { bg: 'from-[#4d875c] to-[#294d34]', code: 'ANCIENT' },
  de_nuke: { bg: 'from-[#4b7fb3] to-[#264263]', code: 'NUKE' },
  de_overpass: { bg: 'from-[#5a7d6b] to-[#364d42]', code: 'OVERPASS' },
  de_vertigo: { bg: 'from-[#6b7b94] to-[#394454]', code: 'VERTIGO' },
  de_train: { bg: 'from-[#7d6858] to-[#42362d]', code: 'TRAIN' },
}

function getMapTheme(mapName) {
  const key = String(mapName || '').toLowerCase()
  return MAP_THEMES[key] || { bg: 'from-[#71717a] to-[#27272a]', code: formatMapName(mapName).toUpperCase() }
}

function buildDemoTabUrl(matchId, profileId, tab = 'replay') {
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('demo', String(matchId))
  if (profileId) url.searchParams.set('profile', String(profileId))
  if (tab) url.searchParams.set('tab', tab)
  return url.toString()
}

function TeamScoreboardTable({ team }) {
  if (!team || !Array.isArray(team.players) || team.players.length === 0) return null
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2.5 px-1">
        <span className="font-display text-2xl text-[#e6007e] leading-none">
          {team.score ?? '—'}
        </span>
        <span className="font-display text-base text-[#18181b] truncate">
          {team.name}
        </span>
      </div>
      <div className="overflow-x-auto rounded-lg border-2 border-[#18181b] bg-[#fffdf8]">
        <table className="w-full text-left border-collapse text-[11px] font-mono">
          <thead>
            <tr className="bg-[#f0ece1] text-[9.5px] font-bold uppercase text-[#52525b] border-b-2 border-[#18181b]/20">
              <th className="px-3 py-2">Name</th>
              <th className="px-2 py-2 text-right">Rtg</th>
              <th className="px-2 py-2 text-right">ADR</th>
              <th className="px-2 py-2 text-right">K</th>
              <th className="px-2 py-2 text-right">A</th>
              <th className="px-2 py-2 text-right">D</th>
              <th className="px-2 py-2 text-right">+/-</th>
              <th className="px-2 py-2 text-right">K/D</th>
              <th className="px-2 py-2 text-right">HS</th>
              <th className="px-2 py-2 text-right">HS%</th>
              <th className="px-2 py-2 text-right">MVP</th>
              <th className="px-2 py-2 text-right">3K</th>
              <th className="px-2 py-2 text-right">4K</th>
              <th className="px-2 py-2 text-right">5K</th>
            </tr>
          </thead>
          <tbody>
            {team.players.map((p, idx) => {
              const diff = p.diff ?? ((p.kills ?? 0) - (p.deaths ?? 0))
              return (
                <tr
                  key={`${p.steam_id || p.name}-${idx}`}
                  className={`border-t border-[#18181b]/12 ${
                    p.is_focus ? 'bg-[#fff0f7] font-bold' : 'hover:bg-[#f6f4ee]'
                  }`}
                >
                  <td className="px-3 py-2 whitespace-nowrap max-w-[150px] truncate text-[#18181b]">
                    <span className={p.is_focus ? 'text-[#e6007e]' : ''}>{p.name}</span>
                  </td>
                  <td className="px-2 py-2 text-right text-[#18181b]">
                    {p.rating !== null && p.rating !== undefined
                      ? `${p.rating > 0 ? '+' : ''}${Number(p.rating).toFixed(2)}`
                      : '—'}
                  </td>
                  <td className="px-2 py-2 text-right font-bold text-[#e6007e]">
                    {p.adr !== undefined && p.adr !== null ? Number(p.adr).toFixed(1) : '—'}
                  </td>
                  <td className="px-2 py-2 text-right text-[#18181b]">{p.kills ?? '—'}</td>
                  <td className="px-2 py-2 text-right text-[#52525b]">{p.assists ?? '—'}</td>
                  <td className="px-2 py-2 text-right text-[#52525b]">{p.deaths ?? '—'}</td>
                  <td
                    className={`px-2 py-2 text-right font-bold ${
                      diff > 0 ? 'text-[#1f7a44]' : diff < 0 ? 'text-[#b43c2c]' : 'text-[#52525b]'
                    }`}
                  >
                    {p.kills !== undefined ? `${diff > 0 ? '+' : ''}${diff}` : '—'}
                  </td>
                  <td className="px-2 py-2 text-right text-[#18181b]">
                    {p.kd !== undefined && p.kd !== null ? Number(p.kd).toFixed(2) : '—'}
                  </td>
                  <td className="px-2 py-2 text-right text-[#52525b]">{p.hs ?? '—'}</td>
                  <td className="px-2 py-2 text-right text-[#52525b]">
                    {p.hs_pct !== undefined && p.hs_pct !== null ? `${Number(p.hs_pct).toFixed(1)}` : '—'}
                  </td>
                  <td className="px-2 py-2 text-right text-[#52525b]">{p.mvps ?? '—'}</td>
                  <td className="px-2 py-2 text-right text-[#52525b]">{p.multi_3k ?? '—'}</td>
                  <td className="px-2 py-2 text-right text-[#52525b]">{p.multi_4k ?? '—'}</td>
                  <td className="px-2 py-2 text-right text-[#52525b]">{p.multi_5k ?? '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default function DemoDownloadCenter({
  profile,
  matches = [],
  steamMatches = [],
  onProfileUpdated,
  onUploaded,
  onDownloadSteamMatch,
  onSteamMatchesChanged,
}) {
  const [sourceTab, setSourceTab] = useState('valve') // valve | faceit | pending
  const [selectedKey, setSelectedKey] = useState('')
  const [loadingTab, setLoadingTab] = useState(false)
  const [tabError, setTabError] = useState('')
  const [tabNotice, setTabNotice] = useState('')
  const [copiedId, setCopiedId] = useState('')

  // Steam Server (replayXXX.valve.net / Steam Personal Game Data) matches
  const [steamServerMatches, setSteamServerMatches] = useState([])
  const [showSteamImporter, setShowSteamImporter] = useState(false)
  const [steamPasteInput, setSteamPasteInput] = useState('')
  const steamHtmlInputRef = useRef(null)

  // Inline quick key inputs inside FACEIT tab if missing
  const [quickFaceitKey, setQuickFaceitKey] = useState(profile?.faceit_api_key || '')
  const [quickSteamId, setQuickSteamId] = useState(profile?.steam_id || '')

  // FACEIT fetched state
  const [faceitPlayer, setFaceitPlayer] = useState(null)
  const [faceitMatches, setFaceitMatches] = useState([])
  const [faceitDetailsCache, setFaceitDetailsCache] = useState({})
  const [detailLoading, setDetailLoading] = useState(false)

  // Local parsed match details cache (for Valve tab 10-player scoreboards)
  const [localDetailsCache, setLocalDetailsCache] = useState({})

  // Pending Downloads Queue
  const [queue, setQueue] = useState([])
  const folderInputRef = useRef(null)

  useEffect(() => {
    setQuickFaceitKey(profile?.faceit_api_key || '')
    setQuickSteamId(profile?.steam_id || '')
    if (profile?.id) {
      setSteamServerMatches(getStoredSteamServerMatches(profile.id))
    } else {
      setSteamServerMatches([])
    }
  }, [profile])

  const handleCopy = async (id, url) => {
    const ok = await copyTextToClipboard(url)
    if (ok) {
      setCopiedId(id)
      setTimeout(() => setCopiedId((prev) => (prev === id ? '' : prev)), 1800)
    }
  }

  const handleParseSteamServerInput = (rawText) => {
    if (!profile) return
    setTabError('')
    setTabNotice('')
    const parsed = parseSteamGcpdInput(rawText, profile.display_name, profile.steam_id)
    if (!parsed.length) {
      setTabError(
        'No Valve Steam server matches or replay*.valve.net demo links found in that input. Save your Steam Personal Game Data page (Ctrl+S) as .html or paste http://replayXXX.valve.net/730/...dem.bz2 links.',
      )
      return
    }
    const merged = saveStoredSteamServerMatches(profile.id, parsed)
    setSteamServerMatches(merged)
    setSteamPasteInput('')
    setShowSteamImporter(false)
    setSelectedKey(`srv-${parsed[0].id}`)
    const withUrls = parsed.filter((p) => Boolean(p.demo_url)).length
    setTabNotice(
      `Imported ${parsed.length} Valve match${parsed.length === 1 ? '' : 'es'} (${withUrls} direct Steam server replay.valve.net download link${withUrls === 1 ? '' : 's'})!`,
    )
  }

  const handleSteamHtmlFile = async (file) => {
    if (!file) return
    try {
      const text = await file.text()
      handleParseSteamServerInput(text)
    } catch {
      setTabError('Could not read the selected Steam HTML file.')
    }
  }

  const handleRemoveSteamServerItem = (itemId) => {
    if (!profile) return
    const updated = removeStoredSteamServerMatch(profile.id, itemId)
    setSteamServerMatches(updated)
  }

  const refreshFaceit = useCallback(async (overrideSteamId, overrideKey) => {
    const sid = (overrideSteamId ?? quickSteamId).trim()
    const key = (overrideKey ?? quickFaceitKey).trim()
    if (!key) {
      setTabError('Enter a free FACEIT Data API key below (from developers.faceit.com) to list your FACEIT demos.')
      return
    }
    setLoadingTab(true)
    setTabError('')
    setTabNotice('')
    try {
      if (profile && (sid !== profile.steam_id || key !== profile.faceit_api_key)) {
        const updated = await api.updateProfile(profile.id, { steam_id: sid, faceit_api_key: key })
        if (onProfileUpdated) onProfileUpdated(updated)
      }
      const res = await api.fetchFaceitMatches({
        steam_id: sid,
        nickname: profile?.display_name || '',
        api_key: key,
      })
      setFaceitPlayer(res.player)
      setFaceitMatches(res.matches || [])
      setTabNotice(`Loaded ${(res.matches || []).length} CS2 matches from FACEIT for ${res.player?.nickname}!`)
    } catch (err) {
      setTabError(err.message || 'Could not load FACEIT matches.')
    } finally {
      setLoadingTab(false)
    }
  }, [profile, quickSteamId, quickFaceitKey, onProfileUpdated])

  const refreshValve = useCallback(async () => {
    if (!profile) return
    setLoadingTab(true)
    setTabError('')
    setTabNotice('')
    try {
      const canBackend = !isBrowserMode() || Boolean(getCustomBackendUrl())
      let gcpdMsg = ''

      // 1. Live-scan Steam Personal CS2 Game Data (GCPD) for this SteamID64 when backend is connected
      if (canBackend && profile.steam_id) {
        try {
          const gcpdRes = await api.scanSteamGcpd({
            profile_id: profile.id,
            steam_id: profile.steam_id,
            steam_session_cookie: profile.steam_session_cookie || '',
            focus_player_name: profile.display_name || '',
          })
          if (gcpdRes?.matches?.length) {
            const merged = saveStoredSteamServerMatches(profile.id, gcpdRes.matches)
            setSteamServerMatches(merged)
            gcpdMsg = `Steam Personal Game Data: ${gcpdRes.matches.length} match(es) scanned (${gcpdRes.data?.demo_urls_count ?? 0} direct Steam server demos).`
          } else if (gcpdRes?.source?.detail) {
            gcpdMsg = gcpdRes.source.detail
          }
        } catch {
          // fall through to stored list
        }
      }

      const storedSrv = getStoredSteamServerMatches(profile.id)
      setSteamServerMatches(storedSrv)

      if (profile.steam_id && profile.steam_auth_code && profile.last_share_code && profile.steam_api_key && canBackend) {
        const res = await api.syncSteamMatches({
          profile_id: profile.id,
          steam_id: profile.steam_id,
          auth_code: profile.steam_auth_code,
          last_share_code: profile.last_share_code,
          api_key: profile.steam_api_key,
        })
        if (onSteamMatchesChanged) onSteamMatchesChanged(res.matches || [])
        setTabNotice(
          [gcpdMsg, `Valve Match Auth: ${res.added} new share code(s) found.`].filter(Boolean).join(' · '),
        )
        return
      }
      const list = await api.getSteamMatches(profile.id)
      if (onSteamMatchesChanged) onSteamMatchesChanged(list || [])
      setTabNotice(
        gcpdMsg ||
          `Showing ${storedSrv.length} Steam server match(es), ${matches.length} parsed .dem file(s), and ${(list || []).length} share code(s).`,
      )
    } catch (err) {
      setTabError(err.message || 'Steam sync failed.')
    } finally {
      setLoadingTab(false)
    }
  }, [profile, matches.length, onSteamMatchesChanged])

  // Auto-fetch FACEIT when switching to FACEIT tab if key exists
  useEffect(() => {
    setTabError('')
    setTabNotice('')
    if (sourceTab === 'faceit' && profile?.faceit_api_key && faceitMatches.length === 0) {
      refreshFaceit(profile.steam_id, profile.faceit_api_key)
    }
  }, [sourceTab, profile?.faceit_api_key, profile?.steam_id, faceitMatches.length, refreshFaceit])

  // Unified list of items for the active source tab
  const currentItems = useMemo(() => {
    if (sourceTab === 'faceit') {
      return faceitMatches.map((fm) => {
        const cached = faceitDetailsCache[fm.id]
        return {
          key: `fc-${fm.id}`,
          kind: 'faceit',
          map_name: cached?.map_name || fm.map_name || 'CS2 Match',
          score_display: fm.score_display || '—',
          outcome: fm.outcome || '',
          date: fm.finished_at,
          duration_mins: fm.duration_mins,
          subtitle: fm.competition_name || 'FACEIT 5v5',
          demo_url: cached?.demo_url || fm.demo_url || '',
          external_url: fm.match_url || '',
          external_label: 'See on FACEIT',
          teams: cached?.teams?.length ? cached.teams : fm.teams || [],
          raw: fm,
        }
      })
    }
    if (sourceTab === 'valve') {
      const serverItems = steamServerMatches.map((sm) => ({
        key: `srv-${sm.id}`,
        kind: 'steam_server',
        server_id: sm.id,
        map_name: sm.map_name || 'Valve Match',
        score_display: sm.score_display || '—',
        outcome: sm.outcome || '',
        date: sm.date || '',
        duration_mins: sm.duration_mins || null,
        subtitle: sm.demo_url ? 'Steam Server (replay.valve.net)' : 'Expired on Valve servers',
        downloaded: false,
        demo_url: sm.demo_url || '',
        external_url: '',
        teams: sm.teams || [],
        raw: sm,
      }))
      const localItems = matches.map((m) => ({
        key: `local-${m.id}`,
        kind: 'local',
        match_id: m.id,
        map_name: m.map_name,
        score_display: `${m.score_team} - ${m.score_enemy}`,
        outcome: m.result,
        date: m.played_at,
        duration_mins: null,
        subtitle: m.custom_label || `${m.kills}/${m.deaths}/${m.assists} · ADR ${Number(m.adr || 0).toFixed(1)}`,
        downloaded: true,
        demo_url: '',
        external_url: '',
        raw: m,
      }))
      const serverUrlByMatchId = new Map()
      for (const sm of steamServerMatches) {
        if (!sm.demo_url) continue
        const m = String(sm.demo_url).match(/\/0*(\d+)_\d+\.dem/i)
        if (m) serverUrlByMatchId.set(m[1], sm.demo_url)
      }
      const shareCodeItems = steamMatches
        .filter((sm) => sm.status !== 'ANALYZED')
        .map((sm) => {
          const cleanMid = String(sm.match_id_decoded || '').replace(/^0+/, '')
          const matchedServerUrl = sm.demo_url || (cleanMid ? serverUrlByMatchId.get(cleanMid) : '') || ''
          return {
            key: `steam-${sm.id}`,
            kind: 'steam',
            map_name: 'Valve Match',
            score_display: `ID #${String(sm.match_id_decoded || '').slice(-5) || '—'}`,
            outcome: '',
            date: sm.discovered_at,
            duration_mins: null,
            subtitle: sm.share_code,
            downloaded: false,
            demo_url: matchedServerUrl,
            steam_launch_url: sm.steam_launch_url || '',
            external_url: '',
            raw: { ...sm, demo_url: matchedServerUrl },
          }
        })
      return [...serverItems, ...localItems, ...shareCodeItems]
    }
    return []
  }, [sourceTab, steamServerMatches, faceitMatches, faceitDetailsCache, matches, steamMatches])

  const selectedItem =
    currentItems.find((item) => item.key === selectedKey) || currentItems[0] || null

  // Lazy-load 10-player scoreboard when selecting a local .dem or FACEIT match
  useEffect(() => {
    if (!selectedItem) return
    if (selectedItem.kind === 'local' && selectedItem.match_id && !localDetailsCache[selectedItem.match_id]) {
      setDetailLoading(true)
      api.getMatch(selectedItem.match_id)
        .then((detail) => {
          setLocalDetailsCache((prev) => ({ ...prev, [selectedItem.match_id]: detail }))
        })
        .catch(() => {})
        .finally(() => setDetailLoading(false))
    } else if (
      selectedItem.kind === 'faceit' &&
      selectedItem.raw?.id &&
      profile?.faceit_api_key &&
      !faceitDetailsCache[selectedItem.raw.id]
    ) {
      setDetailLoading(true)
      api.fetchFaceitMatchDetail({
        match_id: selectedItem.raw.id,
        api_key: profile.faceit_api_key,
        focus_player_id: faceitPlayer?.player_id || '',
      })
        .then((detail) => {
          if (detail) {
            setFaceitDetailsCache((prev) => ({ ...prev, [selectedItem.raw.id]: detail }))
          }
        })
        .catch(() => {})
        .finally(() => setDetailLoading(false))
    }
  }, [selectedItem, localDetailsCache, faceitDetailsCache, profile?.faceit_api_key, faceitPlayer?.player_id])

  // Build teams for local parsed .dem match
  const selectedTeams = useMemo(() => {
    if (!selectedItem) return []
    if (selectedItem.kind === 'local') {
      const detail = localDetailsCache[selectedItem.match_id]
      if (!detail?.players?.length) return []
      const ct = detail.players.filter((p) => p.team === 'CT')
      const t = detail.players.filter((p) => p.team === 'T')
      const focusTeam = detail.players.find((p) => p.is_focus_player)?.team || 'CT'
      const mapRow = (p) => ({
        name: p.player_name,
        steam_id: p.steam_id,
        is_focus: p.is_focus_player,
        rating: null,
        adr: p.adr,
        kills: p.kills,
        assists: p.assists,
        deaths: p.deaths,
        diff: p.kills - p.deaths,
        kd: p.kd_ratio,
        hs: p.headshots,
        hs_pct: p.hs_pct,
        mvps: null,
        multi_3k: null,
        multi_4k: null,
        multi_5k: null,
      })
      return [
        {
          name: 'Counter-Terrorists',
          score: focusTeam === 'CT' ? detail.score_team : detail.score_enemy,
          players: ct.map(mapRow),
        },
        {
          name: 'Terrorists',
          score: focusTeam === 'T' ? detail.score_team : detail.score_enemy,
          players: t.map(mapRow),
        },
      ]
    }
    return selectedItem.teams || []
  }, [selectedItem, localDetailsCache])

  // Queue + Batch Local CS2 Replays Folder Importer (works directly on GitHub Pages!)
  const handlePickReplaysFolder = async (fileList) => {
    if (!profile || !fileList?.length) return
    const demFiles = Array.from(fileList).filter((f) => f.name.toLowerCase().endsWith('.dem'))
    if (!demFiles.length) {
      setTabError('No .dem files found in that folder. Pick your CS2 game\\csgo\\replays folder or select .dem files.')
      return
    }
    const existingNames = new Set(matches.map((m) => (m.filename || '').toLowerCase()))
    const freshFiles = demFiles.filter((f) => !existingNames.has(f.name.toLowerCase()))
    if (!freshFiles.length) {
      setTabNotice(`All ${demFiles.length} .dem files in that folder are already imported!`)
      return
    }

    setSourceTab('pending')
    const newEntries = freshFiles.map((f, idx) => ({
      id: `q-${Date.now()}-${idx}`,
      name: f.name,
      source: 'CS2 Folder',
      status: 'queued',
      progress: 0,
      matchId: null,
      detail: `${(f.size / (1024 * 1024)).toFixed(1)} MB`,
      file: f,
    }))
    setQueue((prev) => [...newEntries, ...prev])

    for (const entry of newEntries) {
      setQueue((prev) =>
        prev.map((q) => (q.id === entry.id ? { ...q, status: 'parsing', progress: 5 } : q)),
      )
      try {
        const res = await api.uploadDemo(
          entry.file,
          profile.id,
          profile.rank_tier,
          profile.steam_id || profile.display_name,
          (pct) => {
            setQueue((prev) =>
              prev.map((q) => (q.id === entry.id ? { ...q, progress: pct } : q)),
            )
          },
        )
        setQueue((prev) =>
          prev.map((q) =>
            q.id === entry.id
              ? {
                  ...q,
                  status: 'done',
                  progress: 100,
                  matchId: res.match?.id || null,
                  detail: `${formatMapName(res.match?.map_name)} (${res.match?.score_team}-${res.match?.score_enemy})`,
                }
              : q,
          ),
        )
        if (onUploaded) await onUploaded(res)
      } catch (err) {
        setQueue((prev) =>
          prev.map((q) =>
            q.id === entry.id
              ? { ...q, status: 'error', detail: err.message || 'Parse failed' }
              : q,
          ),
        )
      }
    }
  }

  const triggerBrowserFileDownload = (url, filename = '') => {
    const a = document.createElement('a')
    a.href = url
    if (filename) a.download = filename
    else a.download = ''
    a.rel = 'noreferrer'
    document.body.appendChild(a)
    a.click()
    a.remove()
  }

  const handleSaveRawDemToPc = async (item) => {
    if (!item || !profile) return
    setTabError('')
    setTabNotice('')

    if (item.kind === 'local' && item.match_id) {
      triggerBrowserFileDownload(api.getMatchDemDownloadUrl(item.match_id), item.raw?.filename || 'match.dem')
      return
    }

    const rawUrl = String(item.demo_url || '').trim()
    const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : ''
    const canBackend = !isBrowserMode() || Boolean(getCustomBackendUrl())

    if (item.kind === 'steam' && !url) {
      if (!canBackend) {
        setShowSteamImporter(true)
        setTabError(
          'A CSGO share code alone does not contain Valve\'s replay server number (replayXXX.valve.net). Click "1. Open Steam Premier History" above, press Ctrl+S, and click "Load Saved Steam .html" to download the .dem directly to your PC without opening CS2!',
        )
        return
      }
      setLoadingTab(true)
      try {
        const res = await api.resolveShareCodeToDem({
          profile_id: profile.id,
          steam_match_id: item.raw?.id,
          share_code: item.raw?.share_code,
          download_and_analyze: false,
        })
        if (res?.demo_url) {
          const dlRes = await api.downloadAndAnalyzeDemo({
            profile_id: profile.id,
            demo_url: res.demo_url,
            rank_tier: profile.rank_tier,
            steam_match_id: item.raw?.id,
            analyze: false,
          })
          if (dlRes?.download_file_url) {
            triggerBrowserFileDownload(api.getDemFileDownloadUrl(dlRes.download_file_url), dlRes.filename)
          }
          setTabNotice(`Saved uncompressed .dem to PC: ${dlRes.saved_path}`)
        }
      } catch (err) {
        setShowSteamImporter(true)
        const msg = String(err?.message || '')
        if (msg.includes('(404)')) {
          setTabError('Your local server is running an older session — close the Start-CS2ReplayCoach.bat terminal window and double-click Start-CS2ReplayCoach.bat again, then retry!')
        } else {
          setTabError(msg || 'Could not resolve share code to a Steam server demo URL. Load your saved Steam Personal Game Data .html above!')
        }
      } finally {
        setLoadingTab(false)
      }
      return
    }

    if (!url) {
      setTabError('No direct Steam/FACEIT server replay URL available for this match.')
      return
    }

    if (canBackend) {
      const qid = `raw-dl-${Date.now()}`
      setQueue((prev) => [
        {
          id: qid,
          name: `${formatMapName(item.map_name)} (${item.score_display})`,
          source: item.kind === 'faceit' ? 'FACEIT → PC .dem' : 'Steam Server → PC .dem',
          status: 'parsing',
          progress: 40,
          detail: 'Downloading & decompressing uncompressed .dem straight to your PC...',
        },
        ...prev,
      ])
      setSourceTab('pending')
      try {
        const res = await api.downloadAndAnalyzeDemo({
          profile_id: profile.id,
          demo_url: url,
          rank_tier: profile.rank_tier,
          analyze: false,
        })
        const dlUrl = api.getDemFileDownloadUrl(res.download_file_url)
        if (dlUrl) triggerBrowserFileDownload(dlUrl, res.filename)
        setQueue((prev) =>
          prev.map((q) =>
            q.id === qid
              ? {
                  ...q,
                  status: 'done',
                  progress: 100,
                  demDownloadUrl: dlUrl,
                  filename: res.filename,
                  detail: `Saved .dem to PC: ${res.saved_path}`,
                }
              : q,
          ),
        )
        setTabNotice(`Downloaded uncompressed .dem to PC: ${res.saved_path}`)
      } catch (err) {
        setQueue((prev) =>
          prev.map((q) => (q.id === qid ? { ...q, status: 'error', detail: err.message } : q)),
        )
      }
    } else {
      triggerBrowserFileDownload(url)
      setTabNotice('Started direct download from server! Extract the .dem file onto your PC (or run Start-CS2ReplayCoach.bat to auto-decompress straight to a ready-to-use .dem!).')
    }
  }

  const handleDownloadItem = async (item) => {
    if (!item || !profile) return
    setTabError('')
    setTabNotice('')

    if (item.kind === 'steam') {
      const canBackend = !isBrowserMode() || Boolean(getCustomBackendUrl())
      const httpUrl = /^https?:\/\//i.test(String(item.demo_url || '')) ? item.demo_url : ''
      if (!httpUrl && !canBackend) {
        setShowSteamImporter(true)
        setTabError(
          'A CSGO share code alone does not include Valve\'s replay server number. Click "1. Open Steam Premier History" above → Ctrl+S → "Load Saved Steam .html" to get direct Steam server .dem downloads without opening CS2!',
        )
        return
      }
      setLoadingTab(true)
      try {
        const result = onDownloadSteamMatch ? await onDownloadSteamMatch({ ...item.raw, demo_url: httpUrl }) : null
        if (result?.error) {
          setShowSteamImporter(true)
          setTabError(result.error)
        } else if (result?.notice) {
          setTabNotice(result.notice)
        }
      } catch (err) {
        setShowSteamImporter(true)
        setTabError(err?.message || 'Could not download Steam demo.')
      } finally {
        setLoadingTab(false)
      }
      return
    }

    if (item.kind === 'steam_server') {
      const url = item.demo_url
      if (!url) {
        setTabError('Valve expired this demo from Steam replay servers (Valve keeps GOTV demos for ~30 days).')
        return
      }
      const canBackend = !isBrowserMode() || Boolean(getCustomBackendUrl())
      if (canBackend) {
        const qid = `srv-dl-${Date.now()}`
        setQueue((prev) => [
          {
            id: qid,
            name: `${formatMapName(item.map_name)} (${item.score_display})`,
            source: 'Valve Steam Server → PC .dem',
            status: 'parsing',
            progress: 35,
            detail: 'Downloading & decompressing .dem straight to Downloads\\CS2ReplayCoach_Demos...',
          },
          ...prev,
        ])
        setSourceTab('pending')
        try {
          const res = await api.downloadAndAnalyzeDemo({
            profile_id: profile.id,
            demo_url: url,
            rank_tier: profile.rank_tier,
            analyze: true,
          })
          const dlUrl = api.getDemFileDownloadUrl(res.download_file_url)
          if (dlUrl) triggerBrowserFileDownload(dlUrl, res.filename)
          setQueue((prev) =>
            prev.map((q) =>
              q.id === qid
                ? {
                    ...q,
                    status: 'done',
                    progress: 100,
                    matchId: res.match?.id,
                    demDownloadUrl: dlUrl,
                    filename: res.filename,
                    detail: `Saved to ${res.saved_path} · ${formatMapName(res.match?.map_name)} (${res.match?.score_team}-${res.match?.score_enemy})`,
                  }
                : q,
            ),
          )
          if (onUploaded) await onUploaded(res)
        } catch (err) {
          setQueue((prev) =>
            prev.map((q) => (q.id === qid ? { ...q, status: 'error', detail: err.message } : q)),
          )
        }
      } else {
        triggerBrowserFileDownload(url)
        setTabNotice(
          'Started direct download from Valve Steam server (replay.valve.net)! Run Start-CS2ReplayCoach.bat to auto-decompress straight to an uncompressed .dem on your PC and parse automatically.',
        )
      }
      return
    }

    if (item.kind === 'faceit') {
      const url = item.demo_url
      if (!url) {
        if (item.external_url) window.open(item.external_url, '_blank', 'noopener,noreferrer')
        return
      }
      const canBackend = !isBrowserMode() || Boolean(getCustomBackendUrl())
      if (canBackend) {
        const qid = `fc-dl-${Date.now()}`
        setQueue((prev) => [
          { id: qid, name: `${formatMapName(item.map_name)} (${item.score_display})`, source: 'FACEIT → PC .dem', status: 'parsing', progress: 35, detail: 'Downloading & decompressing .dem straight to your PC...' },
          ...prev,
        ])
        setSourceTab('pending')
        try {
          const res = await api.downloadAndAnalyzeDemo({
            profile_id: profile.id,
            demo_url: url,
            rank_tier: profile.rank_tier,
            analyze: true,
          })
          const dlUrl = api.getDemFileDownloadUrl(res.download_file_url)
          if (dlUrl) triggerBrowserFileDownload(dlUrl, res.filename)
          setQueue((prev) =>
            prev.map((q) =>
              q.id === qid
                ? {
                    ...q,
                    status: 'done',
                    progress: 100,
                    matchId: res.match?.id,
                    demDownloadUrl: dlUrl,
                    filename: res.filename,
                    detail: `Saved to ${res.saved_path} · ${formatMapName(res.match?.map_name)} (${res.match?.score_team}-${res.match?.score_enemy})`,
                  }
                : q,
            ),
          )
          if (onUploaded) await onUploaded(res)
        } catch (err) {
          setQueue((prev) =>
            prev.map((q) => (q.id === qid ? { ...q, status: 'error', detail: err.message } : q)),
          )
        }
      } else {
        triggerBrowserFileDownload(url)
        setTabNotice('Started FACEIT demo download! Run Start-CS2ReplayCoach.bat to auto-decompress straight to .dem on your PC.')
      }
    }
  }

  const handleDownloadAll = async () => {
    const downloadable = currentItems.filter((item) => !item.downloaded && (item.demo_url || item.kind === 'steam'))
    if (!downloadable.length) {
      setTabError('No downloadable demo links in this tab yet. Import your Steam matches or connect FACEIT first.')
      return
    }
    for (const item of downloadable.slice(0, 6)) {
      await handleDownloadItem(item)
    }
  }

  const activePendingCount = queue.filter((q) => q.status === 'queued' || q.status === 'parsing').length
  const valveCount =
    steamServerMatches.length +
    matches.length +
    steamMatches.filter((sm) => sm.status !== 'ANALYZED').length

  const renderSteamImporterCard = () => (
    <div className="drawful-card-gold p-5 space-y-3.5 text-left">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-lg text-[#18181b] flex items-center gap-2">
            <Server className="w-4 h-4 text-[#e6007e]" />
            Download Valve CS2 Demos Straight from Steam Servers
          </h3>
          <p className="text-xs font-mono text-[#52525b] mt-0.5">
            Pulls your match list, full 10-player scoreboards &amp; direct{' '}
            <code className="font-bold text-[#18181b]">http://replayXXX.valve.net/730/...dem.bz2</code>{' '}
            Steam server URLs straight from Valve&apos;s official Personal Game Data page!
          </p>
        </div>
        {showSteamImporter && currentItems.length > 0 && (
          <button
            type="button"
            onClick={() => setShowSteamImporter(false)}
            className="drawful-btn-paper px-2.5 py-1 text-[10px] font-mono font-bold uppercase cursor-pointer"
          >
            Close
          </button>
        )}
      </div>

      {/* Step 1: Open Steam Personal Game Data */}
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={
            profile?.steam_id
              ? `https://steamcommunity.com/profiles/${encodeURIComponent(profile.steam_id)}/gcpd/730?tab=matchhistorypremier`
              : 'https://steamcommunity.com/my/gcpd/730?tab=matchhistorypremier'
          }
          target="_blank"
          rel="noreferrer"
          className="drawful-btn-ink px-3 py-1.5 text-[11px] font-mono font-bold uppercase inline-flex items-center gap-1.5"
        >
          1. Open Steam Premier History
          <ExternalLink className="w-3 h-3 text-[#e6007e]" />
        </a>
        <a
          href={
            profile?.steam_id
              ? `https://steamcommunity.com/profiles/${encodeURIComponent(profile.steam_id)}/gcpd/730?tab=matchhistorycompetitivepermap`
              : 'https://steamcommunity.com/my/gcpd/730?tab=matchhistorycompetitivepermap'
          }
          target="_blank"
          rel="noreferrer"
          className="drawful-btn-paper px-3 py-1.5 text-[11px] font-mono font-bold uppercase inline-flex items-center gap-1.5"
        >
          Open Steam Competitive History
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {/* Step 2: Load Saved HTML or Paste replay.valve.net URLs */}
      <div className="rounded-lg bg-[#fffdf8] border-2 border-[#18181b]/75 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-mono font-bold text-[#18181b]">
            2. Press <kbd className="px-1.5 py-0.5 rounded bg-[#f0ece1] border border-[#18181b]">Ctrl+S</kbd> on Steam&apos;s page and load the saved <code>.html</code> — or paste Steam server links below:
          </span>
          <button
            type="button"
            onClick={() => steamHtmlInputRef.current?.click()}
            className="drawful-btn-magenta px-3 py-1.5 text-[10.5px] font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileUp className="w-3.5 h-3.5" />
            Load Saved Steam .html
          </button>
          <input
            ref={steamHtmlInputRef}
            type="file"
            accept=".html,.htm,.txt"
            onChange={(e) => {
              handleSteamHtmlFile(e.target.files?.[0])
              e.target.value = ''
            }}
            className="sr-only"
          />
        </div>

        <textarea
          rows={2}
          value={steamPasteInput}
          onChange={(e) => setSteamPasteInput(e.target.value)}
          placeholder="Paste one or more http://replay123.valve.net/730/...dem.bz2 links (right-click 'Download GOTV Replay' → Copy Link) or Steam page HTML..."
          className="drawful-input w-full px-3 py-2 text-xs font-mono resize-y"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] font-mono text-[#52525b]">
            Already downloaded demos in CS2? Click <strong>Pick CS2 Replays Folder</strong> in the toolbar above.
          </span>
          <button
            type="button"
            disabled={!steamPasteInput.trim()}
            onClick={() => handleParseSteamServerInput(steamPasteInput)}
            className="drawful-btn-ink px-4 py-1.5 text-[11px] font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
          >
            <Download className="w-3.5 h-3.5 text-[#e6007e]" />
            Import Steam Server Matches
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <section className="drawful-card overflow-hidden">
      {/* Top Source Tabs (CS Demo Manager Style — Valve/Steam, FACEIT, Pending) */}
      <div className="px-4 pt-3 border-b-2 border-[#18181b] bg-[#f0ece1] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {[
            { key: 'valve', label: `Valve / Steam (${valveCount})` },
            { key: 'faceit', label: `FACEIT${faceitMatches.length ? ` (${faceitMatches.length})` : ''}` },
            { key: 'pending', label: `Pending Downloads${queue.length ? ` (${activePendingCount || queue.length})` : ''}` },
          ].map((t) => {
            const active = sourceTab === t.key
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setSourceTab(t.key)}
                className={`px-3.5 py-2 font-mono text-xs font-bold uppercase rounded-t-md border-2 border-b-0 transition cursor-pointer ${
                  active
                    ? 'bg-[#fffdf8] border-[#18181b] text-[#e6007e] -mb-[2px] pb-[10px]'
                    : 'border-transparent text-[#52525b] hover:text-[#18181b]'
                }`}
              >
                {t.label}
              </button>
            )
          })}
        </div>

        <span className="text-[10.5px] font-mono text-[#52525b] pb-2">
          Player: <strong className="text-[#18181b]">{profile?.display_name}</strong>
        </span>
      </div>

      {/* Action Toolbar */}
      <div className="px-4 py-3 border-b-2 border-[#18181b]/15 bg-[#f9f7f2] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loadingTab}
            onClick={() => {
              if (sourceTab === 'faceit') refreshFaceit()
              else refreshValve()
            }}
            className="drawful-btn-paper px-3 py-1.5 text-xs font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {loadingTab ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            Refresh
          </button>

          {sourceTab !== 'pending' && (
            <button
              type="button"
              onClick={handleDownloadAll}
              className="drawful-btn-ink px-3 py-1.5 text-xs font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#e6007e]" />
              Download All
            </button>
          )}

          {sourceTab === 'valve' && (
            <button
              type="button"
              onClick={() => setShowSteamImporter((v) => !v)}
              className={`px-3 py-1.5 rounded-md border-2 text-xs font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer ${
                showSteamImporter
                  ? 'bg-[#e6007e] text-[#fffdf8] border-[#18181b]'
                  : 'drawful-btn-paper'
              }`}
            >
              <Server className="w-3.5 h-3.5" />
              Import from Steam Servers
            </button>
          )}

          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            className="drawful-btn-magenta px-3 py-1.5 text-xs font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
            title="Select your CS2 game\\csgo\\replays folder to batch-import all .dem files directly in-browser!"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Pick CS2 Replays Folder
          </button>
          <input
            ref={folderInputRef}
            type="file"
            multiple
            accept=".dem"
            webkitdirectory=""
            directory=""
            onChange={(e) => {
              handlePickReplaysFolder(e.target.files)
              e.target.value = ''
            }}
            className="sr-only"
          />
        </div>

        {sourceTab === 'pending' && queue.length > 0 && (
          <button
            type="button"
            onClick={() => setQueue((prev) => prev.filter((q) => q.status === 'queued' || q.status === 'parsing'))}
            className="drawful-btn-paper px-2.5 py-1 text-[10.5px] font-mono font-bold uppercase cursor-pointer"
          >
            Clear Completed
          </button>
        )}
      </div>

      {/* Notices */}
      {(tabError || tabNotice) && (
        <div className="px-4 pt-3 space-y-2">
          {tabError && (
            <div className="flex items-start gap-2 rounded-md border-2 border-[#b43c2c] bg-[#fff0ed] px-3 py-2 text-xs font-mono text-[#8f2418]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#b43c2c]" />
              <span>{tabError}</span>
            </div>
          )}
          {tabNotice && (
            <div className="flex items-start gap-2 rounded-md border-2 border-[#22864b] bg-[#f4fbf6] px-3 py-2 text-xs font-mono text-[#1f7a44]">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#22864b]" />
              <span>{tabNotice}</span>
            </div>
          )}
        </div>
      )}

      {/* Optional toggleable Steam Server Importer drawer above split pane */}
      {sourceTab === 'valve' && showSteamImporter && currentItems.length > 0 && (
        <div className="p-4 border-b-2 border-[#18181b]/15 bg-[#f9f7f2]">
          {renderSteamImporterCard()}
        </div>
      )}

      {/* PENDING DOWNLOADS VIEW */}
      {sourceTab === 'pending' ? (
        <div className="p-5 space-y-3">
          {queue.length === 0 ? (
            <div className="py-10 text-center text-xs font-mono text-[#52525b] space-y-2">
              <Download className="w-7 h-7 mx-auto text-[#e6007e]" />
              <p className="font-display text-base text-[#18181b]">No Pending Downloads</p>
              <p>Click <strong>Download</strong> on any Steam Server or FACEIT match, or click <strong>Pick CS2 Replays Folder</strong> to monitor demo imports here.</p>
            </div>
          ) : (
            queue.map((q) => (
              <div key={q.id} className="rounded-lg border-2 border-[#18181b] bg-[#fffdf8] p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs font-bold text-[#18181b]">{q.name}</div>
                    <div className="text-[10.5px] font-mono text-[#52525b]">{q.source} · {q.detail}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[9px] drawful-stamp ${
                        q.status === 'done'
                          ? 'drawful-stamp-green'
                          : q.status === 'error'
                          ? 'drawful-stamp-coral'
                          : 'drawful-stamp-magenta'
                      }`}
                    >
                      {q.status === 'parsing' ? `${q.progress}%` : q.status}
                    </span>
                    {q.demDownloadUrl && (
                      <a
                        href={q.demDownloadUrl}
                        download={q.filename || 'match.dem'}
                        className="drawful-btn-paper px-2.5 py-1 text-[10px] font-mono font-bold uppercase inline-flex items-center gap-1"
                      >
                        <Download className="w-2.5 h-2.5" />
                        Save .dem
                      </a>
                    )}
                    {q.matchId && (
                      <a
                        href={buildDemoTabUrl(q.matchId, profile?.id, 'replay')}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="drawful-btn-ink px-2.5 py-1 text-[10px] font-mono font-bold uppercase inline-flex items-center gap-1"
                      >
                        Open 2D Replay <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </div>
                </div>
                <div className="h-2 w-full rounded bg-[#ede9de] border border-[#18181b] overflow-hidden">
                  <div
                    className={`h-full transition-all ${q.status === 'error' ? 'bg-[#c86455]' : 'bg-[#22864b]'}`}
                    style={{ width: `${Math.max(4, q.progress)}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      ) : currentItems.length === 0 ? (
        /* Guided 1-Click Connect Card when a Source Tab has 0 matches yet */
        <div className="p-6 max-w-2xl mx-auto space-y-4">
          {sourceTab === 'valve' && renderSteamImporterCard()}

          {sourceTab === 'faceit' && (
            <div className="drawful-card-coral p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-lg text-[#18181b] flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#c86455]" />
                  Load Your FACEIT CS2 Matches &amp; Demos
                </h3>
                <a
                  href="https://developers.faceit.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="drawful-btn-paper px-2.5 py-1 text-[10px] font-mono font-bold inline-flex items-center gap-1"
                >
                  Free FACEIT Key <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <p className="text-xs font-mono text-[#52525b]">
                Works <strong>directly on this website</strong> — lists your last 20 FACEIT CS2 matches with full 10-player scoreboards and direct demo URLs!
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={quickSteamId}
                  onChange={(e) => setQuickSteamId(e.target.value)}
                  placeholder="SteamID64 (76561198...)"
                  className="drawful-input px-3 py-2 text-xs font-mono"
                />
                <input
                  type="password"
                  value={quickFaceitKey}
                  onChange={(e) => setQuickFaceitKey(e.target.value)}
                  placeholder="FACEIT Data API v4 Key"
                  className="drawful-input px-3 py-2 text-xs font-mono"
                />
              </div>
              <button
                type="button"
                disabled={loadingTab}
                onClick={() => refreshFaceit()}
                className="drawful-btn-ink px-4 py-2 text-xs font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
              >
                {loadingTab ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                Fetch FACEIT Matches
              </button>
            </div>
          )}
        </div>
      ) : (
        /* CS DEMO MANAGER 2-PANE MASTER-DETAIL VIEW */
        <div className="grid grid-cols-1 lg:grid-cols-[295px_1fr] min-h-[460px]">
          {/* Left Master List */}
          <div className="border-b-2 lg:border-b-0 lg:border-r-2 border-[#18181b] bg-[#f4f1e8] max-h-[540px] overflow-y-auto p-2.5 space-y-2">
            {currentItems.map((item) => {
              const active = selectedItem?.key === item.key
              const mapTheme = getMapTheme(item.map_name)
              const outcomeText =
                item.outcome === 'WIN' ? 'Victory' : item.outcome === 'LOSS' ? 'Defeat' : item.outcome === 'TIE' ? 'Tie' : ''
              const outcomeColor =
                item.outcome === 'WIN' ? 'text-[#1f7a44]' : item.outcome === 'LOSS' ? 'text-[#b43c2c]' : 'text-[#52525b]'

              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSelectedKey(item.key)}
                  className={`w-full text-left rounded-lg border-2 p-2 flex items-center gap-2.5 transition cursor-pointer ${
                    active
                      ? 'bg-[#fff0f7] border-[#e6007e] shadow-[3px_3px_0_#18181b]'
                      : 'bg-[#fffdf8] border-[#18181b]/45 hover:border-[#18181b]'
                  }`}
                >
                  {/* Stylized Map Thumbnail */}
                  <div
                    className={`w-24 h-16 rounded-md border-2 border-[#18181b] bg-gradient-to-br ${mapTheme.bg} text-[#fffdf8] flex flex-col items-center justify-end p-1 shrink-0 relative overflow-hidden`}
                  >
                    <span className="font-display text-[11px] tracking-wider drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] leading-none">
                      {mapTheme.code}
                    </span>
                    <span className="text-[8.5px] font-mono opacity-85 truncate max-w-full">
                      {item.map_name}
                    </span>
                  </div>

                  {/* Right Info */}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="font-mono text-xs font-bold text-[#18181b]">
                      {item.score_display}
                    </div>
                    <div className="text-[10px] font-mono text-[#52525b] truncate">
                      {item.date ? formatShortDate(item.date) : item.subtitle}
                      {item.duration_mins ? ` · ${item.duration_mins}m` : ''}
                    </div>
                    <div className="flex items-center justify-between gap-1 pt-0.5">
                      <span className={`text-[10px] font-mono font-bold ${outcomeColor}`}>
                        {outcomeText || 'Match'}
                      </span>
                      {item.downloaded ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#22864b] shrink-0" title="Downloaded & Parsed" />
                      ) : (
                        <Download className="w-3.5 h-3.5 text-[#c86455] shrink-0" title="Ready to Download from Steam Server" />
                      )}
                    </div>
                  </div>
                </button>
              )
            })}
          </div>

          {/* Right Selected Match Detail & 10-Player Scoreboard */}
          {selectedItem && (
            <div className="p-4 lg:p-5 space-y-4 bg-[#fffdf8]">
              {/* Action Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b-2 border-dashed border-[#18181b]/20">
                <div className="flex flex-wrap items-center gap-1.5">
                  {!selectedItem.downloaded && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDownloadItem(selectedItem)}
                        className="drawful-btn-ink px-3.5 py-1.5 text-xs font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-[#e6007e]" />
                        Download .dem &amp; Analyze
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveRawDemToPc(selectedItem)}
                        className="drawful-btn-magenta px-3 py-1.5 text-xs font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                        title="Downloads the uncompressed .dem file straight onto your PC without opening CS2"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Save .dem to PC
                      </button>
                    </>
                  )}

                  {selectedItem.kind === 'local' && selectedItem.match_id && (
                    <>
                      <a
                        href={buildDemoTabUrl(selectedItem.match_id, profile?.id, 'replay')}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="drawful-btn-ink px-3.5 py-1.5 text-xs font-mono font-bold uppercase inline-flex items-center gap-1.5"
                      >
                        <MapIcon className="w-3.5 h-3.5 text-[#e6007e]" />
                        2D Replay
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <a
                        href={buildDemoTabUrl(selectedItem.match_id, profile?.id, 'rounds')}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="drawful-btn-magenta px-3.5 py-1.5 text-xs font-mono font-bold uppercase inline-flex items-center gap-1.5"
                      >
                        <ClipboardList className="w-3.5 h-3.5" />
                        Round Coach
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      {selectedItem.raw?.has_dem_file && (
                        <a
                          href={api.getMatchDemDownloadUrl(selectedItem.match_id)}
                          download={selectedItem.raw?.filename || 'match.dem'}
                          className="drawful-btn-paper px-3 py-1.5 text-xs font-mono font-bold uppercase inline-flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Save .dem to PC
                        </a>
                      )}
                    </>
                  )}

                  {(selectedItem.demo_url || selectedItem.steam_launch_url || selectedItem.external_url) && (
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          selectedItem.key,
                          selectedItem.demo_url || selectedItem.steam_launch_url || selectedItem.external_url,
                        )
                      }
                      className="drawful-btn-paper px-3 py-1.5 text-xs font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedId === selectedItem.key ? (
                        <Check className="w-3.5 h-3.5 text-[#22864b]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedId === selectedItem.key ? 'Copied!' : 'Copy Steam Demo Link'}
                    </button>
                  )}

                  {selectedItem.external_url && (
                    <a
                      href={selectedItem.external_url}
                      target="_blank"
                      rel="noreferrer"
                      className="drawful-btn-paper px-3 py-1.5 text-xs font-mono font-bold uppercase inline-flex items-center gap-1.5"
                    >
                      {selectedItem.external_label || 'Open Match'}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}

                  {selectedItem.kind === 'steam_server' && selectedItem.server_id && (
                    <button
                      type="button"
                      onClick={() => handleRemoveSteamServerItem(selectedItem.server_id)}
                      className="p-1.5 rounded hover:bg-[#fff0ed] text-[#71717a] hover:text-[#b43c2c] cursor-pointer"
                      title="Remove from list"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="text-xs font-mono text-[#52525b]">
                  <strong className="text-[#18181b]">{formatMapName(selectedItem.map_name)}</strong> · {selectedItem.score_display}
                </div>
              </div>

              {/* 10-Player Split Team Scoreboard */}
              {detailLoading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs font-mono text-[#52525b]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#e6007e]" />
                  Loading 10-player scoreboard...
                </div>
              ) : selectedTeams.length > 0 ? (
                <div className="space-y-4">
                  {selectedTeams.map((team, idx) => (
                    <TeamScoreboardTable key={`${team.name}-${idx}`} team={team} />
                  ))}
                </div>
              ) : (
                <div className="rounded-lg border-2 border-dashed border-[#18181b]/25 bg-[#f9f7f2] p-8 text-center space-y-2 text-xs font-mono text-[#52525b]">
                  <p className="font-display text-base text-[#18181b]">
                    {selectedItem.kind === 'steam'
                      ? `Steam Share Code: ${selectedItem.subtitle}`
                      : selectedItem.kind === 'steam_server'
                      ? 'Direct Valve Steam Server Replay Ready'
                      : 'Scoreboard Preview Unavailable Before Download'}
                  </p>
                  <p>
                    {selectedItem.kind === 'steam'
                      ? 'Click "Download .dem & Analyze" or "Save .dem to PC" above to resolve the Valve Steam server URL and save the uncompressed .dem straight onto your PC — no need to launch CS2!'
                      : 'Click "Download .dem & Analyze" or "Save .dem to PC" above to download & auto-decompress the .dem directly from Valve Steam servers onto your PC.'}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
