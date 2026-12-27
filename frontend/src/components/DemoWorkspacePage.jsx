import { useCallback, useEffect, useState } from 'react'
import {
  ArrowLeft,
  BarChart3,
  Check,
  Loader2,
  Map as MapIcon,
  Pencil,
  Star,
  Tag,
  Users,
  X,
} from 'lucide-react'
import {
  api,
  formatMapName,
  formatShortDate,
  ordinalSuffix,
} from '../api'
import CoachingCards from './CoachingCards'
import MatchDetailsTabs from './MatchDetailsTabs'
import RadarComparisonChart from './RadarComparisonChart'
import Replay2DViewer from './Replay2DViewer'

const CROSSHAIR_URL = `${import.meta.env.BASE_URL}assets/drawful/doodle-crosshair.png`

const RESULT_BADGE = {
  WIN: 'drawful-stamp drawful-stamp-green',
  LOSS: 'drawful-stamp drawful-stamp-coral',
  TIE: 'drawful-stamp text-[#52525b] bg-[#f3efe4]',
}

const COLOR_OPTIONS = [
  { key: '', label: 'Paper', swatch: 'bg-[#fffdf8]' },
  { key: 'magenta', label: 'Magenta', swatch: 'bg-[#e6007e]' },
  { key: 'green', label: 'Winner', swatch: 'bg-[#22864b]' },
  { key: 'coral', label: 'Coral', swatch: 'bg-[#c86455]' },
  { key: 'gold', label: 'Pencil', swatch: 'bg-[#c99a32]' },
  { key: 'blue', label: 'CT Blue', swatch: 'bg-[#2563eb]' },
]

const PRESET_TAGS = ['Clutch', '5-Stack', 'SoloQ', 'VOD Review', 'ACE', 'Comeback', 'Warmup', 'Good Util']

export default function DemoWorkspacePage({
  matchId,
  initialTab = 'replay',
  rankTiers = [],
}) {
  const [activeTab, setActiveTab] = useState(
    ['replay', 'insights', 'scoreboard', 'customize'].includes(initialTab) ? initialTab : 'replay',
  )
  const [matchDetail, setMatchDetail] = useState(null)
  const [insights, setInsights] = useState(null)
  const [compareTier, setCompareTier] = useState('10k-15k (Blue)')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Inline customization state
  const [label, setLabel] = useState('')
  const [colorTag, setColorTag] = useState('')
  const [tags, setTags] = useState([])
  const [tagInput, setTagInput] = useState('')
  const [notes, setNotes] = useState('')
  const [isFavorite, setIsFavorite] = useState(false)
  const [savingMeta, setSavingMeta] = useState(false)
  const [savedNotice, setSavedNotice] = useState('')

  const loadDemo = useCallback(async (tierOverride) => {
    setLoading(true)
    setError('')
    try {
      const detail = await api.getMatch(matchId)
      const tier = tierOverride || detail.rank_tier || '10k-15k (Blue)'
      const ins = await api.getMatchInsights(matchId, tier)
      setMatchDetail(detail)
      setInsights(ins)
      setCompareTier(tier)
      setLabel(detail.custom_label || '')
      setColorTag(detail.color_tag || '')
      setTags(Array.isArray(detail.tags) ? detail.tags : [])
      setNotes(detail.notes || '')
      setIsFavorite(Boolean(detail.is_favorite))
      document.title = `${detail.custom_label || formatMapName(detail.map_name)} (${detail.score_team}-${detail.score_enemy}) · CS2 Replay Coach 2`
    } catch (err) {
      setError(err.message || 'Could not load this demo.')
    } finally {
      setLoading(false)
    }
  }, [matchId])

  useEffect(() => {
    loadDemo()
  }, [loadDemo])

  const handleChangeTier = async (newTier) => {
    setCompareTier(newTier)
    try {
      const ins = await api.getMatchInsights(matchId, newTier)
      setInsights(ins)
    } catch {
      // ignore
    }
  }

  const handleSaveCustom = async (e) => {
    e.preventDefault()
    setSavingMeta(true)
    setSavedNotice('')
    try {
      const updated = await api.updateMatch(matchId, {
        custom_label: label,
        color_tag: colorTag,
        tags,
        notes,
        is_favorite: isFavorite,
        rank_tier: compareTier,
      })
      setMatchDetail((prev) => (prev ? { ...prev, ...updated } : prev))
      setSavedNotice('Saved demo label & customizations!')
    } catch (err) {
      setError(err.message || 'Could not save customizations.')
    } finally {
      setSavingMeta(false)
    }
  }

  const toggleTag = (t) => {
    const exists = tags.some((x) => x.toLowerCase() === t.toLowerCase())
    if (exists) setTags(tags.filter((x) => x.toLowerCase() !== t.toLowerCase()))
    else if (tags.length < 12) setTags([...tags, t])
  }

  const addCustomTag = () => {
    const cleaned = tagInput.trim().slice(0, 28)
    if (!cleaned) return
    if (!tags.some((x) => x.toLowerCase() === cleaned.toLowerCase()) && tags.length < 12) {
      setTags([...tags, cleaned])
    }
    setTagInput('')
  }

  const dashboardHref = `${window.location.origin}${window.location.pathname}`

  if (loading) {
    return (
      <div className="drawful-paper min-h-screen flex flex-col items-center justify-center gap-3 text-[#52525b]">
        <Loader2 className="w-6 h-6 animate-spin text-[#e6007e]" />
        <span className="text-xs font-mono font-bold uppercase">Opening Demo Workspace...</span>
      </div>
    )
  }

  if (error || !matchDetail) {
    return (
      <div className="drawful-paper min-h-screen flex items-center justify-center p-4">
        <div className="drawful-card max-w-md w-full p-6 text-center space-y-4">
          <h2 className="font-display text-xl text-[#b43c2c]">Demo Not Found</h2>
          <p className="text-xs font-mono text-[#52525b]">
            {error || 'This demo may have been deleted or belongs to a different browser session.'}
          </p>
          <a
            href={dashboardHref}
            className="drawful-btn-ink inline-flex items-center gap-1.5 px-4 py-2 font-mono text-xs font-bold uppercase"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to CS2 Replay Coach
          </a>
        </div>
      </div>
    )
  }

  return (
    <div className="drawful-paper min-h-screen text-[#18181b] flex flex-col">
      {/* Dedicated Demo Tab Top Bar */}
      <header className="sticky top-0 z-30 border-b-2 border-[#18181b] bg-[#f6f4ee]/95 backdrop-blur-sm px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img src={CROSSHAIR_URL} alt="" className="w-9 h-9 object-contain ink-blend shrink-0" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl text-[#18181b] leading-none">
                {formatMapName(matchDetail.map_name)}
              </h1>
              <span className={`text-[10px] ${RESULT_BADGE[matchDetail.result] || RESULT_BADGE.TIE}`}>
                {matchDetail.result} {matchDetail.score_team}-{matchDetail.score_enemy}
              </span>
              {matchDetail.custom_label && (
                <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-[#e6007e]">
                  <Tag className="w-3 h-3" />
                  {matchDetail.custom_label}
                </span>
              )}
            </div>
            <p className="text-[10.5px] font-mono text-[#52525b] mt-1">
              {matchDetail.focus_player_name} · {formatShortDate(matchDetail.played_at)} · {matchDetail.total_rounds} rounds
            </p>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-1.5">
          {[
            { key: 'replay', label: '2D Replay', icon: MapIcon },
            { key: 'insights', label: 'Coach Insights', icon: BarChart3 },
            { key: 'scoreboard', label: 'Scoreboard', icon: Users },
            { key: 'customize', label: 'Label & Notes', icon: Pencil },
          ].map(({ key, label: tabLabel, icon: Icon }) => {
            const active = activeTab === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`px-3 py-1.5 rounded-md border-2 font-mono text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer transition ${
                  active
                    ? 'bg-[#18181b] text-[#fffdf8] border-[#18181b] shadow-[2px_2px_0_#e6007e]'
                    : 'bg-[#fffdf8] text-[#52525b] border-[#18181b]/30 hover:border-[#18181b]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tabLabel}
              </button>
            )
          })}
        </nav>

        <div className="flex items-center gap-2">
          <select
            value={compareTier}
            onChange={(e) => handleChangeTier(e.target.value)}
            className="drawful-input px-2.5 py-1.5 text-xs font-mono cursor-pointer"
            aria-label="Compare against rank tier"
          >
            {rankTiers.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <a
            href={dashboardHref}
            className="drawful-btn-paper px-3 py-1.5 text-xs font-mono font-bold uppercase inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Home
          </a>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 lg:p-6 space-y-5">
        {/* Compact Pencil KPI Bar */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="drawful-pencil-pill bg-[#c86455] text-[#fffdf8] p-3 text-center">
            <div className="text-[9.5px] font-mono font-bold uppercase opacity-90">K/D/A</div>
            <div className="font-display text-xl mt-0.5">
              {matchDetail.kills}/{matchDetail.deaths}/{matchDetail.assists}
            </div>
          </div>
          <div className="drawful-pencil-pill bg-[#cc6d84] text-[#fffdf8] p-3 text-center">
            <div className="text-[9.5px] font-mono font-bold uppercase opacity-90">ADR</div>
            <div className="font-display text-xl mt-0.5">{Number(matchDetail.adr || 0).toFixed(1)}</div>
          </div>
          <div className="drawful-pencil-pill bg-[#22864b] text-[#fffdf8] p-3 text-center">
            <div className="text-[9.5px] font-mono font-bold uppercase opacity-90">KAST %</div>
            <div className="font-display text-xl mt-0.5">{Number(matchDetail.kast_pct || 0).toFixed(1)}%</div>
          </div>
          <div className="drawful-pencil-pill bg-[#c99a32] text-[#18181b] p-3 text-center">
            <div className="text-[9.5px] font-mono font-bold uppercase opacity-80">Overall vs {compareTier.split(' ')[0]}</div>
            <div className="font-display text-xl mt-0.5">
              {insights ? `${insights.overall_percentile.toFixed(0)}${ordinalSuffix(insights.overall_percentile)}` : '—'}
            </div>
          </div>
        </section>

        {activeTab === 'replay' && (
          <Replay2DViewer matchDetail={matchDetail} />
        )}

        {activeTab === 'insights' && insights && (
          <div className="space-y-5">
            <div className="drawful-card p-4 text-xs font-mono text-[#3f3f46]">
              <strong className="text-[#e6007e] uppercase mr-2">Coach Takeaway:</strong>
              {insights.summary}
            </div>
            <RadarComparisonChart stats={insights.stats} comparedRankTier={insights.compared_rank_tier} />
            <CoachingCards strengths={insights.strengths} focusAreas={insights.focus_areas} />
            <MatchDetailsTabs insights={insights} matchDetail={matchDetail} initialTab="breakdown" />
          </div>
        )}

        {activeTab === 'scoreboard' && insights && (
          <MatchDetailsTabs insights={insights} matchDetail={matchDetail} initialTab="scoreboard" />
        )}

        {activeTab === 'customize' && (
          <form onSubmit={handleSaveCustom} className="drawful-card p-6 max-w-2xl mx-auto space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl text-[#18181b]">
                Label &amp; Customize This Demo
              </h2>
              <button
                type="button"
                onClick={() => setIsFavorite((v) => !v)}
                className={`px-3 py-1.5 rounded-md border-2 text-xs font-mono font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  isFavorite
                    ? 'bg-[#fff3d1] border-[#18181b] text-[#18181b]'
                    : 'bg-[#fffdf8] border-[#18181b]/35 text-[#52525b]'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-[#c99a32] text-[#18181b]' : ''}`} />
                {isFavorite ? 'Pinned Favorite' : 'Pin Favorite'}
              </button>
            </div>

            {savedNotice && (
              <div className="rounded-md border-2 border-[#22864b] bg-[#f4fbf6] px-3 py-2 text-xs font-mono text-[#1f7a44]">
                {savedNotice}
              </div>
            )}

            <label className="block">
              <span className="text-[10.5px] font-mono font-bold uppercase text-[#18181b]">Custom Label</span>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. 5-Stack Comeback / Clutch on B"
                maxLength={80}
                className="drawful-input mt-1 w-full px-3 py-2 text-xs font-mono"
              />
            </label>

            <div className="space-y-1.5">
              <span className="text-[10.5px] font-mono font-bold uppercase text-[#18181b] block">Pencil Color</span>
              <div className="flex flex-wrap gap-1.5">
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c.key || 'paper'}
                    type="button"
                    onClick={() => setColorTag(c.key)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border-2 text-xs font-mono font-bold cursor-pointer ${
                      colorTag === c.key
                        ? 'bg-[#18181b] text-[#fffdf8] border-[#18181b]'
                        : 'bg-[#fffdf8] text-[#3f3f46] border-[#18181b]/30'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full border border-[#18181b] ${c.swatch}`} />
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[10.5px] font-mono font-bold uppercase text-[#18181b] block">Tags</span>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_TAGS.map((pt) => {
                  const active = tags.some((x) => x.toLowerCase() === pt.toLowerCase())
                  return (
                    <button
                      key={pt}
                      type="button"
                      onClick={() => toggleTag(pt)}
                      className={`px-2 py-0.5 rounded text-xs font-mono font-bold border cursor-pointer ${
                        active
                          ? 'bg-[#e6007e] text-[#fffdf8] border-[#18181b]'
                          : 'bg-[#fffdf8] text-[#52525b] border-[#18181b]/30'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}{pt}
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
                      className="px-2 py-0.5 rounded text-xs font-mono font-bold border bg-[#18181b] text-[#fffdf8] border-[#18181b] inline-flex items-center gap-1 cursor-pointer"
                    >
                      #{custom} <X className="w-3 h-3" />
                    </button>
                  ))}
              </div>
              <div className="flex gap-2 pt-1">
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
                  placeholder="Add custom tag..."
                  className="drawful-input flex-1 px-3 py-1.5 text-xs font-mono"
                />
                <button type="button" onClick={addCustomTag} className="drawful-btn-paper px-3 py-1.5 text-xs font-mono font-bold cursor-pointer">
                  Add
                </button>
              </div>
            </div>

            <label className="block">
              <span className="text-[10.5px] font-mono font-bold uppercase text-[#18181b]">Sketchbook Notes</span>
              <textarea
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Write round timestamps, coaching takeaways, utility mistakes..."
                className="drawful-input mt-1 w-full px-3 py-2 text-xs font-mono"
              />
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingMeta}
                className="drawful-btn-magenta px-5 py-2 font-mono text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
              >
                {savingMeta ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                Save Customizations
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  )
}
