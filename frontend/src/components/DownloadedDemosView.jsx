import { useMemo, useState } from 'react'
import {
  Check,
  ClipboardPaste,
  Copy,
  Download,
  ExternalLink,
  FolderDown,
  Globe,
  LayoutGrid,
  Link2,
  List,
  Loader2,
  Map as MapIcon,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Star,
  StickyNote,
  Tag,
  Trash2,
  X,
} from 'lucide-react'
import { api, copyTextToClipboard, formatMapName, formatOrdinal, formatShortDate } from '../api'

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

      {/* Pencil Color + Favorite */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <span className="text-[10px] font-mono font-bold uppercase text-[#18181b] block">
            Pencil Color Accent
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

      {/* Quick Tags + Custom Tag Input */}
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
            placeholder="Add custom tag & press Enter..."
            className="drawful-input flex-1 px-2.5 py-1 text-xs font-mono"
          />
          <button
            type="button"
            onClick={addCustomTag}
            className="drawful-btn-paper px-2.5 py-1 text-[10.5px] font-mono font-bold cursor-pointer"
          >
            Add Tag
          </button>
        </div>
      </div>

      {/* Coach Notes */}
      <label className="block">
        <span className="text-[10px] font-mono font-bold uppercase text-[#18181b]">
          Sketchbook Notes
        </span>
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Round timestamps, utility lineups to practice, mistakes to review..."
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
          Save Customizations
        </button>
      </div>
    </form>
  )
}

export default function DownloadedDemosView({
  matches = [],
  steamMatches = [],
  leetifyMatches = [],
  savedLinks = [],
  rankTiers = [],
  defaultRankTier = '10k-15k (Blue)',
  selectedId,
  downloadingKey = '',
  onSelectMatch,
  onOpenReplay,
  onMatchUpdated,
  onDeleteMatch,
  onOpenUpload,
  onOpenSettings,
  onDownloadSteamMatch,
  onDownloadLeetifyMatch,
  onPasteDownloadLink,
  onRemoveSavedLink,
}) {
  const [search, setSearch] = useState('')
  const [resultFilter, setResultFilter] = useState('ALL') // ALL | FAV | WIN | LOSS | TIE
  const [mapFilter, setMapFilter] = useState('ALL')
  const [tagFilter, setTagFilter] = useState('ALL')
  const [colorFilter, setColorFilter] = useState('ALL')
  const [sortBy, setSortBy] = useState('pinned_newest')
  const [viewMode, setViewMode] = useState('cards') // cards | table
  const [editingId, setEditingId] = useState(null)

  const [pastedLink, setPastedLink] = useState('')
  const [linkRankTier, setLinkRankTier] = useState(defaultRankTier)
  const [pasteBusy, setPasteBusy] = useState(false)
  const [pasteError, setPasteError] = useState('')
  const [copiedKey, setCopiedKey] = useState('')

  const handleCopy = async (key, text) => {
    const ok = await copyTextToClipboard(text)
    if (ok) {
      setCopiedKey(key)
      setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 1800)
    }
  }

  const handleClipboardPaste = async () => {
    setPasteError('')
    try {
      if (navigator?.clipboard?.readText) {
        const txt = await navigator.clipboard.readText()
        if (txt?.trim()) {
          setPastedLink(txt.trim())
          return
        }
      }
      setPasteError('Clipboard is empty or blocked — press Ctrl+V directly inside the box.')
    } catch {
      setPasteError('Browser blocked clipboard read — press Ctrl+V directly inside the box.')
    }
  }

  const handlePasteSubmit = async (e) => {
    e.preventDefault()
    if (!pastedLink.trim() || !onPasteDownloadLink) return
    setPasteBusy(true)
    setPasteError('')
    try {
      await onPasteDownloadLink(pastedLink.trim(), linkRankTier)
      setPastedLink('')
    } catch (err) {
      setPasteError(err.message || 'Could not process that download link.')
    } finally {
      setPasteBusy(false)
    }
  }

  const uniqueMaps = useMemo(
    () => Array.from(new Set(matches.map((m) => m.map_name).filter(Boolean))).sort(),
    [matches],
  )
  const uniqueTags = useMemo(() => {
    const set = new Set()
    for (const m of matches) {
      for (const t of m.tags || []) set.add(t)
    }
    return Array.from(set).sort()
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
        const scoreStr = `${m.score_team}-${m.score_enemy}`
        const hay = [
          m.custom_label,
          formatMapName(m.map_name),
          m.map_name,
          m.filename,
          m.notes,
          m.rank_tier,
          m.result,
          scoreStr,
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
      if (sortBy === 'margin') {
        return (b.score_team - b.score_enemy) - (a.score_team - a.score_enemy)
      }
      return 0
    })
  }, [matches, search, resultFilter, mapFilter, tagFilter, colorFilter, sortBy])

  const handleToggleFavorite = async (e, match) => {
    e.stopPropagation()
    try {
      const updated = await api.updateMatch(match.id, { is_favorite: !match.is_favorite })
      onMatchUpdated(updated)
    } catch {
      // ignore
    }
  }

  const favCount = matches.filter((m) => m.is_favorite).length
  const unanalyzedSteam = steamMatches.filter((sm) => sm.status !== 'ANALYZED')
  const pendingCount = unanalyzedSteam.length + leetifyMatches.length + savedLinks.length

  return (
    <div className="space-y-5">
      {/* Paste Download Link Bar */}
      <form onSubmit={handlePasteSubmit} className="drawful-card-magenta p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base text-[#18181b] flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#e6007e]" />
              Paste a Demo Download Link or Share Code
            </h3>
            <p className="text-[11px] font-mono text-[#52525b] mt-0.5">
              Paste a direct <code className="font-bold text-[#18181b]">.dem</code> / <code className="font-bold text-[#18181b]">.dem.bz2</code> URL, a <code className="font-bold text-[#e6007e]">steam://</code> download link, or a <code className="font-bold text-[#e6007e]">CSGO-...</code> code.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClipboardPaste}
            className="drawful-btn-paper px-2.5 py-1.5 text-[10.5px] font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ClipboardPaste className="w-3.5 h-3.5 text-[#e6007e]" />
            Paste from Clipboard
          </button>
        </div>

        {pasteError && (
          <div className="rounded-md border-2 border-[#b43c2c] bg-[#fff0ed] px-3 py-1.5 text-[11px] font-mono text-[#8f2418]">
            {pasteError}
          </div>
        )}

        <div className="flex flex-col md:flex-row gap-2">
          <input
            type="text"
            value={pastedLink}
            onChange={(e) => setPastedLink(e.target.value)}
            placeholder="https://replay.../match.dem.bz2  or  steam://rungame/730/...  or  CSGO-xxxxx-..."
            className="drawful-input flex-1 px-3 py-2 text-xs font-mono"
          />
          <select
            value={linkRankTier}
            onChange={(e) => setLinkRankTier(e.target.value)}
            className="drawful-input px-2.5 py-2 text-xs font-mono cursor-pointer"
            aria-label="Rank tier for pasted demo"
          >
            {rankTiers.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <button
            type="submit"
            disabled={pasteBusy || !pastedLink.trim()}
            className="drawful-btn-ink px-4 py-2 font-mono text-xs font-bold uppercase inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
          >
            {pasteBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            {pasteBusy ? 'Importing...' : 'Download / Add Link'}
          </button>
        </div>
      </form>

      {/* Header + Toolbar */}
      <section className="drawful-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl text-[#18181b] flex items-center gap-2">
              <FolderDown className="w-5 h-5 text-[#e6007e]" />
              Downloaded Demos
            </h2>
            <p className="text-xs font-mono text-[#52525b] mt-0.5">
              Compare scores at a glance, add custom labels, pin favorites, color-code cards, and attach coaching notes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-md border-2 border-[#18181b] overflow-hidden">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`px-2.5 py-1.5 text-xs font-mono font-bold inline-flex items-center gap-1 cursor-pointer ${
                  viewMode === 'cards' ? 'bg-[#18181b] text-[#fffdf8]' : 'bg-[#fffdf8] text-[#52525b]'
                }`}
                title="Sketch Cards"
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
                title="Score Table"
              >
                <List className="w-3.5 h-3.5" />
                Table
              </button>
            </div>
            <button
              type="button"
              onClick={onOpenUpload}
              className="drawful-btn-magenta inline-flex items-center gap-1.5 px-3.5 py-1.5 font-mono text-xs font-bold uppercase cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Import .dem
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
              placeholder="Search label, map, score (13-9), tag, notes, or filename..."
              className="drawful-input w-full pl-8 pr-3 py-2 text-xs font-mono"
            />
          </div>

          <select
            value={mapFilter}
            onChange={(e) => setMapFilter(e.target.value)}
            className="drawful-input px-2.5 py-2 text-xs font-mono cursor-pointer"
            aria-label="Filter by map"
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
            aria-label="Filter by tag"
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
            aria-label="Sort demos"
          >
            <option value="pinned_newest">Sort: Pinned &amp; Newest</option>
            <option value="adr">Sort: Highest ADR</option>
            <option value="percentile">Sort: Best Overall %ile</option>
            <option value="kills">Sort: Most Kills</option>
            <option value="margin">Sort: Biggest Win Margin</option>
          </select>
        </div>

        {/* Result & Color Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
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
                className={`px-2.5 py-1 rounded-md border-2 text-[10.5px] font-mono font-bold uppercase cursor-pointer transition ${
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
            <span className="text-[10px] font-mono uppercase text-[#52525b] mr-0.5">Color:</span>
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
                title={`Filter by ${c.label}`}
                className={`w-5 h-5 rounded-full border-2 cursor-pointer transition ${c.swatch} ${
                  colorFilter === c.key ? 'border-[#18181b] scale-110 ring-2 ring-[#18181b]/30' : 'border-[#18181b]/50'
                }`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Downloaded Demos Grid / Table */}
      {filteredMatches.length === 0 ? (
        <div className="drawful-card p-10 text-center space-y-3">
          <FolderDown className="w-8 h-8 mx-auto text-[#e6007e]" />
          <h3 className="font-display text-lg text-[#18181b]">
            {matches.length === 0 ? 'No Downloaded Demos Yet' : 'No Demos Match Your Filters'}
          </h3>
          <p className="text-xs font-mono text-[#52525b] max-w-md mx-auto">
            {matches.length === 0
              ? 'Download a synced match below or import a local .dem file to see full scores, label matches, and customize your library.'
              : 'Try clearing your search or filter pills.'}
          </p>
        </div>
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filteredMatches.map((m) => {
            const colorCfg = getColorConfig(m.color_tag)
            const isEditing = editingId === m.id
            const isSelected = m.id === selectedId

            return (
              <article
                key={m.id}
                className={`${colorCfg.cardClass} overflow-hidden p-4 transition ${
                  isSelected ? 'ring-2 ring-[#e6007e] ring-offset-2 ring-offset-[#f6f4ee]' : ''
                }`}
              >
                {colorCfg.bar && (
                  <div className={`-mx-4 -mt-4 mb-3 h-2 ${colorCfg.bar}`} />
                )}

                {/* Top Row: Score + Map + Label + Star + Grade */}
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
                        + Add a custom label to identify this demo
                      </button>
                    )}

                    <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-mono text-[#52525b]">
                      <span>{formatShortDate(m.played_at)}</span>
                      <span>·</span>
                      <span>{m.rank_tier}</span>
                      {m.filename && (
                        <>
                          <span>·</span>
                          <span className="truncate max-w-[180px]" title={m.filename}>
                            {m.filename}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => handleToggleFavorite(e, m)}
                      className="p-1.5 rounded-md border-2 border-[#18181b]/25 bg-[#fffdf8] hover:border-[#18181b] cursor-pointer"
                      title={m.is_favorite ? 'Unpin favorite' : 'Pin favorite'}
                      aria-label="Toggle favorite"
                    >
                      <Star
                        className={`w-4 h-4 ${
                          m.is_favorite ? 'fill-[#c99a32] text-[#18181b]' : 'text-[#71717a]'
                        }`}
                      />
                    </button>
                    <span
                      className={`inline-flex items-center justify-center w-8 h-8 rounded border-2 text-sm font-bold font-display ${
                        GRADE_STYLES[m.grade] || GRADE_STYLES.B
                      }`}
                      title={`${formatOrdinal(m.overall_percentile)} percentile overall`}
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

                {/* Tags & Notes */}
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

                {/* Action Footer */}
                <div className="mt-3.5 pt-3 border-t border-dashed border-[#18181b]/20 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectMatch(m.id)}
                      className="drawful-btn-ink px-3 py-1.5 text-[10.5px] font-mono font-bold uppercase inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      Coach View
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenReplay(m.id)}
                      className="drawful-btn-paper px-3 py-1.5 text-[10.5px] font-mono font-bold uppercase inline-flex items-center gap-1 cursor-pointer"
                    >
                      <MapIcon className="w-3 h-3 text-[#e6007e]" />
                      2D Replay
                    </button>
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
                      {isEditing ? 'Close' : 'Label & Customize'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMatch(m.id)}
                      className="p-1.5 rounded hover:bg-[#fff0ed] text-[#71717a] hover:text-[#b43c2c] transition cursor-pointer"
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
        /* Compact Score Table View */
        <section className="drawful-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f9f7f2] text-[10px] font-mono font-bold uppercase tracking-wider text-[#52525b] border-b-2 border-[#18181b]/15">
                  <th className="px-3 py-2.5">Pin</th>
                  <th className="px-3 py-2.5">Label &amp; Map</th>
                  <th className="px-3 py-2.5">Score</th>
                  <th className="px-3 py-2.5 text-right">K/D/A</th>
                  <th className="px-3 py-2.5 text-right">ADR</th>
                  <th className="px-3 py-2.5 text-right">KAST</th>
                  <th className="px-3 py-2.5 text-right">Overall</th>
                  <th className="px-3 py-2.5">Tags</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredMatches.map((m) => (
                  <tr
                    key={m.id}
                    onClick={() => onSelectMatch(m.id)}
                    className={`border-t border-[#18181b]/12 cursor-pointer transition ${
                      m.id === selectedId ? 'bg-[#fff0f7]' : 'hover:bg-[#f6f4ee]'
                    }`}
                  >
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        onClick={(e) => handleToggleFavorite(e, m)}
                        className="cursor-pointer"
                        aria-label="Pin favorite"
                      >
                        <Star className={`w-4 h-4 ${m.is_favorite ? 'fill-[#c99a32] text-[#18181b]' : 'text-[#a1a1aa]'}`} />
                      </button>
                    </td>
                    <td className="px-3 py-3">
                      {m.custom_label && (
                        <div className="text-xs font-mono font-bold text-[#e6007e]">{m.custom_label}</div>
                      )}
                      <div className="font-display text-sm text-[#18181b]">
                        {formatMapName(m.map_name)}
                        <span className="ml-1.5 text-[10px] font-mono text-[#71717a]">{formatShortDate(m.played_at)}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`text-[9.5px] ${RESULT_BADGE[m.result] || RESULT_BADGE.TIE}`}>
                        {m.result} {m.score_team}-{m.score_enemy}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-xs font-mono text-right text-[#18181b]">
                      {m.kills}/{m.deaths}/{m.assists}
                    </td>
                    <td className="px-3 py-3 text-xs font-mono font-bold text-right text-[#e6007e]">
                      {Number(m.adr || 0).toFixed(1)}
                    </td>
                    <td className="px-3 py-3 text-xs font-mono text-right text-[#18181b]">
                      {Number(m.kast_pct || 0).toFixed(0)}%
                    </td>
                    <td className="px-3 py-3 text-xs font-display text-right text-[#1f7a44]">
                      {formatOrdinal(m.overall_percentile)}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1">
                        {(m.tags || []).slice(0, 2).map((t) => (
                          <span key={t} className="px-1.5 py-0.5 rounded bg-[#f0ece1] border border-[#18181b]/30 text-[9px] font-mono font-bold">
                            #{t}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setViewMode('cards')
                          setEditingId(m.id)
                        }}
                        className="drawful-btn-paper px-2 py-1 text-[10px] font-mono font-bold cursor-pointer"
                      >
                        Customize
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onDeleteMatch(m.id)
                        }}
                        className="p-1.5 rounded hover:bg-[#fff0ed] text-[#71717a] hover:text-[#b43c2c] align-middle cursor-pointer"
                        aria-label="Delete demo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Pending / Synced Matches Ready to Download */}
      <section className="drawful-card-gold overflow-hidden">
        <div className="px-5 py-4 border-b-2 border-[#18181b] flex flex-wrap items-center justify-between gap-3 bg-[#fff3d1]">
          <div>
            <h3 className="font-display text-lg text-[#18181b]">
              Synced Matches Ready to Download ({pendingCount})
            </h3>
            <p className="text-xs font-mono text-[#52525b] mt-0.5">
              See scores from Leetify &amp; Steam share codes, download directly, then import `.dem` files to analyze &amp; label them above.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="drawful-btn-paper px-3 py-1.5 text-xs font-mono font-bold cursor-pointer"
          >
            Manage Sync
          </button>
        </div>

        {pendingCount === 0 ? (
          <div className="py-7 text-center text-xs font-mono text-[#52525b]">
            No pending Steam or Leetify matches right now. Connect them in Settings to see upcoming demos here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#fffbf0] text-[10px] font-mono font-bold uppercase text-[#52525b]">
                  <th className="px-4 py-2.5">Source</th>
                  <th className="px-3 py-2.5">Map / Share Code</th>
                  <th className="px-3 py-2.5">Score</th>
                  <th className="px-3 py-2.5">K/D/A</th>
                  <th className="px-4 py-2.5 text-right">Download</th>
                </tr>
              </thead>
              <tbody>
                {savedLinks.map((item) => {
                  const copyId = `saved-${item.id}`
                  const isCopied = copiedKey === copyId
                  return (
                    <tr key={copyId} className="border-t border-[#18181b]/15 text-xs">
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
                          onClick={() => handleCopy(copyId, item.url)}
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
                            aria-label="Remove saved link"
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
                    <tr key={`dl-lf-${rm.id || idx}`} className="border-t border-[#18181b]/15 text-xs">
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
                          className="drawful-btn-ink inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-mono font-bold uppercase cursor-pointer disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : rm.replay_url ? (
                            <Download className="w-3 h-3" />
                          ) : (
                            <ExternalLink className="w-3 h-3" />
                          )}
                          {isBusy ? 'Downloading...' : rm.replay_url ? 'Download Demo' : 'Open on Leetify'}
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
                    <tr key={`dl-sm-${sm.id}`} className="border-t border-[#18181b]/15 text-xs">
                      <td className="px-4 py-3">
                        <span className="drawful-stamp drawful-stamp-magenta text-[9px]">Steam</span>
                      </td>
                      <td className="px-3 py-3 font-mono font-bold text-[#18181b] whitespace-nowrap">
                        {sm.share_code}
                      </td>
                      <td className="px-3 py-3 font-mono text-[#52525b]">
                        Match #{sm.match_id_decoded || '—'}
                      </td>
                      <td className="px-3 py-3 font-mono text-[#71717a]">
                        Score after .dem import
                      </td>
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
                          className="drawful-btn-ink inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-mono font-bold uppercase cursor-pointer disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Download className="w-3 h-3" />
                          )}
                          {isBusy ? 'Downloading...' : sm.demo_url ? 'Download Demo' : 'Download in CS2'}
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
