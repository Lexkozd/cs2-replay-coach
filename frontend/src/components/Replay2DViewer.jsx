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

export default function Replay2DViewer({ matchDetail, onOpenUpload, initialRoundIdx = 0 }) {
  const [replay, setReplay] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [roundIdx, setRoundIdx] = useState(initialRoundIdx)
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
        const clamped = Math.max(0, Math.min((data?.rounds?.length || 1) - 1, initialRoundIdx || 0))
        setRoundIdx(clamped)
        const targetRound = data?.rounds?.[clamped]
        setCurrentTick(targetRound ? targetRound.startTick : 0)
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
      <div className="drawful-card p-12 flex flex-col items-center justify-center gap-3 text-[#52525b]">
        <Loader2 className="w-6 h-6 animate-spin text-[#e6007e]" />
        <span className="text-xs font-mono uppercase tracking-wider">Loading 2D Replay Telemetry...</span>
      </div>
    )
  }

  if (!replay || error) {
    return (
      <div className="drawful-card p-10 text-center space-y-4">
        <Crosshair className="w-8 h-8 mx-auto text-[#e6007e]" />
        <div className="space-y-1">
          <h3 className="font-display text-xl text-[#18181b]">
            2D Replay Unavailable
          </h3>
          <p className="text-xs font-mono text-[#52525b] max-w-md mx-auto">
            {error || 'No 2D positional telemetry was stored for this match. Upload or re-upload the CS2 .dem file to unlock the interactive 2D replay.'}
          </p>
        </div>
        {onOpenUpload && (
          <button
            type="button"
            onClick={onOpenUpload}
            className="drawful-btn-ink inline-flex items-center gap-2 px-4 py-2 font-mono text-xs font-bold uppercase cursor-pointer"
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
      <div className="drawful-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl text-[#18181b]">
              2D Tactical Replay — {formatMapName(mapName)}
            </h2>
            <p className="text-[11px] font-mono text-[#52525b]">
              Round {activeRound?.round || 1} of {replay.rounds.length} · 4 Hz Interpolated · 60 FPS Canvas
            </p>
          </div>
          <div className="flex items-center gap-2">
            {multiLevel && (
              <button
                type="button"
                onClick={() => setShowLower((v) => !v)}
                className="drawful-btn-paper px-2.5 py-1.5 text-[10px] font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Layers className="w-3 h-3" />
                {showLower ? 'Lower Level' : 'Upper Level'}
              </button>
            )}
            <div className="flex items-center gap-1 text-[10px] font-mono font-bold">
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
                  className={`px-2 py-1 rounded border-2 uppercase cursor-pointer transition ${
                    layers[key]
                      ? 'bg-[#18181b] text-[#fffdf8] border-[#18181b]'
                      : 'bg-[#fffdf8] text-[#52525b] border-[#18181b]/30'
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
                ? 'border-[#2563eb] text-[#1d4ed8] bg-[#eff6ff]'
                : r.winner === 'T'
                ? 'border-[#c86455] text-[#b43c2c] bg-[#fff6f4]'
                : 'border-[#18181b]/30 text-[#52525b] bg-[#fffdf8]'
            return (
              <button
                key={r.round}
                type="button"
                onClick={() => selectRound(idx)}
                className={`px-2.5 py-1 rounded font-mono text-[10px] font-bold border-2 transition cursor-pointer ${
                  isActive
                    ? 'bg-[#e6007e] border-[#18181b] text-[#fffdf8] shadow-[2px_2px_0_#18181b]'
                    : winStyle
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
        <div className="drawful-card p-4 flex flex-col items-center gap-3">
          <div className="w-full max-w-[720px] aspect-square rounded-lg overflow-hidden border-2 border-[#18181b] bg-[#070d16] relative">
            <canvas
              ref={canvasRef}
              width={CANVAS_SIZE}
              height={CANVAS_SIZE}
              className="w-full h-full block"
            />
            <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-[#070d16]/85 border border-cyan-500/40 font-mono text-[10px] text-cyan-300">
              {formatRoundClock(currentTick, startTick, tickrate)}
            </div>
            <div className="absolute top-2.5 right-2.5 flex items-center gap-2.5 px-2.5 py-0.5 rounded bg-[#070d16]/85 border border-slate-700/70 font-mono text-[9.5px]">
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
                className="w-full accent-[#e6007e] cursor-pointer"
              />
              {(activeRound?.kills || []).map((k, i) => (
                <button
                  key={`kp-${i}`}
                  type="button"
                  onClick={() => jumpToTick(k.t - 128)}
                  title={`${k.attName} → ${k.vicName} (${k.weapon})`}
                  style={{ left: `${((k.t - startTick) / roundSpan) * 100}%` }}
                  className={`absolute -top-2 w-2 h-2 -translate-x-1/2 rounded-full border border-[#18181b] cursor-pointer ${
                    k.attTeam === 'CT' ? 'bg-[#2563eb]' : 'bg-[#c86455]'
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
                  className="drawful-btn-paper p-2 disabled:opacity-40 cursor-pointer"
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
                  className="drawful-btn-magenta px-4 py-2 font-mono text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {playing ? 'Pause' : 'Play'}
                </button>
                <button
                  type="button"
                  onClick={() => selectRound(Math.min(replay.rounds.length - 1, roundIdx + 1))}
                  disabled={roundIdx >= replay.rounds.length - 1}
                  className="drawful-btn-paper p-2 disabled:opacity-40 cursor-pointer"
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
                    className={`px-2 py-1 rounded font-mono text-[10px] font-bold border-2 cursor-pointer ${
                      speed === s
                        ? 'bg-[#18181b] border-[#18181b] text-[#fffdf8]'
                        : 'bg-[#fffdf8] border-[#18181b]/30 text-[#52525b] hover:border-[#18181b]'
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
        <aside className="drawful-card p-4 flex flex-col max-h-[820px]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-base text-[#18181b]">
              Round {activeRound?.round} Events
            </h3>
            <span className="text-[10px] font-mono text-[#52525b]">Click to jump</span>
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
                  className={`w-full text-left rounded-lg border-2 p-2.5 text-[11px] transition cursor-pointer ${
                    isFocus
                      ? 'bg-[#fff7fb] border-[#e6007e]'
                      : 'bg-[#f9f7f2] border-[#18181b]/20 hover:border-[#18181b]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-[#52525b]">
                    <span className="inline-flex items-center gap-1">
                      <Eye className="w-3 h-3 text-[#e6007e]" />
                      {formatRoundClock(k.t, startTick, tickrate)}
                    </span>
                    <span className="uppercase font-bold">{k.weapon}{k.hs ? ' · HS' : ''}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-mono font-bold truncate">
                    <span className={k.attTeam === 'CT' ? 'text-[#1d4ed8]' : 'text-[#b43c2c]'}>
                      {k.attName || 'World'}
                    </span>
                    <span className="text-[#71717a]">→</span>
                    <span className={k.vicTeam === 'CT' ? 'text-[#1d4ed8]' : 'text-[#b43c2c]'}>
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
                className="w-full text-left rounded-lg border-2 border-[#b43c2c] bg-[#fff0ed] p-2.5 text-[11px] transition cursor-pointer"
              >
                <div className="flex items-center justify-between font-mono text-[10px] font-bold text-[#b43c2c]">
                  <span className="inline-flex items-center gap-1">
                    <Flame className="w-3 h-3" />
                    C4 {be.type.toUpperCase()}
                  </span>
                  <span>{formatRoundClock(be.t, startTick, tickrate)}</span>
                </div>
              </button>
            ))}

            {(activeRound?.kills?.length || 0) === 0 && (activeRound?.bombEvents?.length || 0) === 0 && (
              <p className="text-xs text-[#71717a] font-mono text-center py-8">
                No kills or bomb events recorded.
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
