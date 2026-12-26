import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Crosshair,
  Eye,
  Flame,
  Layers,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Upload,
} from 'lucide-react'
import { api, formatMapName } from '../api'
import { getMapConfig, getRadarImageUrl, isMultiLevelMap, worldToRadar } from '../data/mapRadars'

const SPEEDS = [0.5, 1, 2, 4]
const CANVAS_SIZE = 720

function lerp(a, b, t) {
  return a + (b - a) * t
}

function lerpAngleDeg(a, b, t) {
  let delta = ((b - a + 540) % 360) - 180
  return a + delta * t
}

function formatRoundClock(tick, startTick, tickrate = 64) {
  const secs = Math.max(0, Math.round((tick - startTick) / tickrate))
  const m = Math.floor(secs / 60)
  const s = secs % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export default function Replay2DViewer({ matchDetail, onOpenUpload }) {
  const [replay, setReplay] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [roundIdx, setRoundIdx] = useState(0)
  const [currentTick, setCurrentTick] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [showLower, setShowLower] = useState(false)
  const [layers, setLayers] = useState({ names: true, fov: true, utility: true, kills: true })

  const canvasRef = useRef(null)
  const radarImgRef = useRef(null)
  const [radarLoaded, setRadarLoaded] = useState(false)
  const rafRef = useRef(null)
  const lastFrameTimeRef = useRef(null)

  useEffect(() => {
    if (!matchDetail?.id) {
      setReplay(null)
      return
    }
    setLoading(true)
    setError('')
    setPlaying(false)
    api.getMatchReplay(matchDetail.id)
      .then((data) => {
        setReplay(data)
        setRoundIdx(0)
        const firstRound = data?.rounds?.[0]
        setCurrentTick(firstRound ? firstRound.startTick : 0)
      })
      .catch((err) => {
        setReplay(null)
        setError(err.message || 'No 2D replay telemetry available for this match.')
      })
      .finally(() => setLoading(false))
  }, [matchDetail?.id])

  const activeRound = replay?.rounds?.[roundIdx] || null
  const mapName = replay?.map_name || matchDetail?.map_name || 'de_mirage'
  const mapConfig = useMemo(() => getMapConfig(mapName), [mapName])
  const multiLevel = useMemo(() => isMultiLevelMap(mapName), [mapName])
  const tickrate = replay?.tickrate || 64

  // Load Valve official CS2 radar image
  useEffect(() => {
    setRadarLoaded(false)
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      radarImgRef.current = img
      setRadarLoaded(true)
    }
    img.onerror = () => {
      radarImgRef.current = null
      setRadarLoaded(false)
    }
    img.src = getRadarImageUrl(mapName, multiLevel && showLower)
  }, [mapName, multiLevel, showLower])

  const rosterByIdx = useMemo(() => {
    const m = new Map()
    for (const p of replay?.players || []) m.set(p.idx, p)
    return m
  }, [replay])

  // Playback loop
  useEffect(() => {
    if (!playing || !activeRound) {
      lastFrameTimeRef.current = null
      return
    }
    const tick = (now) => {
      if (lastFrameTimeRef.current === null) lastFrameTimeRef.current = now
      const dtSec = Math.min(0.1, (now - lastFrameTimeRef.current) / 1000)
      lastFrameTimeRef.current = now
      setCurrentTick((prev) => {
        const next = prev + dtSec * tickrate * speed
        if (next >= activeRound.endTick) {
          setPlaying(false)
          return activeRound.endTick
        }
        return next
      })
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [playing, activeRound, speed, tickrate])

  // Canvas 2D renderer
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !activeRound) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE)

    // 1. Background radar or tactical grid
    ctx.fillStyle = '#070d16'
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE)

    if (radarLoaded && radarImgRef.current) {
      ctx.globalAlpha = 0.88
      ctx.drawImage(radarImgRef.current, 0, 0, CANVAS_SIZE, CANVAS_SIZE)
      ctx.globalAlpha = 1
      ctx.fillStyle = 'rgba(7, 13, 22, 0.28)'
      ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE)
    } else {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.08)'
      ctx.lineWidth = 1
      for (let i = 0; i <= CANVAS_SIZE; i += 45) {
        ctx.beginPath()
        ctx.moveTo(i, 0)
        ctx.lineTo(i, CANVAS_SIZE)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(0, i)
        ctx.lineTo(CANVAS_SIZE, i)
        ctx.stroke()
      }
    }

    // 2. Utility overlays
    if (layers.utility) {
      for (const g of activeRound.grenades || []) {
        if (currentTick < g.t || currentTick > g.endT) continue
        const pos = worldToRadar(g.x, g.y, mapConfig, CANVAS_SIZE)
        const lifeFrac = 1 - (currentTick - g.t) / Math.max(1, g.endT - g.t)
        if (g.type === 'smoke') {
          const r = (144 / mapConfig.scale) * (CANVAS_SIZE / 1024)
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, Math.max(14, r), 0, Math.PI * 2)
          ctx.fillStyle = `rgba(203, 213, 225, ${Math.min(0.62, lifeFrac * 1.1)})`
          ctx.fill()
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)'
          ctx.lineWidth = 1.5
          ctx.stroke()
        } else if (g.type === 'molotov') {
          const r = (120 / mapConfig.scale) * (CANVAS_SIZE / 1024)
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, Math.max(12, r), 0, Math.PI * 2)
          ctx.fillStyle = `rgba(249, 115, 22, ${0.28 + Math.sin(currentTick * 0.2) * 0.08})`
          ctx.fill()
          ctx.strokeStyle = 'rgba(251, 146, 60, 0.85)'
          ctx.lineWidth = 1.5
          ctx.stroke()
        } else if (g.type === 'flash') {
          const r = 10 + (1 - lifeFrac) * 26
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(255, 255, 255, ${lifeFrac * 0.65})`
          ctx.fill()
        } else if (g.type === 'he') {
          const r = 10 + (1 - lifeFrac) * 32
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2)
          ctx.strokeStyle = `rgba(244, 63, 94, ${lifeFrac * 0.9})`
          ctx.lineWidth = 2.5
          ctx.stroke()
        }
      }
    }

    // 3. Kill tracer beams (shown for 4s after each kill)
    if (layers.kills) {
      for (const k of activeRound.kills || []) {
        const dt = currentTick - k.t
        if (dt < 0 || dt > 256) continue
        if (!k.ax && !k.ay) continue
        const a = worldToRadar(k.ax, k.ay, mapConfig, CANVAS_SIZE)
        const v = worldToRadar(k.vx, k.vy, mapConfig, CANVAS_SIZE)
        const alpha = Math.max(0.15, 1 - dt / 256)
        ctx.save()
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(v.x, v.y)
        ctx.strokeStyle = k.hs
          ? `rgba(249, 115, 22, ${alpha})`
          : `rgba(56, 232, 255, ${alpha})`
        ctx.lineWidth = k.hs ? 2.2 : 1.5
        ctx.setLineDash([5, 4])
        ctx.stroke()
        ctx.restore()
      }
    }

    // 4. Planted C4 pulse
    for (const be of activeRound.bombEvents || []) {
      if (be.type === 'planted' && currentTick >= be.t) {
        const defusedOrExploded = (activeRound.bombEvents || []).some(
          (other) => (other.type === 'defused' || other.type === 'exploded') && currentTick >= other.t,
        )
        if (!defusedOrExploded && (be.x || be.y)) {
          const bp = worldToRadar(be.x, be.y, mapConfig, CANVAS_SIZE)
          const pulse = 8 + Math.abs(Math.sin(currentTick * 0.14)) * 10
          ctx.beginPath()
          ctx.arc(bp.x, bp.y, pulse, 0, Math.PI * 2)
          ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)'
          ctx.lineWidth = 2
          ctx.stroke()
          ctx.fillStyle = '#f43f5e'
          ctx.fillRect(bp.x - 4, bp.y - 4, 8, 8)
        }
      }
    }

    // 5. Find bracketing frames for smooth interpolation
    const frames = activeRound.frames || []
    if (frames.length === 0) return
    let fA = frames[0]
    let fB = frames[frames.length - 1]
    for (let i = 0; i < frames.length; i += 1) {
      if (frames[i].t <= currentTick) fA = frames[i]
      if (frames[i].t >= currentTick) {
        fB = frames[i]
        break
      }
    }
    const alpha = fB.t > fA.t ? Math.max(0, Math.min(1, (currentTick - fA.t) / (fB.t - fA.t))) : 0
    const bMap = new Map()
    for (const tuple of fB.p) bMap.set(tuple[0], tuple)

    // Dead markers for players killed before currentTick
    for (const k of activeRound.kills || []) {
      if (currentTick < k.t || (!k.vx && !k.vy)) continue
      const vp = worldToRadar(k.vx, k.vy, mapConfig, CANVAS_SIZE)
      ctx.save()
      ctx.strokeStyle = k.vicTeam === 'CT' ? 'rgba(56, 232, 255, 0.45)' : 'rgba(249, 115, 22, 0.45)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(vp.x - 4, vp.y - 4)
      ctx.lineTo(vp.x + 4, vp.y + 4)
      ctx.moveTo(vp.x + 4, vp.y - 4)
      ctx.lineTo(vp.x - 4, vp.y + 4)
      ctx.stroke()
      ctx.restore()
    }

    // Render alive players
    for (const a of fA.p) {
      const [idx, ax, ay, az, ayaw, ahp, teamNum, aAlive] = a
      if (!aAlive) continue
      const b = bMap.get(idx)
      const x = b ? lerp(ax, b[1], alpha) : ax
      const y = b ? lerp(ay, b[2], alpha) : ay
      const z = b ? lerp(az, b[3], alpha) : az
      const yaw = b ? lerpAngleDeg(ayaw, b[4], alpha) : ayaw
      const hp = b ? Math.round(lerp(ahp, b[5], alpha)) : ahp

      // Optional dim players on opposite floor on multi-level maps
      let floorAlpha = 1
      if (multiLevel && mapConfig.zSplit !== null) {
        const isLowerPlayer = z < mapConfig.zSplit
        if (isLowerPlayer !== showLower) floorAlpha = 0.28
      }

      const pos = worldToRadar(x, y, mapConfig, CANVAS_SIZE)
      const meta = rosterByIdx.get(idx)
      const isCT = teamNum === 3
      const color = isCT ? '#38e8ff' : '#f97316'

      ctx.save()
      ctx.globalAlpha = floorAlpha

      // FOV view cone
      if (layers.fov) {
        const rad = (-yaw * Math.PI) / 180
        ctx.beginPath()
        ctx.moveTo(pos.x, pos.y)
        ctx.arc(pos.x, pos.y, 34, rad - 0.36, rad + 0.36)
        ctx.closePath()
        ctx.fillStyle = isCT ? 'rgba(56, 232, 255, 0.14)' : 'rgba(249, 115, 22, 0.15)'
        ctx.fill()
      }

      // Focus player highlight halo
      if (meta?.is_focus) {
        ctx.beginPath()
        ctx.arc(pos.x, pos.y, 12, 0, Math.PI * 2)
        ctx.strokeStyle = '#fef08a'
        ctx.lineWidth = 2
        ctx.stroke()
      }

      // Player dot
      ctx.beginPath()
      ctx.arc(pos.x, pos.y, 7, 0, Math.PI * 2)
      ctx.fillStyle = '#070d16'
      ctx.fill()
      ctx.strokeStyle = color
      ctx.lineWidth = 2.5
      ctx.stroke()

      // HP arc inside dot
      if (hp > 0) {
        ctx.beginPath()
        ctx.arc(pos.x, pos.y, 5, -Math.PI / 2, -Math.PI / 2 + (hp / 100) * Math.PI * 2)
        ctx.strokeStyle = hp > 45 ? color : '#f43f5e'
        ctx.lineWidth = 2.2
        ctx.stroke()
      }

      // Name label
      if (layers.names && meta?.name) {
        ctx.font = '600 10px "JetBrains Mono", monospace'
        const label = meta.name.slice(0, 12)
        const tw = ctx.measureText(label).width
        ctx.fillStyle = 'rgba(7, 13, 22, 0.78)'
        ctx.fillRect(pos.x - tw / 2 - 3, pos.y - 21, tw + 6, 13)
        ctx.fillStyle = meta.is_focus ? '#fef08a' : '#f1f5f9'
        ctx.textAlign = 'center'
        ctx.fillText(label, pos.x, pos.y - 11)
      }

      ctx.restore()
    }
  }, [activeRound, currentTick, radarLoaded, mapConfig, multiLevel, showLower, layers, rosterByIdx])

  const selectRound = (idx) => {
    const r = replay?.rounds?.[idx]
    if (!r) return
    setPlaying(false)
    setRoundIdx(idx)
    setCurrentTick(r.startTick)
  }

  const jumpToTick = (targetTick) => {
    if (!activeRound) return
    const clamped = Math.max(activeRound.startTick, Math.min(activeRound.endTick, targetTick))
    setCurrentTick(clamped)
  }

  if (loading) {
    return (
      <div className="hud-panel p-12 flex flex-col items-center justify-center gap-3 text-slate-400">
        <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
        <span className="text-xs font-mono uppercase tracking-wider">Loading 2D Replay Telemetry...</span>
      </div>
    )
  }

  if (!replay || error) {
    return (
      <div className="hud-panel p-10 text-center space-y-4">
        <Crosshair className="w-8 h-8 mx-auto text-cyan-400/70" />
        <div className="space-y-1">
          <h3 className="font-display text-lg font-bold uppercase tracking-wider text-slate-100">
            2D Replay Unavailable
          </h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {error || 'No 2D positional telemetry was stored for this match. Upload or re-upload the CS2 .dem file to unlock the interactive 2D tactical replay.'}
          </p>
        </div>
        {onOpenUpload && (
          <button
            type="button"
            onClick={onOpenUpload}
            className="hud-btn-orange inline-flex items-center gap-2 rounded-lg px-4 py-2 font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload .dem Replay
          </button>
        )}
      </div>
    )
  }

  const startTick = activeRound?.startTick ?? 0
  const endTick = activeRound?.endTick ?? startTick + 1
  const roundSpan = Math.max(1, endTick - startTick)

  return (
    <div className="space-y-4">
      {/* Round Selector Bar */}
      <div className="hud-panel p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold uppercase tracking-[0.08em] text-slate-100">
              2D Tactical Replay — {formatMapName(mapName)}
            </h2>
            <p className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
              [ Round {activeRound?.round || 1} of {replay.rounds.length} · 4 Hz Interpolated · 60 FPS Canvas ]
            </p>
          </div>
          <div className="flex items-center gap-2">
            {multiLevel && (
              <button
                type="button"
                onClick={() => setShowLower((v) => !v)}
                className="hud-btn-cyan px-2.5 py-1.5 rounded text-[10px] font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Layers className="w-3 h-3" />
                {showLower ? 'Lower Level' : 'Upper Level'}
              </button>
            )}
            <div className="flex items-center gap-1 text-[10px] font-mono">
              {[
                ['names', 'Names'],
                ['fov', 'FOV'],
                ['utility', 'Util'],
                ['kills', 'Tracers'],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setLayers((prev) => ({ ...prev, [key]: !prev[key] }))}
                  className={`px-2 py-1 rounded border uppercase cursor-pointer transition ${
                    layers[key]
                      ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/60'
                      : 'bg-[#070d16] text-slate-500 border-slate-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {replay.rounds.map((r, idx) => {
            const isActive = idx === roundIdx
            const winStyle =
              r.winner === 'CT'
                ? 'border-cyan-500/45 text-cyan-300'
                : r.winner === 'T'
                ? 'border-orange-500/45 text-orange-300'
                : 'border-slate-700 text-slate-400'
            return (
              <button
                key={r.round}
                type="button"
                onClick={() => selectRound(idx)}
                className={`px-2.5 py-1 rounded font-mono text-[10px] font-bold border transition cursor-pointer ${
                  isActive
                    ? 'bg-cyan-500/25 border-cyan-300 text-white shadow-[0_0_10px_rgba(34,211,238,0.3)]'
                    : `bg-[#070d16] hover:bg-slate-800/70 ${winStyle}`
                }`}
              >
                R{r.round}
              </button>
            )
          })}
        </div>
      </div>

      {/* Main Viewport + Event Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-4">
        <div className="hud-panel p-4 flex flex-col items-center gap-3">
          <div className="w-full max-w-[720px] aspect-square rounded-lg overflow-hidden border border-cyan-500/25 bg-[#070d16] relative">
            <canvas
              ref={canvasRef}
              width={CANVAS_SIZE}
              height={CANVAS_SIZE}
              className="w-full h-full block"
            />
            <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-[#070d16]/80 border border-cyan-500/30 font-mono text-[10px] text-cyan-300">
              {formatRoundClock(currentTick, startTick, tickrate)}
            </div>
            <div className="absolute top-2.5 right-2.5 flex items-center gap-2.5 px-2.5 py-0.5 rounded bg-[#070d16]/80 border border-slate-700/70 font-mono text-[9.5px]">
              <span className="inline-flex items-center gap-1 text-cyan-300">
                <span className="w-2 h-2 rounded-full bg-cyan-400" /> CT
              </span>
              <span className="inline-flex items-center gap-1 text-orange-300">
                <span className="w-2 h-2 rounded-full bg-orange-500" /> T
              </span>
              <span className="inline-flex items-center gap-1 text-yellow-200">
                <span className="w-2 h-2 rounded-full border border-yellow-300" /> You
              </span>
            </div>
          </div>

          {/* Playback Controls */}
          <div className="w-full max-w-[720px] space-y-2.5">
            <div className="relative flex items-center">
              <input
                type="range"
                min={startTick}
                max={endTick}
                value={Math.min(endTick, Math.max(startTick, currentTick))}
                onChange={(e) => setCurrentTick(Number(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer"
              />
              {/* Kill & Bomb Event Pips */}
              {(activeRound?.kills || []).map((k, i) => (
                <button
                  key={`kp-${i}`}
                  type="button"
                  onClick={() => jumpToTick(k.t - 128)}
                  title={`${k.attName} → ${k.vicName} (${k.weapon})`}
                  style={{ left: `${((k.t - startTick) / roundSpan) * 100}%` }}
                  className={`absolute -top-2 w-1.5 h-1.5 -translate-x-1/2 rounded-full cursor-pointer ${
                    k.attTeam === 'CT' ? 'bg-cyan-400' : 'bg-orange-400'
                  }`}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => selectRound(Math.max(0, roundIdx - 1))}
                  disabled={roundIdx === 0}
                  className="p-2 rounded bg-[#070d16] border border-cyan-500/30 text-slate-200 hover:border-cyan-400 disabled:opacity-40 cursor-pointer"
                  aria-label="Previous round"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (currentTick >= endTick) setCurrentTick(startTick)
                    setPlaying((p) => !p)
                  }}
                  className="hud-btn-orange px-4 py-2 rounded font-display text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {playing ? 'Pause' : 'Play'}
                </button>
                <button
                  type="button"
                  onClick={() => selectRound(Math.min(replay.rounds.length - 1, roundIdx + 1))}
                  disabled={roundIdx >= replay.rounds.length - 1}
                  className="p-2 rounded bg-[#070d16] border border-cyan-500/30 text-slate-200 hover:border-cyan-400 disabled:opacity-40 cursor-pointer"
                  aria-label="Next round"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1">
                {SPEEDS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSpeed(s)}
                    className={`px-2 py-1 rounded font-mono text-[10px] font-bold border cursor-pointer ${
                      speed === s
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                        : 'bg-[#070d16] border-slate-700 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {s}×
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Round Event Timeline */}
        <aside className="hud-panel p-4 flex flex-col max-h-[820px]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100">
              Round {activeRound?.round} Events
            </h3>
            <span className="text-[10px] font-mono text-slate-400">Click to jump</span>
          </div>

          <div className="space-y-1.5 overflow-y-auto flex-1 pr-1">
            {(activeRound?.kills || []).map((k, idx) => {
              const isFocus =
                rosterByIdx.get(k.attIdx)?.is_focus || rosterByIdx.get(k.vicIdx)?.is_focus
              return (
                <button
                  key={`kill-${idx}`}
                  type="button"
                  onClick={() => jumpToTick(k.t - 128)}
                  className={`w-full text-left rounded-lg border p-2.5 text-[11px] transition cursor-pointer ${
                    isFocus
                      ? 'hud-card-orange'
                      : 'bg-[#070d16]/85 border-cyan-500/20 hover:border-cyan-400/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Eye className="w-3 h-3 text-cyan-400" />
                      {formatRoundClock(k.t, startTick, tickrate)}
                    </span>
                    <span className="uppercase">{k.weapon}{k.hs ? ' · HS' : ''}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-semibold truncate">
                    <span className={k.attTeam === 'CT' ? 'text-cyan-300' : 'text-orange-300'}>
                      {k.attName || 'World'}
                    </span>
                    <span className="text-slate-500">→</span>
                    <span className={k.vicTeam === 'CT' ? 'text-cyan-200' : 'text-orange-200'}>
                      {k.vicName}
                    </span>
                  </div>
                </button>
              )
            })}

            {(activeRound?.bombEvents || []).map((be, idx) => (
              <button
                key={`bomb-${idx}`}
                type="button"
                onClick={() => jumpToTick(be.t - 96)}
                className="w-full text-left rounded-lg border border-rose-500/40 bg-rose-950/25 p-2.5 text-[11px] transition hover:border-rose-400 cursor-pointer"
              >
                <div className="flex items-center justify-between font-mono text-[10px] text-rose-300">
                  <span className="inline-flex items-center gap-1">
                    <Flame className="w-3 h-3" />
                    C4 {be.type.toUpperCase()}
                  </span>
                  <span>{formatRoundClock(be.t, startTick, tickrate)}</span>
                </div>
              </button>
            ))}

            {(activeRound?.kills?.length || 0) === 0 && (activeRound?.bombEvents?.length || 0) === 0 && (
              <p className="text-xs text-slate-500 font-mono text-center py-8">
                No kills or bomb events recorded.
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
