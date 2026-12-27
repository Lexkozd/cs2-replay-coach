import { useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  ClipboardList,
  ClipboardPaste,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FolderDown,
  Globe,
  LayoutGrid,
  Link2,
  List,
  Loader2,
  Map as MapIcon,
  Pencil,
  PlugZap,
  Radar as RadarIcon,
  RefreshCw,
  Search,
  Send,
  Star,
  StickyNote,
  Tag,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react'
import {
  api,
  copyTextToClipboard,
  formatMapName,
  formatOrdinal,
  formatShortDate,
  getCustomBackendUrl,
  isBrowserMode,
  probeLocalCompanion,
} from '../api'
import DemoDownloadCenter from './DemoDownloadCenter'

const RESULT_BADGE = {
  WIN: 'drawful-stamp drawful-stamp-green',
  LOSS: 'drawful-stamp drawful-stamp-coral',
  TIE: 'drawful-stamp text-[#52525b] bg-[#f3efe4]',
}

const GRADE_STYLES = {
  S: 'bg-[#e6007e] text-[#fffdf8] border-[#18181b]',
  A: 'bg-[#22864b] text-[#fffdf8] border-[#18181b]',
  B: 'bg-[#2563eb] text-[#fffdf8] border-[#18181b]',
  C: 'bg-[#c99a32] text-[#18181b] border-[#18181b]',
  D: 'bg-[#c86455] text-[#fffdf8] border-[#18181b]',
}

const COLOR_OPTIONS = [
  { key: '', label: 'Paper', swatch: 'bg-[#fffdf8]', bar: '', cardClass: 'drawful-card' },
  { key: 'magenta', label: 'Magenta', swatch: 'bg-[#e6007e]', bar: 'bg-[#e6007e]', cardClass: 'drawful-card-magenta' },
  { key: 'green', label: 'Winner', swatch: 'bg-[#22864b]', bar: 'bg-[#22864b]', cardClass: 'drawful-card-green' },
  { key: 'coral', label: 'Coral', swatch: 'bg-[#c86455]', bar: 'bg-[#c86455]', cardClass: 'drawful-card-coral' },
  { key: 'gold', label: 'Pencil', swatch: 'bg-[#c99a32]', bar: 'bg-[#c99a32]', cardClass: 'drawful-card-gold' },
  { key: 'blue', label: 'CT Blue', swatch: 'bg-[#2563eb]', bar: 'bg-[#2563eb]', cardClass: 'drawful-card' },
]

const PRESET_TAGS = [
  'Clutch',
  '5-Stack',
  'SoloQ',
  'VOD Review',
  'ACE',
  'Comeback',
  'Warmup',
  'Good Util',
  'Fix Positioning',
]

function getColorConfig(key) {
  return COLOR_OPTIONS.find((c) => c.key === (key || '')) || COLOR_OPTIONS[0]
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

function DemoCustomizeForm({ match, rankTiers, onSaved, onCancel }) {
  const [label, setLabel] = useState(match.custom_label || '')
  const [colorTag, setColorTag] = useState(match.color_tag || '')
  const [tags, setTags] = useState(Array.isArray(match.tags) ? match.tags : [])
  const [tagInput, setTagInput] = useState('')
  const [notes, setNotes] = useState(match.notes || '')
  const [rankTier, setRankTier] = useState(match.rank_tier || rankTiers[2] || '10k-15k (Blue)')
  const [isFavorite, setIsFavorite] = useState(Boolean(match.is_favorite))
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  const toggleTag = (t) => {
    const exists = tags.some((x) => x.toLowerCase() === t.toLowerCase())
    if (exists) {
      setTags(tags.filter((x) => x.toLowerCase() !== t.toLowerCase()))
    } else if (tags.length < 12) {
      setTags([...tags, t])
    }
  }

  const addCustomTag = () => {
    const cleaned = tagInput.trim().slice(0, 28)
    if (!cleaned) return
    if (!tags.some((x) => x.toLowerCase() === cleaned.toLowerCase()) && tags.length < 12) {
      setTags([...tags, cleaned])
    }
    setTagInput('')
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    setErr('')
    try {
      const updated = await api.updateMatch(match.id, {
        custom_label: label,
        color_tag: colorTag,
        tags,
        notes,
        rank_tier: rankTier,
        is_favorite: isFavorite,
      })
      onSaved(updated)
    } catch (error) {
      setErr(error.message || 'Could not save customizations.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={handleSave}
      className="mt-3 pt-3 border-t-2 border-dashed border-[#18181b]/25 space-y-3 bg-[#f9f7f2] -mx-4 px-4 pb-1 rounded-b-lg"
      onClick={(e) => e.stopPropagation()}
    >
      {err && (
        <div className="text-[11px] font-mono text-[#b43c2c] bg-[#fff0ed] border border-[#b43c2c] rounded px-2.5 py-1.5">
          {err}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block">
          <span className="text-[10px] font-mono font-bold uppercase text-[#18181b]">
            Custom Demo Label
          </span>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. 5-Stack Comeback / A-Site Hold"
            maxLength={80}
            className="drawful-input mt-1 w-full px-2.5 py-1.5 text-xs font-mono"
          />
        </label>

        <label className="block">
          <span className="text-[10px] font-mono font-bold uppercase text-[#18181b]">
            Premier Rank Tier
          </span>
          <select
            value={rankTier}
            onChange={(e) => setRankTier(e.target.value)}
            className="drawful-input mt-1 w-full px-2.5 py-1.5 text-xs font-mono cursor-pointer"
          >
            {rankTiers.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <span className="text-[10px] font-mono font-bold uppercase text-[#18181b] block">
            Pencil Color
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {COLOR_OPTIONS.map((c) => {
              const active = colorTag === c.key
              return (
                <button
                  key={c.key || 'default'}
                  type="button"
                  onClick={() => setColorTag(c.key)}
                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded border-2 text-[10px] font-mono font-bold cursor-pointer transition ${
                    active
                      ? 'border-[#18181b] bg-[#18181b] text-[#fffdf8]'
                      : 'border-[#18181b]/30 bg-[#fffdf8] text-[#3f3f46] hover:border-[#18181b]'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full border border-[#18181b] ${c.swatch}`} />
                  {c.label}
                </button>
              )
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsFavorite((v) => !v)}
          className={`px-3 py-1.5 rounded-md border-2 text-[11px] font-mono font-bold inline-flex items-center gap-1.5 cursor-pointer ${
            isFavorite
              ? 'bg-[#fff3d1] border-[#18181b] text-[#18181b]'
              : 'bg-[#fffdf8] border-[#18181b]/35 text-[#52525b]'
          }`}
        >
          <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-[#c99a32] text-[#18181b]' : ''}`} />
          {isFavorite ? 'Pinned Favorite' : 'Pin to Top'}
        </button>
      </div>

      <div className="space-y-1.5">
        <span className="text-[10px] font-mono font-bold uppercase text-[#18181b] block">
          Tags
        </span>
        <div className="flex flex-wrap gap-1.5">
          {PRESET_TAGS.map((pt) => {
            const active = tags.some((x) => x.toLowerCase() === pt.toLowerCase())
            return (
              <button
                key={pt}
                type="button"
                onClick={() => toggleTag(pt)}
                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border transition cursor-pointer ${
                  active
                    ? 'bg-[#e6007e] text-[#fffdf8] border-[#18181b]'
                    : 'bg-[#fffdf8] text-[#52525b] border-[#18181b]/30 hover:border-[#18181b]'
                }`}
              >
                {active ? '✓ ' : '+ '}
                {pt}
              </button>
            )
          })}
          {tags
            .filter((t) => !PRESET_TAGS.some((p) => p.toLowerCase() === t.toLowerCase()))
            .map((custom) => (
              <button
                key={custom}
                type="button"
                onClick={() => toggleTag(custom)}
                className="px-2 py-0.5 rounded text-[10px] font-mono font-bold border bg-[#18181b] text-[#fffdf8] border-[#18181b] inline-flex items-center gap-1 cursor-pointer"
              >
                #{custom} <X className="w-2.5 h-2.5" />
              </button>
            ))}
        </div>
        <div className="flex gap-1.5 pt-1">
          <input
            type="text"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addCustomTag()
              }
            }}
            placeholder="Custom tag + Enter..."
            className="drawful-input flex-1 px-2.5 py-1 text-xs font-mono"
          />
          <button
            type="button"
            onClick={addCustomTag}
            className="drawful-btn-paper px-2.5 py-1 text-[10.5px] font-mono font-bold cursor-pointer"
          >
            Add
          </button>
        </div>
      </div>

      <label className="block">
        <span className="text-[10px] font-mono font-bold uppercase text-[#18181b]">
          Sketchbook Notes
        </span>
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Round timestamps, utility to practice, positioning mistakes..."
          className="drawful-input mt-1 w-full px-2.5 py-1.5 text-xs font-mono resize-y"
        />
      </label>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="drawful-btn-paper px-3 py-1.5 text-[11px] font-mono font-bold uppercase cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="drawful-btn-ink px-4 py-1.5 text-[11px] font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
          Save
        </button>
      </div>
    </form>
  )
}

export default function DashboardView({
  profile,
  matches = [],
  steamMatches = [],
  leetifyMatches = [],
  savedLinks = [],
  careerStats = null,
  rankTiers = [],
  downloadingKey = '',
  monitorStatus = null,
  livePolling = false,
  onToggleLivePolling,
  onMonitorRefresh,
  onBatchCrawlComplete,
  onProfileUpdated,
  onLeetifyFetched,
  onSteamMatchesChanged,
  onUploaded,
  onMatchUpdated,
  onDeleteMatch,
  onDownloadSteamMatch,
  onDownloadLeetifyMatch,
  onPasteDownloadLink,
  onRemoveSavedLink,
  onGoToSetup,
  onGoToProfile,
}) {
  // Quick .dem drag-and-drop uploader state
  const [file, setFile] = useState(null)
  const [dragActive, setDragActive] = useState(false)
  const [uploadTier, setUploadTier] = useState(profile?.rank_tier || '10k-15k (Blue)')
  const [uploading, setUploading] = useState(false)
  const [parseProgress, setParseProgress] = useState(null)
  const [uploadErr, setUploadErr] = useState('')
  const [uploadOk, setUploadOk] = useState('')
  const fileInputRef = useRef(null)

  // Paste Download Link state
  const [pastedLink, setPastedLink] = useState('')
  const [linkTier, setLinkTier] = useState(profile?.rank_tier || '10k-15k (Blue)')
  const [pasteBusy, setPasteBusy] = useState(false)
  const [pasteErr, setPasteErr] = useState('')

  // Library filters
  const [search, setSearch] = useState('')
  const [resultFilter, setResultFilter] = useState('ALL')
  const [mapFilter, setMapFilter] = useState('ALL')
  const [tagFilter, setTagFilter] = useState('ALL')
  const [colorFilter, setColorFilter] = useState('ALL')
  const [sortBy, setSortBy] = useState('pinned_newest')
  const [viewMode, setViewMode] = useState('cards')
  const [editingId, setEditingId] = useState(null)
  const [copiedKey, setCopiedKey] = useState('')

  // Multi-demo batch crawler & live post-match notification controls
  const [batchBusy, setBatchBusy] = useState(false)
  const [batchSummary, setBatchSummary] = useState('')
  const [batchErr, setBatchErr] = useState('')
  const [discordWebhook, setDiscordWebhook] = useState('')
  const [webhookBusy, setWebhookBusy] = useState('')
  const [webhookMsg, setWebhookMsg] = useState('')
  const [probingLocal, setProbingLocal] = useState(false)

  const needsCompanion = isBrowserMode() && !getCustomBackendUrl()

  const handleBatchCrawl = async () => {
    if (!profile) return
    setBatchBusy(true)
    setBatchErr('')
    setBatchSummary('')
    try {
      const extraUrls = savedLinks.map((x) => x.url).filter(Boolean)
      const res = await api.crawlAndScanDemos({
        profile_id: profile.id,
        max_demos: 5,
        extra_urls: extraUrls,
        rank_tier: profile.rank_tier,
      })
      const parts = [
        `Found ${res.discovered_urls} online demo URL${res.discovered_urls === 1 ? '' : 's'}`,
        `imported ${res.imported_count}`,
        res.skipped_count ? `skipped ${res.skipped_count} already saved` : '',
      ].filter(Boolean)
      setBatchSummary(parts.join(' · ') + (res.notes?.length ? ` (${res.notes.join(' | ')})` : ''))
      if (res.errors?.length) setBatchErr(res.errors.join(' | '))
      if (onBatchCrawlComplete) await onBatchCrawlComplete(res)
    } catch (err) {
      setBatchErr(err.message || 'Batch demo crawl failed.')
    } finally {
      setBatchBusy(false)
    }
  }

  const handleSaveMonitorWebhook = async (testOnly = false) => {
    if (!profile) return
    setWebhookBusy(testOnly ? 'test' : 'save')
    setWebhookMsg('')
    setBatchErr('')
    const appBase = `${window.location.origin}${window.location.pathname}`
    try {
      if (testOnly) {
        await api.testDiscordWebhook({
          discord_webhook_url: discordWebhook,
          app_base_url: appBase,
        })
        setWebhookMsg('Test post-match alert sent to Discord!')
      } else {
        await api.configureMonitor({
          enabled: true,
          profile_id: profile.id,
          interval_seconds: 60,
          discord_webhook_url: discordWebhook,
          app_base_url: appBase,
        })
        setWebhookMsg('Live Monitor & Discord post-match alerts enabled (checks every 60s)!')
        if (onMonitorRefresh) await onMonitorRefresh()
      }
    } catch (err) {
      setBatchErr(err.message || 'Webhook action failed.')
    } finally {
      setWebhookBusy('')
    }
  }

  const handleProbeLocalCrawler = async () => {
    setProbingLocal(true)
    setBatchErr('')
    const res = await probeLocalCompanion('http://127.0.0.1:8000')
    setProbingLocal(false)
    if (res.ok) {
      setBatchSummary(`Connected to local companion (${res.url})! Ready to batch-crawl demos & run live post-match alerts.`)
      if (onMonitorRefresh) await onMonitorRefresh()
    } else {
      setBatchErr(res.error)
    }
  }

  const handleCopy = async (key, text) => {
    const ok = await copyTextToClipboard(text)
    if (ok) {
      setCopiedKey(key)
      setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 1800)
    }
  }

  const handleFilePick = (selected) => {
    if (!selected) return
    if (!selected.name.toLowerCase().endsWith('.dem')) {
      setUploadErr('Only CS2 .dem replay files are supported.')
      setFile(null)
      return
    }
    setFile(selected)
    setUploadErr('')
    setUploadOk('')
  }

  const handleUploadSubmit = async (e) => {
    e.preventDefault()
    if (!file || !profile) return
    setUploading(true)
    setParseProgress(0)
    setUploadErr('')
    setUploadOk('')
    try {
      const result = await api.uploadDemo(
        file,
        profile.id,
        uploadTier,
        profile.steam_id || profile.display_name,
        (pct) => setParseProgress(pct),
      )
      setUploadOk(
        `Added ${formatMapName(result.match.map_name)} (${result.match.score_team}-${result.match.score_enemy})! Click "Open in New Tab" to watch 2D Replay.`,
      )
      setFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      await onUploaded(result)
    } catch (err) {
      setUploadErr(err.message || 'Failed to parse CS2 .dem file.')
    } finally {
      setUploading(false)
      setParseProgress(null)
    }
  }

  const handleClipboardPaste = async () => {
    setPasteErr('')
    try {
      if (navigator?.clipboard?.readText) {
        const txt = await navigator.clipboard.readText()
        if (txt?.trim()) {
          setPastedLink(txt.trim())
          return
        }
      }
      setPasteErr('Clipboard empty or blocked — press Ctrl+V directly inside the box.')
    } catch {
      setPasteErr('Browser blocked clipboard read — press Ctrl+V directly inside the box.')
    }
  }

  const handlePasteSubmit = async (e) => {
    e.preventDefault()
    if (!pastedLink.trim() || !onPasteDownloadLink) return
    setPasteBusy(true)
    setPasteErr('')
    try {
      await onPasteDownloadLink(pastedLink.trim(), linkTier)
      setPastedLink('')
    } catch (err) {
      setPasteErr(err.message || 'Could not process download link.')
    } finally {
      setPasteBusy(false)
    }
  }

  const handleToggleFavorite = async (e, match) => {
    e.stopPropagation()
    try {
      const updated = await api.updateMatch(match.id, { is_favorite: !match.is_favorite })
      onMatchUpdated(updated)
    } catch {
      // ignore
    }
  }

  const uniqueMaps = useMemo(
    () => Array.from(new Set(matches.map((m) => m.map_name).filter(Boolean))).sort(),
    [matches],
  )
  const uniqueTags = useMemo(() => {
    const s = new Set()
    for (const m of matches) for (const t of m.tags || []) s.add(t)
    return Array.from(s).sort()
  }, [matches])

  const filteredMatches = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = matches.filter((m) => {
      if (resultFilter === 'FAV' && !m.is_favorite) return false
      if (['WIN', 'LOSS', 'TIE'].includes(resultFilter) && m.result !== resultFilter) return false
      if (mapFilter !== 'ALL' && m.map_name !== mapFilter) return false
      if (tagFilter !== 'ALL' && !(m.tags || []).includes(tagFilter)) return false
      if (colorFilter !== 'ALL' && (m.color_tag || '') !== colorFilter) return false
      if (q) {
        const hay = [
          m.custom_label,
          formatMapName(m.map_name),
          m.map_name,
          m.filename,
          m.notes,
          m.rank_tier,
          m.result,
          `${m.score_team}-${m.score_enemy}`,
          ...(m.tags || []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    return [...list].sort((a, b) => {
      if (sortBy === 'pinned_newest') {
        if (Boolean(a.is_favorite) !== Boolean(b.is_favorite)) return a.is_favorite ? -1 : 1
        return new Date(b.played_at) - new Date(a.played_at) || b.id - a.id
      }
      if (sortBy === 'adr') return (b.adr || 0) - (a.adr || 0)
      if (sortBy === 'percentile') return (b.overall_percentile || 0) - (a.overall_percentile || 0)
      if (sortBy === 'kills') return (b.kills || 0) - (a.kills || 0)
      if (sortBy === 'margin') return (b.score_team - b.score_enemy) - (a.score_team - a.score_enemy)
      return 0
    })
  }, [matches, search, resultFilter, mapFilter, tagFilter, colorFilter, sortBy])

  const favCount = matches.filter((m) => m.is_favorite).length
  const unanalyzedSteam = steamMatches.filter((sm) => sm.status !== 'ANALYZED')
  const pendingCount = unanalyzedSteam.length + leetifyMatches.length + savedLinks.length

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Career Quick Summary Strip */}
      <section className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="drawful-pencil-pill bg-[#c86455] text-[#fffdf8] p-3.5 text-center">
          <div className="text-[10px] font-mono font-bold uppercase opacity-90">Downloaded</div>
          <div className="font-display text-2xl mt-0.5">{matches.length}</div>
        </div>
        <div className="drawful-pencil-pill bg-[#22864b] text-[#fffdf8] p-3.5 text-center">
          <div className="text-[10px] font-mono font-bold uppercase opacity-90">Win Rate</div>
          <div className="font-display text-2xl mt-0.5">
            {matches.length ? `${careerStats?.winRate?.toFixed(0) ?? 0}%` : '—'}
          </div>
        </div>
        <div className="drawful-pencil-pill bg-[#cc6d84] text-[#fffdf8] p-3.5 text-center">
          <div className="text-[10px] font-mono font-bold uppercase opacity-90">Avg ADR</div>
          <div className="font-display text-2xl mt-0.5">
            {matches.length ? Number(careerStats?.averages?.adr || 0).toFixed(1) : '—'}
          </div>
        </div>
        <div className="drawful-pencil-pill bg-[#c99a32] text-[#18181b] p-3.5 text-center">
          <div className="text-[10px] font-mono font-bold uppercase opacity-80">Avg KAST</div>
          <div className="font-display text-2xl mt-0.5">
            {matches.length ? `${Number(careerStats?.averages?.kast_pct || 0).toFixed(0)}%` : '—'}
          </div>
        </div>
        <button
          type="button"
          onClick={onGoToProfile}
          className="col-span-2 md:col-span-1 drawful-pencil-pill bg-[#18181b] text-[#fffdf8] p-3.5 text-center cursor-pointer hover:bg-[#27272a] transition"
          title="View full Stat Engine & Benchmarks in Profile"
        >
          <div className="text-[10px] font-mono font-bold uppercase text-[#e6007e]">Coach Rating ↗</div>
          <div className="font-display text-2xl mt-0.5">
            {matches.length ? `${careerStats?.coachRating?.toFixed(0)} (${careerStats?.grade})` : '—'}
          </div>
        </button>
      </section>

      {/* CS Demo Manager-Style Split Download Center (Valve / FACEIT / Leetify / Pending) */}
      <DemoDownloadCenter
        profile={profile}
        matches={matches}
        steamMatches={steamMatches}
        leetifyMatches={leetifyMatches}
        onProfileUpdated={onProfileUpdated}
        onLeetifyFetched={onLeetifyFetched}
        onUploaded={onUploaded}
        onDownloadSteamMatch={onDownloadSteamMatch}
        onDownloadLeetifyMatch={onDownloadLeetifyMatch}
        onSteamMatchesChanged={onSteamMatchesChanged}
      />

      {/* Top Row: Paste Download Link + Quick .dem Upload */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Paste Download Link Card */}
        <form onSubmit={handlePasteSubmit} className="drawful-card-magenta p-5 flex flex-col justify-between gap-3">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg text-[#18181b] flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#e6007e]" />
                Paste Download Link / Share Code
              </h2>
              <button
                type="button"
                onClick={handleClipboardPaste}
                className="drawful-btn-paper px-2.5 py-1 text-[10px] font-mono font-bold uppercase inline-flex items-center gap-1 cursor-pointer"
              >
                <ClipboardPaste className="w-3 h-3 text-[#e6007e]" />
                Paste
              </button>
            </div>
            <p className="text-[11px] font-mono text-[#52525b]">
              Paste a direct <code className="font-bold text-[#18181b]">.dem</code> / <code className="font-bold text-[#18181b]">.dem.bz2</code> URL, <code className="font-bold text-[#e6007e]">steam://</code> download link, or <code className="font-bold text-[#e6007e]">CSGO-...</code> code.
            </p>
            {pasteErr && (
              <div className="rounded-md border-2 border-[#b43c2c] bg-[#fff0ed] px-2.5 py-1.5 text-[11px] font-mono text-[#8f2418]">
                {pasteErr}
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <input
              type="text"
              value={pastedLink}
              onChange={(e) => setPastedLink(e.target.value)}
              placeholder="https://replay.../match.dem.bz2  or  steam://...  or  CSGO-xxxxx-..."
              className="drawful-input w-full px-3 py-2 text-xs font-mono"
            />
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={linkTier}
                onChange={(e) => setLinkTier(e.target.value)}
                className="drawful-input flex-1 px-2.5 py-2 text-xs font-mono cursor-pointer"
                aria-label="Rank tier for pasted link"
              >
                {rankTiers.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <button
                type="submit"
                disabled={pasteBusy || !pastedLink.trim()}
                className="drawful-btn-ink px-4 py-2 font-mono text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                {pasteBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                {pasteBusy ? 'Importing...' : 'Download / Add'}
              </button>
            </div>
          </div>
        </form>

        {/* Drop / Import Local .dem Card */}
        <form onSubmit={handleUploadSubmit} className="drawful-card p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg text-[#18181b] flex items-center gap-2">
              <UploadCloud className="w-4 h-4 text-[#e6007e]" />
              Import Local <code className="text-[#e6007e]">.dem</code> Replay
            </h2>
            <span className="text-[10px] font-mono text-[#52525b]">
              Matches player: <strong className="text-[#18181b]">{profile?.display_name}</strong>
            </span>
          </div>

          {uploadErr && (
            <div className="flex items-start gap-2 rounded-md border-2 border-[#b43c2c] bg-[#fff0ed] px-2.5 py-1.5 text-[11px] font-mono text-[#8f2418]">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{uploadErr}</span>
            </div>
          )}
          {uploadOk && (
            <div className="flex items-start gap-2 rounded-md border-2 border-[#22864b] bg-[#f4fbf6] px-2.5 py-1.5 text-[11px] font-mono text-[#1f7a44]">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{uploadOk}</span>
            </div>
          )}

          <div
            onDragEnter={(e) => { e.preventDefault(); setDragActive(true) }}
            onDragOver={(e) => { e.preventDefault(); setDragActive(true) }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragActive(false)
              if (e.dataTransfer?.files?.length) handleFilePick(e.dataTransfer.files[0])
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`rounded-lg border-2 border-dashed px-4 py-4 text-center transition cursor-pointer ${
              dragActive
                ? 'border-[#e6007e] bg-[#fff0f7]'
                : file
                ? 'border-[#22864b] bg-[#f4fbf6]'
                : 'border-[#18181b]/40 bg-[#f9f7f2] hover:border-[#e6007e]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".dem"
              onChange={(e) => handleFilePick(e.target.files?.[0])}
              className="sr-only"
              data-testid="dashboard-demo-file-input"
            />
            {file ? (
              <div className="flex items-center justify-center gap-2 text-xs font-mono text-[#1f7a44] font-bold">
                <FileCode2 className="w-4 h-4 shrink-0" />
                <span className="truncate">{file.name}</span>
                <span className="text-[#52525b] font-normal">
                  ({(file.size / (1024 * 1024)).toFixed(1)} MB)
                </span>
              </div>
            ) : (
              <p className="text-xs font-mono text-[#52525b]">
                Drag &amp; drop a <code className="text-[#e6007e] font-bold">.dem</code> file here or{' '}
                <span className="text-[#18181b] font-bold underline">browse computer</span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={uploadTier}
              onChange={(e) => setUploadTier(e.target.value)}
              className="drawful-input flex-1 px-2.5 py-2 text-xs font-mono cursor-pointer"
              aria-label="Rank tier for uploaded demo"
            >
              {rankTiers.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <button
              type="submit"
              disabled={uploading || !file}
              className="drawful-btn-magenta px-4 py-2 font-mono text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              {uploading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {uploading
                ? parseProgress !== null && parseProgress > 0
                  ? `Parsing ${parseProgress}%`
                  : 'Parsing...'
                : 'Parse & Save Demo'}
            </button>
          </div>
        </form>
      </div>

      {/* Online Multi-Demo Batch Crawler & Live Post-Match Notifications */}
      <section className="drawful-card-green p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg text-[#18181b] flex items-center gap-2">
              <RadarIcon className="w-5 h-5 text-[#22864b]" />
              Online Multi-Demo Crawler &amp; Live Post-Match Alerts
            </h2>
            <p className="text-xs font-mono text-[#52525b] mt-0.5">
              Batch-scan multiple online demos (Leetify, Steam &amp; pasted links) and get an instant clickable notification right after your live match finishes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {needsCompanion && (
              <button
                type="button"
                onClick={handleProbeLocalCrawler}
                disabled={probingLocal}
                className="drawful-btn-paper px-3 py-1.5 text-[10.5px] font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
              >
                {probingLocal ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PlugZap className="w-3.5 h-3.5 text-[#e6007e]" />}
                Connect Local Crawler
              </button>
            )}
            <button
              type="button"
              onClick={handleBatchCrawl}
              disabled={batchBusy}
              className="drawful-btn-ink px-3.5 py-1.5 text-[11px] font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {batchBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              {batchBusy ? 'Scanning Demos...' : 'Crawl & Scan Online Demos'}
            </button>
            <button
              type="button"
              onClick={onToggleLivePolling}
              className={`px-3.5 py-1.5 rounded-md border-2 text-[11px] font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer transition ${
                livePolling
                  ? 'bg-[#22864b] text-[#fffdf8] border-[#18181b] shadow-[2px_2px_0_#18181b]'
                  : 'drawful-btn-paper'
              }`}
            >
              {livePolling ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5 text-[#e6007e]" />}
              {livePolling ? 'Live Monitor ON (60s)' : 'Enable Live Match Alerts'}
            </button>
          </div>
        </div>

        {batchSummary && (
          <div className="rounded-md border-2 border-[#22864b] bg-[#fffdf8] px-3 py-2 text-xs font-mono text-[#1f7a44]">
            {batchSummary}
          </div>
        )}
        {webhookMsg && (
          <div className="rounded-md border-2 border-[#22864b] bg-[#fffdf8] px-3 py-2 text-xs font-mono text-[#1f7a44]">
            {webhookMsg}
          </div>
        )}
        {batchErr && (
          <div className="rounded-md border-2 border-[#b43c2c] bg-[#fff0ed] px-3 py-2 text-xs font-mono text-[#8f2418]">
            {batchErr}
          </div>
        )}

        {/* Optional Discord Webhook for clickable post-match demo links (safer than a Steam bot!) */}
        <div className="rounded-lg bg-[#fffdf8] border-2 border-[#18181b]/75 p-3.5 flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="flex-1 text-[11px] font-mono text-[#3f3f46]">
            <strong className="text-[#18181b] uppercase">Post-Match Clickable Link (Discord Webhook):</strong>{' '}
            Paste a Discord channel webhook to get an instant clickable link to your Round-by-Round Coach &amp; 2D Replay right after each match.
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="password"
              value={discordWebhook}
              onChange={(e) => setDiscordWebhook(e.target.value)}
              placeholder="https://discord.com/api/webhooks/..."
              className="drawful-input w-full sm:w-64 px-2.5 py-1.5 text-xs font-mono"
            />
            <button
              type="button"
              onClick={() => handleSaveMonitorWebhook(false)}
              disabled={webhookBusy !== '' || !discordWebhook.trim()}
              className="drawful-btn-paper px-3 py-1.5 text-[10.5px] font-mono font-bold uppercase cursor-pointer disabled:opacity-45"
            >
              {webhookBusy === 'save' ? 'Saving...' : 'Save'}
            </button>
            <button
              type="button"
              onClick={() => handleSaveMonitorWebhook(true)}
              disabled={webhookBusy !== '' || !discordWebhook.trim()}
              className="drawful-btn-magenta px-3 py-1.5 text-[10.5px] font-mono font-bold uppercase inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
            >
              <Send className="w-3 h-3" />
              Test
            </button>
          </div>
        </div>

        {/* Recent Auto-Scanned Match Alerts */}
        {monitorStatus?.notifications?.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[10px] font-mono font-bold uppercase text-[#52525b]">
              Recent Post-Match Alerts
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {monitorStatus.notifications.slice(0, 4).map((n) => (
                <a
                  key={n.id}
                  href={n.review_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg bg-[#fffdf8] border-2 border-[#18181b] px-3 py-2 flex items-center justify-between gap-2 hover:bg-[#fff0f7] transition"
                >
                  <div className="min-w-0">
                    <div className="font-display text-sm text-[#18181b] truncate">
                      {formatMapName(n.map_name)} — {n.result} {n.score}
                    </div>
                    <div className="text-[10px] font-mono text-[#52525b]">
                      K/D/A {n.kda} · ADR {Number(n.adr || 0).toFixed(1)} · Grade {n.grade}
                    </div>
                  </div>
                  <span className="drawful-btn-ink px-2.5 py-1 text-[9.5px] font-mono font-bold uppercase inline-flex items-center gap-1 shrink-0">
                    Review <ExternalLink className="w-2.5 h-2.5" />
                  </span>
                </a>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Downloaded Demos Section */}
      <section className="drawful-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl text-[#18181b] flex items-center gap-2">
              <FolderDown className="w-5 h-5 text-[#e6007e]" />
              Downloaded Demos ({matches.length})
            </h2>
            <p className="text-xs font-mono text-[#52525b] mt-0.5">
              Compare scores, add custom labels &amp; notes, then click <strong className="text-[#18181b]">Open Demo ↗</strong> to launch 2D Replay &amp; coaching in a new tab.
            </p>
          </div>

          <div className="inline-flex rounded-md border-2 border-[#18181b] overflow-hidden">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`px-2.5 py-1.5 text-xs font-mono font-bold inline-flex items-center gap-1 cursor-pointer ${
                viewMode === 'cards' ? 'bg-[#18181b] text-[#fffdf8]' : 'bg-[#fffdf8] text-[#52525b]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1.5 text-xs font-mono font-bold inline-flex items-center gap-1 border-l-2 border-[#18181b] cursor-pointer ${
                viewMode === 'table' ? 'bg-[#18181b] text-[#fffdf8]' : 'bg-[#fffdf8] text-[#52525b]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Table
            </button>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_auto_auto] gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#71717a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search label, map, score (13-9), tags, notes, or filename..."
              className="drawful-input w-full pl-8 pr-3 py-2 text-xs font-mono"
            />
          </div>

          <select
            value={mapFilter}
            onChange={(e) => setMapFilter(e.target.value)}
            className="drawful-input px-2.5 py-2 text-xs font-mono cursor-pointer"
          >
            <option value="ALL">All Maps</option>
            {uniqueMaps.map((m) => (
              <option key={m} value={m}>{formatMapName(m)}</option>
            ))}
          </select>

          <select
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            className="drawful-input px-2.5 py-2 text-xs font-mono cursor-pointer"
          >
            <option value="ALL">All Tags</option>
            {uniqueTags.map((t) => (
              <option key={t} value={t}>#{t}</option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="drawful-input px-2.5 py-2 text-xs font-mono cursor-pointer"
          >
            <option value="pinned_newest">Sort: Pinned &amp; Newest</option>
            <option value="adr">Sort: Highest ADR</option>
            <option value="percentile">Sort: Best Rating</option>
            <option value="kills">Sort: Most Kills</option>
            <option value="margin">Sort: Win Margin</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              ['ALL', `All (${matches.length})`],
              ['FAV', `★ Pinned (${favCount})`],
              ['WIN', 'Wins'],
              ['LOSS', 'Losses'],
              ['TIE', 'Ties'],
            ].map(([key, text]) => (
              <button
                key={key}
                type="button"
                onClick={() => setResultFilter(key)}
                className={`px-2.5 py-1 rounded-md border-2 text-[10.5px] font-mono font-bold uppercase cursor-pointer ${
                  resultFilter === key
                    ? 'bg-[#18181b] text-[#fffdf8] border-[#18181b]'
                    : 'bg-[#fffdf8] text-[#52525b] border-[#18181b]/25 hover:border-[#18181b]'
                }`}
              >
                {text}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-mono uppercase text-[#52525b]">Color:</span>
            <button
              type="button"
              onClick={() => setColorFilter('ALL')}
              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border cursor-pointer ${
                colorFilter === 'ALL'
                  ? 'bg-[#18181b] text-[#fffdf8] border-[#18181b]'
                  : 'bg-[#fffdf8] text-[#52525b] border-[#18181b]/30'
              }`}
            >
              Any
            </button>
            {COLOR_OPTIONS.filter((c) => c.key).map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setColorFilter(colorFilter === c.key ? 'ALL' : c.key)}
                title={c.label}
                className={`w-5 h-5 rounded-full border-2 cursor-pointer transition ${c.swatch} ${
                  colorFilter === c.key ? 'border-[#18181b] scale-110 ring-2 ring-[#18181b]/30' : 'border-[#18181b]/50'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Empty / Cards / Table */}
        {filteredMatches.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-[#18181b]/30 bg-[#f9f7f2] py-10 px-4 text-center space-y-2">
            <FolderDown className="w-8 h-8 mx-auto text-[#e6007e]" />
            <p className="font-display text-lg text-[#18181b]">
              {matches.length === 0 ? 'No Downloaded Demos Yet' : 'No Demos Match Your Filters'}
            </p>
            <p className="text-xs font-mono text-[#52525b] max-w-md mx-auto">
              {matches.length === 0
                ? 'Drop a CS2 .dem file above or download one of your synced matches below to see scores, label it, and open 2D Replay in a new tab.'
                : 'Clear your search or filter pills to view all downloaded demos.'}
            </p>
          </div>
        ) : viewMode === 'cards' ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredMatches.map((m) => {
              const colorCfg = getColorConfig(m.color_tag)
              const isEditing = editingId === m.id
              const demoReplayUrl = buildDemoTabUrl(m.id, profile?.id, 'replay')
              const demoRoundsUrl = buildDemoTabUrl(m.id, profile?.id, 'rounds')
              const demoInsightsUrl = buildDemoTabUrl(m.id, profile?.id, 'insights')

              return (
                <article key={m.id} className={`${colorCfg.cardClass} overflow-hidden p-4`}>
                  {colorCfg.bar && (
                    <div className={`-mx-4 -mt-4 mb-3 h-2 ${colorCfg.bar}`} />
                  )}

                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-[11px] ${RESULT_BADGE[m.result] || RESULT_BADGE.TIE}`}>
                          {m.result} {m.score_team}-{m.score_enemy}
                        </span>
                        <h3 className="font-display text-xl text-[#18181b] leading-none">
                          {formatMapName(m.map_name)}
                        </h3>
                        <span className="text-[10px] font-mono text-[#52525b]">
                          ({m.total_rounds} rds)
                        </span>
                      </div>

                      {m.custom_label ? (
                        <div className="inline-flex items-center gap-1.5 text-sm font-mono font-bold text-[#e6007e]">
                          <Tag className="w-3.5 h-3.5 shrink-0" />
                          <span className="break-words">{m.custom_label}</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setEditingId(isEditing ? null : m.id)}
                          className="text-[11px] font-mono text-[#71717a] hover:text-[#e6007e] underline cursor-pointer"
                        >
                          + Add custom label
                        </button>
                      )}

                      <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-mono text-[#52525b]">
                        <span>{formatShortDate(m.played_at)}</span>
                        <span>·</span>
                        <span>{m.rank_tier}</span>
                        {m.filename && (
                          <>
                            <span>·</span>
                            <span className="truncate max-w-[170px]" title={m.filename}>{m.filename}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => handleToggleFavorite(e, m)}
                        className="p-1.5 rounded-md border-2 border-[#18181b]/25 bg-[#fffdf8] hover:border-[#18181b] cursor-pointer"
                        title={m.is_favorite ? 'Unpin' : 'Pin favorite'}
                      >
                        <Star className={`w-4 h-4 ${m.is_favorite ? 'fill-[#c99a32] text-[#18181b]' : 'text-[#71717a]'}`} />
                      </button>
                      <span
                        className={`inline-flex items-center justify-center w-8 h-8 rounded border-2 text-sm font-bold font-display ${
                          GRADE_STYLES[m.grade] || GRADE_STYLES.B
                        }`}
                        title={`${formatOrdinal(m.overall_percentile)} percentile`}
                      >
                        {m.grade}
                      </span>
                    </div>
                  </div>

                  {/* Score & KPI Strip */}
                  <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                    <div className="rounded-md bg-[#f6f4ee] border border-[#18181b]/30 py-1.5 px-2">
                      <div className="text-[9px] font-mono uppercase text-[#52525b]">K/D/A</div>
                      <div className="font-mono text-xs font-bold text-[#18181b] mt-0.5">
                        {m.kills}/{m.deaths}/{m.assists}
                      </div>
                    </div>
                    <div className="rounded-md bg-[#f6f4ee] border border-[#18181b]/30 py-1.5 px-2">
                      <div className="text-[9px] font-mono uppercase text-[#52525b]">ADR</div>
                      <div className="font-mono text-xs font-bold text-[#e6007e] mt-0.5">
                        {Number(m.adr || 0).toFixed(1)}
                      </div>
                    </div>
                    <div className="rounded-md bg-[#f6f4ee] border border-[#18181b]/30 py-1.5 px-2">
                      <div className="text-[9px] font-mono uppercase text-[#52525b]">KAST</div>
                      <div className="font-mono text-xs font-bold text-[#18181b] mt-0.5">
                        {Number(m.kast_pct || 0).toFixed(0)}%
                      </div>
                    </div>
                    <div className="rounded-md bg-[#f6f4ee] border border-[#18181b]/30 py-1.5 px-2">
                      <div className="text-[9px] font-mono uppercase text-[#52525b]">HS %</div>
                      <div className="font-mono text-xs font-bold text-[#1f7a44] mt-0.5">
                        {Number(m.hs_pct || 0).toFixed(0)}%
                      </div>
                    </div>
                  </div>

                  {(m.tags?.length > 0 || m.notes) && (
                    <div className="mt-3 space-y-2">
                      {m.tags?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {m.tags.map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => setTagFilter(tagFilter === t ? 'ALL' : t)}
                              className="px-2 py-0.5 rounded bg-[#f0ece1] border border-[#18181b]/35 text-[10px] font-mono font-bold text-[#18181b] hover:border-[#e6007e] cursor-pointer"
                            >
                              #{t}
                            </button>
                          ))}
                        </div>
                      )}
                      {m.notes && (
                        <div className="rounded-md bg-[#fffbf0] border border-[#c99a32] px-3 py-2 text-[11px] font-mono text-[#3f3f46] flex items-start gap-2">
                          <StickyNote className="w-3.5 h-3.5 text-[#c99a32] shrink-0 mt-0.5" />
                          <span className="whitespace-pre-wrap break-words">{m.notes}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Actions: Open Demo in New Tab (2D Replay / Insights) + Customize */}
                  <div className="mt-3.5 pt-3 border-t border-dashed border-[#18181b]/20 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <a
                        href={demoReplayUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="drawful-btn-ink px-3 py-1.5 text-[10.5px] font-mono font-bold uppercase inline-flex items-center gap-1.5"
                      >
                        <MapIcon className="w-3.5 h-3.5 text-[#e6007e]" />
                        2D Replay
                        <ExternalLink className="w-3 h-3 opacity-80" />
                      </a>
                      <a
                        href={demoRoundsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="drawful-btn-magenta px-3 py-1.5 text-[10.5px] font-mono font-bold uppercase inline-flex items-center gap-1"
                      >
                        <ClipboardList className="w-3.5 h-3.5" />
                        Round Coach
                        <ExternalLink className="w-3 h-3 opacity-80" />
                      </a>
                      <a
                        href={demoInsightsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="drawful-btn-paper px-2.5 py-1.5 text-[10.5px] font-mono font-bold uppercase inline-flex items-center gap-1"
                      >
                        Insights
                      </a>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(isEditing ? null : m.id)}
                        className={`px-2.5 py-1.5 rounded-md border-2 text-[10.5px] font-mono font-bold uppercase inline-flex items-center gap-1 cursor-pointer ${
                          isEditing
                            ? 'bg-[#e6007e] text-[#fffdf8] border-[#18181b]'
                            : 'bg-[#fffdf8] text-[#18181b] border-[#18181b]/35 hover:border-[#18181b]'
                        }`}
                      >
                        <Pencil className="w-3 h-3" />
                        {isEditing ? 'Close' : 'Customize'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMatch(m.id)}
                        className="p-1.5 rounded hover:bg-[#fff0ed] text-[#71717a] hover:text-[#b43c2c] cursor-pointer"
                        aria-label="Delete demo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <DemoCustomizeForm
                      match={m}
                      rankTiers={rankTiers}
                      onSaved={(updated) => {
                        onMatchUpdated(updated)
                        setEditingId(null)
                      }}
                      onCancel={() => setEditingId(null)}
                    />
                  )}
                </article>
              )
            })}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border-2 border-[#18181b]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f9f7f2] text-[10px] font-mono font-bold uppercase text-[#52525b] border-b-2 border-[#18181b]/15">
                  <th className="px-3 py-2.5">Pin</th>
                  <th className="px-3 py-2.5">Label &amp; Map</th>
                  <th className="px-3 py-2.5">Score</th>
                  <th className="px-3 py-2.5 text-right">K/D/A</th>
                  <th className="px-3 py-2.5 text-right">ADR</th>
                  <th className="px-3 py-2.5 text-right">KAST</th>
                  <th className="px-3 py-2.5 text-right">Grade</th>
                  <th className="px-4 py-2.5 text-right">Open in New Tab</th>
                </tr>
              </thead>
              <tbody>
                {filteredMatches.map((m) => (
                  <tr key={m.id} className="border-t border-[#18181b]/12 hover:bg-[#f6f4ee]">
                    <td className="px-3 py-2.5">
                      <button type="button" onClick={(e) => handleToggleFavorite(e, m)} className="cursor-pointer">
                        <Star className={`w-4 h-4 ${m.is_favorite ? 'fill-[#c99a32] text-[#18181b]' : 'text-[#a1a1aa]'}`} />
                      </button>
                    </td>
                    <td className="px-3 py-2.5">
                      {m.custom_label && (
                        <div className="text-xs font-mono font-bold text-[#e6007e]">{m.custom_label}</div>
                      )}
                      <div className="font-display text-sm text-[#18181b]">
                        {formatMapName(m.map_name)}
                        <span className="ml-1.5 text-[10px] font-mono text-[#71717a]">{formatShortDate(m.played_at)}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`text-[9.5px] ${RESULT_BADGE[m.result] || RESULT_BADGE.TIE}`}>
                        {m.result} {m.score_team}-{m.score_enemy}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-xs font-mono text-right">{m.kills}/{m.deaths}/{m.assists}</td>
                    <td className="px-3 py-2.5 text-xs font-mono font-bold text-right text-[#e6007e]">{Number(m.adr || 0).toFixed(1)}</td>
                    <td className="px-3 py-2.5 text-xs font-mono text-right">{Number(m.kast_pct || 0).toFixed(0)}%</td>
                    <td className="px-3 py-2.5 text-xs font-display text-right">{m.grade}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1.5">
                      <a
                        href={buildDemoTabUrl(m.id, profile?.id, 'replay')}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="drawful-btn-ink inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono font-bold uppercase"
                      >
                        2D Replay <ExternalLink className="w-3 h-3" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setViewMode('cards')
                          setEditingId(m.id)
                        }}
                        className="drawful-btn-paper px-2 py-1 text-[10px] font-mono font-bold cursor-pointer"
                      >
                        Customize
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMatch(m.id)}
                        className="p-1 rounded hover:bg-[#fff0ed] text-[#71717a] hover:text-[#b43c2c] align-middle cursor-pointer"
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

      {/* Synced / Ready to Download Queue */}
      <section className="drawful-card-gold overflow-hidden">
        <div className="px-5 py-4 border-b-2 border-[#18181b] flex flex-wrap items-center justify-between gap-3 bg-[#fff3d1]">
          <div>
            <h3 className="font-display text-lg text-[#18181b]">
              Synced Matches &amp; Saved Download Links ({pendingCount})
            </h3>
            <p className="text-xs font-mono text-[#52525b] mt-0.5">
              Copy download links or download matches from Steam &amp; Leetify directly.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToSetup}
            className="drawful-btn-paper px-3 py-1.5 text-xs font-mono font-bold cursor-pointer"
          >
            Manage Sync in Setup
          </button>
        </div>

        {pendingCount === 0 ? (
          <div className="py-7 text-center text-xs font-mono text-[#52525b]">
            No pending downloads yet. Paste a download link above or configure Steam / Leetify in Profile Setup.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#fffbf0] text-[10px] font-mono font-bold uppercase text-[#52525b]">
                  <th className="px-4 py-2.5">Source</th>
                  <th className="px-3 py-2.5">Map / Link / Share Code</th>
                  <th className="px-3 py-2.5">Score</th>
                  <th className="px-3 py-2.5">K/D/A</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {savedLinks.map((item) => {
                  const key = `saved-${item.id}`
                  const isCopied = copiedKey === key
                  return (
                    <tr key={key} className="border-t border-[#18181b]/15 text-xs">
                      <td className="px-4 py-3">
                        <span className="drawful-stamp drawful-stamp-magenta text-[9px]">Link</span>
                      </td>
                      <td className="px-3 py-3 font-mono font-bold text-[#18181b] max-w-[320px] truncate" title={item.url}>
                        {item.label || item.url}
                      </td>
                      <td className="px-3 py-3 font-mono text-[#52525b]">Pasted URL</td>
                      <td className="px-3 py-3 font-mono text-[#71717a]">—</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopy(key, item.url)}
                          className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1.5 text-[10px] font-mono font-bold uppercase cursor-pointer"
                        >
                          {isCopied ? <Check className="w-3 h-3 text-[#22864b]" /> : <Copy className="w-3 h-3" />}
                          {isCopied ? 'Copied!' : 'Copy Link'}
                        </button>
                        <a
                          href={item.url}
                          download
                          target="_blank"
                          rel="noreferrer"
                          className="drawful-btn-ink inline-flex items-center gap-1 px-2.5 py-1.5 text-[10px] font-mono font-bold uppercase"
                        >
                          <Download className="w-3 h-3" />
                          Download
                        </a>
                        {onRemoveSavedLink && (
                          <button
                            type="button"
                            onClick={() => onRemoveSavedLink(item.id)}
                            className="p-1.5 rounded hover:bg-[#fff0ed] text-[#71717a] hover:text-[#b43c2c] align-middle cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}

                {leetifyMatches.map((rm, idx) => {
                  const dlKey = `leetify-${rm.id || idx}`
                  const isBusy = downloadingKey === dlKey
                  const copyUrl = rm.replay_url || rm.match_url || ''
                  const isCopied = copiedKey === dlKey
                  return (
                    <tr key={dlKey} className="border-t border-[#18181b]/15 text-xs">
                      <td className="px-4 py-3">
                        <span className="drawful-stamp drawful-stamp-green text-[9px]">Leetify</span>
                      </td>
                      <td className="px-3 py-3 font-display text-sm text-[#18181b]">
                        <span className="inline-flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5 text-[#22864b]" />
                          {formatMapName(rm.map_name || rm.map || 'CS2 Match')}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        {rm.score_display || rm.outcome ? (
                          <span className={`text-[9.5px] ${RESULT_BADGE[rm.outcome] || RESULT_BADGE.TIE}`}>
                            {rm.outcome} {rm.score_display}
                          </span>
                        ) : (
                          <span className="font-mono text-[#71717a]">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 font-mono font-bold text-[#18181b]">
                        {rm.kda_display || '—'}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        {copyUrl && (
                          <button
                            type="button"
                            onClick={() => handleCopy(dlKey, copyUrl)}
                            className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1.5 text-[10px] font-mono font-bold uppercase cursor-pointer"
                          >
                            {isCopied ? <Check className="w-3 h-3 text-[#22864b]" /> : <Copy className="w-3 h-3" />}
                            {isCopied ? 'Copied!' : 'Copy Link'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onDownloadLeetifyMatch && onDownloadLeetifyMatch(rm, dlKey)}
                          className="drawful-btn-ink inline-flex items-center gap-1 px-3 py-1.5 text-[10px] font-mono font-bold uppercase cursor-pointer disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : rm.replay_url ? (
                            <Download className="w-3 h-3" />
                          ) : (
                            <ExternalLink className="w-3 h-3" />
                          )}
                          {isBusy ? 'Downloading...' : rm.replay_url ? 'Download' : 'Open Leetify'}
                        </button>
                      </td>
                    </tr>
                  )
                })}

                {unanalyzedSteam.map((sm) => {
                  const dlKey = `steam-${sm.id}`
                  const isBusy = downloadingKey === dlKey
                  const copyUrl = sm.demo_url || sm.steam_launch_url || sm.share_code
                  const isCopied = copiedKey === dlKey
                  return (
                    <tr key={dlKey} className="border-t border-[#18181b]/15 text-xs">
                      <td className="px-4 py-3">
                        <span className="drawful-stamp drawful-stamp-magenta text-[9px]">Steam</span>
                      </td>
                      <td className="px-3 py-3 font-mono font-bold text-[#18181b] whitespace-nowrap">
                        {sm.share_code}
                      </td>
                      <td className="px-3 py-3 font-mono text-[#52525b]">
                        Match #{sm.match_id_decoded || '—'}
                      </td>
                      <td className="px-3 py-3 font-mono text-[#71717a]">—</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopy(dlKey, copyUrl)}
                          className="drawful-btn-paper inline-flex items-center gap-1 px-2.5 py-1.5 text-[10px] font-mono font-bold uppercase cursor-pointer"
                        >
                          {isCopied ? <Check className="w-3 h-3 text-[#22864b]" /> : <Copy className="w-3 h-3" />}
                          {isCopied ? 'Copied!' : 'Copy Link'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onDownloadSteamMatch && onDownloadSteamMatch(sm)}
                          className="drawful-btn-ink inline-flex items-center gap-1 px-3 py-1.5 text-[10px] font-mono font-bold uppercase cursor-pointer disabled:opacity-50"
                        >
                          {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                          {isBusy ? 'Downloading...' : sm.demo_url ? 'Download' : 'Download in CS2'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
