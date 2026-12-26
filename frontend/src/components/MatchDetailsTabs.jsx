import { useState } from 'react'
import { BarChart3, Users } from 'lucide-react'
import { formatOrdinal } from '../api'

function StatusPill({ status }) {
  if (status === 'strength') {
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
        Strength
      </span>
    )
  }
  if (status === 'focus') {
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35">
        Focus
      </span>
    )
  }
  return (
    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-800 text-slate-300 border border-slate-700">
      Average
    </span>
  )
}

export default function MatchDetailsTabs({ insights, matchDetail }) {
  const [tab, setTab] = useState('breakdown') // breakdown | scoreboard
  const stats = insights?.stats || []
  const players = matchDetail?.players || []
  const ctPlayers = players.filter((p) => p.team === 'CT')
  const tPlayers = players.filter((p) => p.team === 'T')

  const renderTeamRows = (teamLabel, teamPlayers, accentClass) => (
    <>
      <tr className="bg-[#0d1320]">
        <td colSpan={9} className={`px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider ${accentClass}`}>
          {teamLabel} Side ({teamPlayers.length})
        </td>
      </tr>
      {teamPlayers.map((p) => (
        <tr
          key={p.id}
          className={`border-t border-slate-800/70 transition ${
            p.is_focus_player
              ? 'bg-cyan-500/10 hover:bg-cyan-500/15'
              : 'hover:bg-slate-800/35'
          }`}
        >
          <td className="px-4 py-2.5 text-xs font-medium text-slate-100 whitespace-nowrap">
            <div className="flex items-center gap-2">
              <span>{p.player_name}</span>
              {p.is_focus_player && (
                <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                  You
                </span>
              )}
            </div>
          </td>
          <td className="px-3 py-2.5 text-xs font-mono text-right text-slate-200">
            {p.kills}/{p.deaths}/{p.assists}
          </td>
          <td className="px-3 py-2.5 text-xs font-mono text-right text-slate-200">
            {p.kd_ratio.toFixed(2)}
          </td>
          <td className="px-3 py-2.5 text-xs font-mono text-right text-cyan-300 font-semibold">
            {p.adr.toFixed(1)}
          </td>
          <td className="px-3 py-2.5 text-xs font-mono text-right text-slate-200">
            {p.kast_pct.toFixed(1)}%
          </td>
          <td className="px-3 py-2.5 text-xs font-mono text-right text-slate-300">
            {p.hs_pct.toFixed(1)}%
          </td>
          <td className="px-3 py-2.5 text-xs font-mono text-right text-slate-300">
            {p.utility_damage_per_round.toFixed(1)}
          </td>
          <td className="px-3 py-2.5 text-xs font-mono text-right text-slate-300">
            {p.flash_assists_per_match.toFixed(0)}
          </td>
          <td className="px-4 py-2.5 text-xs font-mono text-right text-slate-300">
            {p.untraded_death_pct.toFixed(1)}%
          </td>
        </tr>
      ))}
    </>
  )

  return (
    <div className="rounded-2xl bg-[#111827] border border-slate-800/80 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-3 border-b border-slate-800">
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setTab('breakdown')}
            className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold border-b-2 transition cursor-pointer ${
              tab === 'breakdown'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Stat Breakdown
          </button>
          <button
            type="button"
            onClick={() => setTab('scoreboard')}
            className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold border-b-2 transition cursor-pointer ${
              tab === 'scoreboard'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            10-Player Scoreboard
          </button>
        </div>

        <div className="text-[11px] text-slate-400 pb-2 font-mono">
          Benchmark pool: <strong className="text-slate-200">{insights?.static_sample_count ?? 500}</strong> seed
          {' + '}
          <strong className="text-emerald-300">{insights?.crowd_sample_count ?? 0}</strong> crowd-sourced
        </div>
      </div>

      {tab === 'breakdown' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#0d1320]/80 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="px-4 py-2.5">Metric</th>
                <th className="px-3 py-2.5">Category</th>
                <th className="px-3 py-2.5 text-right">You</th>
                <th className="px-3 py-2.5 text-right">Rank Avg</th>
                <th className="px-3 py-2.5 text-right">p25 – p75</th>
                <th className="px-3 py-2.5 w-44">Percentile</th>
                <th className="px-4 py-2.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {stats.map((s) => (
                <tr key={s.stat_key} className="border-t border-slate-800/70 hover:bg-slate-800/30 transition">
                  <td className="px-4 py-3 text-xs font-semibold text-slate-100 whitespace-nowrap">
                    {s.label}
                    {!s.higher_is_better && (
                      <span className="ml-1.5 text-[10px] font-normal text-slate-500">(lower is better)</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-[11px] text-slate-400 whitespace-nowrap">
                    {s.category}
                  </td>
                  <td className="px-3 py-3 text-xs font-mono font-bold text-right text-slate-100">
                    {s.player_display}
                  </td>
                  <td className="px-3 py-3 text-xs font-mono text-right text-slate-400">
                    {s.rank_avg_display}
                  </td>
                  <td className="px-3 py-3 text-[11px] font-mono text-right text-slate-500 whitespace-nowrap">
                    {s.p25} – {s.p75}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <div className="relative h-1.5 flex-1 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            s.status === 'strength'
                              ? 'bg-emerald-400'
                              : s.status === 'focus'
                              ? 'bg-amber-400'
                              : 'bg-cyan-400'
                          }`}
                          style={{ width: `${s.percentile}%` }}
                        />
                        <div
                          className="absolute top-0 bottom-0 w-px bg-slate-400/70"
                          style={{ left: '50%' }}
                        />
                      </div>
                      <span className="text-[11px] font-mono font-semibold text-slate-200 w-10 text-right">
                        {formatOrdinal(s.percentile)}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <StatusPill status={s.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div>
          <div className="px-4 py-2.5 bg-cyan-950/20 border-b border-slate-800/80 text-xs text-cyan-200/90 flex items-center gap-2">
            <Users className="w-4 h-4 shrink-0 text-cyan-400" />
            <span>
              <strong>Crowd-sourced benchmarking (v2):</strong> Uploading a single 10-player replay anonymously contributes all <strong>9 other lobby players</strong> at this rank tier into your benchmark pool.
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#0d1320]/80 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-2.5">Player</th>
                  <th className="px-3 py-2.5 text-right">K/D/A</th>
                  <th className="px-3 py-2.5 text-right">K/D</th>
                  <th className="px-3 py-2.5 text-right">ADR</th>
                  <th className="px-3 py-2.5 text-right">KAST</th>
                  <th className="px-3 py-2.5 text-right">HS%</th>
                  <th className="px-3 py-2.5 text-right">Util/Rd</th>
                  <th className="px-3 py-2.5 text-right">Fl Ast</th>
                  <th className="px-4 py-2.5 text-right">Untraded</th>
                </tr>
              </thead>
              <tbody>
                {renderTeamRows('Counter-Terrorist', ctPlayers, 'text-sky-400')}
                {renderTeamRows('Terrorist', tPlayers, 'text-amber-400')}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
