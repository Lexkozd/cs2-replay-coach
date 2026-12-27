import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Check,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Map as MapIcon,
  Pencil,
  Play,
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
import { analyzeRoundsForCoach } from '../utils/roundCoach'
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

const VERDICT_STYLE = {
  GREAT: { card: 'drawful-card-green', badge: 'drawful-stamp drawful-stamp-green', label: 'Great Round' },
  SOLID: { card: 'drawful-card', badge: 'drawful-stamp text-[#2563eb] bg-[#eff6ff]', label: 'Solid' },
  MISTAKE: { card: 'drawful-card-coral', badge: 'drawful-stamp drawful-stamp-coral', label: 'Fix / Mistake' },
  QUIET: { card: 'drawful-card', badge: 'drawful-stamp text-[#52525b] bg-[#f3efe4]', label: 'Quiet' },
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
    ['replay', 'rounds', 'insights', 'scoreboard', 'customize'].includes(initialTab)
      ? initialTab
      : 'replay',
  )
  const [replayRoundIdx, setReplayRoundIdx] = useState(0)
  const [roundFilter, setRoundFilter] = useState('ALL') // ALL | GREAT | MISTAKE

  const [matchDetail, setMatchDetail] = useState(null)
  const [insights, setInsights] = useState(null)
  const [replayData, setReplayData] = useState(null)
  const [compareTier, setCompareTier] = useState('10k-15k (Blue)')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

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
      const [ins, rData] = await Promise.all([
        api.getMatchInsights(matchId, tier),
        api.getMatchReplay(matchId).catch(() => null),
      ])
      setMatchDetail(detail)
      setInsights(ins)
      setReplayData(rData)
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

  const roundCoach = useMemo(
    () => analyzeRoundsForCoach(replayData, matchDetail),
    [replayData, matchDetail],
  )

  const filteredRounds = useMemo(() => {
    if (!roundCoach) return []
    if (roundFilter === 'GREAT') return roundCoach.rounds.filter((r) => r.verdict === 'GREAT')
    if (roundFilter === 'MISTAKE') return roundCoach.rounds.filter((r) => r.verdict === 'MISTAKE')
    return roundCoach.rounds
  }, [roundCoach, roundFilter])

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

  const jumpToRoundReplay = (idx) => {
    setReplayRoundIdx(idx)
    setActiveTab('replay')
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
            { key: 'rounds', label: 'Round Coach', icon: ClipboardList },
            { key: 'insights', label: 'Insights', icon: BarChart3 },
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
          <Replay2DViewer matchDetail={matchDetail} initialRoundIdx={replayRoundIdx} />
        )}

        {/* ROUND-BY-ROUND COACH TAB */}
        {activeTab === 'rounds' && (
          <div className="space-y-4">
            {!roundCoach ? (
              <div className="drawful-card p-10 text-center space-y-2">
                <ClipboardList className="w-8 h-8 mx-auto text-[#e6007e]" />
                <h2 className="font-display text-xl text-[#18181b]">Round Telemetry Unavailable</h2>
                <p className="text-xs font-mono text-[#52525b]">
                  Re-upload the CS2 <code className="text-[#e6007e] font-bold">.dem</code> file to generate round-by-round coaching &amp; 2D replay telemetry.
                </p>
              </div>
            ) : (
              <>
                {/* Round Coach Summary + Filter Bar */}
                <section className="drawful-card p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-2xl text-[#18181b]">
                        Round-by-Round Coach — {roundCoach.focusPlayerName}
                      </h2>
                      <p className="text-xs font-mono text-[#52525b] mt-0.5">
                        Every round broken down into what you did right and what to fix, with 1-click jump to 2D Replay.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        ['ALL', `All (${roundCoach.totalRounds})`],
                        ['GREAT', `Great (${roundCoach.greatRounds})`],
                        ['MISTAKE', `Fix / Mistakes (${roundCoach.mistakeRounds})`],
                      ].map(([key, text]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setRoundFilter(key)}
                          className={`px-3 py-1.5 rounded-md border-2 text-xs font-mono font-bold uppercase cursor-pointer ${
                            roundFilter === key
                              ? 'bg-[#18181b] text-[#fffdf8] border-[#18181b]'
                              : 'bg-[#fffdf8] text-[#52525b] border-[#18181b]/30 hover:border-[#18181b]'
                          }`}
                        >
                          {text}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center font-mono text-xs">
                    <div className="rounded-md bg-[#f4fbf6] border border-[#22864b] p-2">
                      <div className="text-[9.5px] uppercase text-[#52525b]">Opening Kills</div>
                      <div className="font-bold text-[#1f7a44] text-sm">{roundCoach.openingKills}</div>
                    </div>
                    <div className="rounded-md bg-[#fff6f4] border border-[#c86455] p-2">
                      <div className="text-[9.5px] uppercase text-[#52525b]">Opening Deaths</div>
                      <div className="font-bold text-[#b43c2c] text-sm">{roundCoach.openingDeaths}</div>
                    </div>
                    <div className="rounded-md bg-[#fff6f4] border border-[#c86455] p-2">
                      <div className="text-[9.5px] uppercase text-[#52525b]">Untraded Deaths</div>
                      <div className="font-bold text-[#b43c2c] text-sm">{roundCoach.untradedDeaths}</div>
                    </div>
                    <div className="rounded-md bg-[#f4fbf6] border border-[#22864b] p-2">
                      <div className="text-[9.5px] uppercase text-[#52525b]">Multi-Kill Rds</div>
                      <div className="font-bold text-[#1f7a44] text-sm">{roundCoach.multiKillRounds}</div>
                    </div>
                    <div className="rounded-md bg-[#f6f4ee] border border-[#18181b]/30 p-2">
                      <div className="text-[9.5px] uppercase text-[#52525b]">Survived</div>
                      <div className="font-bold text-[#18181b] text-sm">{roundCoach.survivedRounds} / {roundCoach.totalRounds}</div>
                    </div>
                  </div>
                </section>

                {/* Per-Round Coaching Cards */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {filteredRounds.map((rd) => {
                    const style = VERDICT_STYLE[rd.verdict] || VERDICT_STYLE.SOLID
                    return (
                      <article key={rd.round} className={`${style.card} p-4 space-y-3`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-lg text-[#18181b]">
                              Round {rd.round}
                            </span>
                            {rd.myTeam && (
                              <span className="px-1.5 py-0.5 rounded bg-[#f0ece1] border border-[#18181b]/40 text-[10px] font-mono font-bold">
                                {rd.myTeam}
                              </span>
                            )}
                            {rd.winner && (
                              <span className="text-[10.5px] font-mono text-[#52525b]">
                                {rd.wonRound ? 'Won' : rd.lostRound ? 'Lost' : `${rd.winner} win`}
                              </span>
                            )}
                            <span className={`text-[9px] ${style.badge}`}>{style.label}</span>
                          </div>

                          <button
                            type="button"
                            onClick={() => jumpToRoundReplay(rd.roundIdx)}
                            className="drawful-btn-ink px-2.5 py-1 text-[10px] font-mono font-bold uppercase inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Play className="w-3 h-3 text-[#e6007e]" />
                            2D Replay
                          </button>
                        </div>

                        {/* Round Event Pills */}
                        {rd.events.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {rd.events.map((ev, i) => (
                              <span
                                key={i}
                                className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${
                                  ev.isKill
                                    ? 'bg-[#f4fbf6] border-[#22864b] text-[#1f7a44]'
                                    : 'bg-[#fff0ed] border-[#b43c2c] text-[#b43c2c]'
                                }`}
                              >
                                {ev.clock} · {ev.isKill ? `Killed ${ev.otherName}` : `Killed by ${ev.otherName}`} ({ev.weapon}{ev.hs ? ' HS' : ''})
                              </span>
                            ))}
                          </div>
                        )}

                        {/* What You Did Right */}
                        {rd.whatWentRight.length > 0 && (
                          <div className="space-y-1">
                            {rd.whatWentRight.map((txt, i) => (
                              <div key={i} className="flex items-start gap-2 text-xs font-mono text-[#1f7a44]">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>{txt}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* What You Did Wrong / How to Fix */}
                        {rd.whatWentWrong.length > 0 && (
                          <div className="space-y-1">
                            {rd.whatWentWrong.map((txt, i) => (
                              <div key={i} className="flex items-start gap-2 text-xs font-mono text-[#b43c2c]">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>{txt}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {rd.whatWentRight.length === 0 && rd.whatWentWrong.length === 0 && (
                          <p className="text-xs font-mono text-[#71717a]">
                            Standard low-contact round — jump to 2D Replay to review rotations and positioning.
                          </p>
                        )}
                      </article>
                    )
                  })}
                </div>
              </>
            )}
          </div>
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
