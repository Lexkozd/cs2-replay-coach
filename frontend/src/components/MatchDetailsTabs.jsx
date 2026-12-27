import { useState } from 'react'
import { BarChart3, Users } from 'lucide-react'
import { formatOrdinal } from '../api'

function StatusPill({ status }) {
  if (status === 'strength') {
    return <span className="drawful-stamp drawful-stamp-green text-[9px]">Strength</span>
  }
  if (status === 'focus') {
    return <span className="drawful-stamp drawful-stamp-coral text-[9px]">Focus</span>
  }
  return (
    <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase border border-[#18181b]/30 bg-[#f0ece1] text-[#52525b]">
      Average
    </span>
  )
}

export default function MatchDetailsTabs({ insights, matchDetail, initialTab = 'breakdown' }) {
  const [tab, setTab] = useState(initialTab)
  const stats = insights?.stats || []
  const players = matchDetail?.players || []
  const ctPlayers = players.filter((p) => p.team === 'CT')
  const tPlayers = players.filter((p) => p.team === 'T')

  const renderTeamRows = (teamLabel, teamPlayers, accentClass) => (
    <>
      <tr className="bg-[#f0ece1] border-t-2 border-[#18181b]/20">
        <td colSpan={9} className={`px-4 py-1.5 text-[10.5px] font-display tracking-wide ${accentClass}`}>
          {teamLabel} Side ({teamPlayers.length})
        </td>
      </tr>
      {teamPlayers.map((p) => (
        <tr
          key={p.id}
          className={`border-t border-[#18181b]/12 transition ${
            p.is_focus_player
              ? 'bg-[#fff0f7] hover:bg-[#ffe4f1]'
              : 'hover:bg-[#f6f4ee]'
          }`}
        >
          <td className="px-4 py-2.5 text-xs font-mono text-[#18181b] whitespace-nowrap">
            <div className="flex items-center gap-2">
              <span className={p.is_focus_player ? 'font-bold text-[#e6007e]' : 'font-bold'}>{p.player_name}</span>
              {p.is_focus_player && (
                <span className="drawful-stamp drawful-stamp-magenta text-[8.5px]">You</span>
              )}
            </div>
          </td>
          <td className="px-3 py-2.5 text-xs font-mono text-right text-[#18181b]">
            {p.kills}/{p.deaths}/{p.assists}
          </td>
          <td className="px-3 py-2.5 text-xs font-mono text-right text-[#18181b]">
            {p.kd_ratio.toFixed(2)}
          </td>
          <td className="px-3 py-2.5 text-xs font-mono text-right text-[#e6007e] font-bold">
            {p.adr.toFixed(1)}
          </td>
          <td className="px-3 py-2.5 text-xs font-mono text-right text-[#18181b]">
            {p.kast_pct.toFixed(1)}%
          </td>
          <td className="px-3 py-2.5 text-xs font-mono text-right text-[#52525b]">
            {p.hs_pct.toFixed(1)}%
          </td>
          <td className="px-3 py-2.5 text-xs font-mono text-right text-[#52525b]">
            {p.utility_damage_per_round.toFixed(1)}
          </td>
          <td className="px-3 py-2.5 text-xs font-mono text-right text-[#52525b]">
            {p.flash_assists_per_match.toFixed(0)}
          </td>
          <td className="px-4 py-2.5 text-xs font-mono text-right text-[#52525b]">
            {p.untraded_death_pct.toFixed(1)}%
          </td>
        </tr>
      ))}
    </>
  )

  return (
    <div className="drawful-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-3 border-b-2 border-[#18181b] bg-[#f0ece1]">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setTab('breakdown')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 font-mono text-xs font-bold uppercase rounded-t-md border-2 border-b-0 transition cursor-pointer ${
              tab === 'breakdown'
                ? 'bg-[#fffdf8] border-[#18181b] text-[#e6007e] -mb-[2px] pb-[10px]'
                : 'border-transparent text-[#52525b] hover:text-[#18181b]'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Stat Breakdown
          </button>
          <button
            type="button"
            onClick={() => setTab('scoreboard')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 font-mono text-xs font-bold uppercase rounded-t-md border-2 border-b-0 transition cursor-pointer ${
              tab === 'scoreboard'
                ? 'bg-[#fffdf8] border-[#18181b] text-[#e6007e] -mb-[2px] pb-[10px]'
                : 'border-transparent text-[#52525b] hover:text-[#18181b]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            10-Player Scoreboard
          </button>
        </div>

        <div className="text-[10.5px] text-[#52525b] pb-2 font-mono">
          Pool: <strong className="text-[#18181b]">{insights?.static_sample_count ?? 500}</strong> seed
          {' + '}
          <strong className="text-[#22864b]">{insights?.crowd_sample_count ?? 0}</strong> crowd
        </div>
      </div>

      {tab === 'breakdown' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f9f7f2] text-[10px] font-mono font-bold uppercase tracking-wider text-[#52525b] border-b-2 border-[#18181b]/15">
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
                <tr key={s.stat_key} className="border-t border-[#18181b]/12 hover:bg-[#f6f4ee] transition">
                  <td className="px-4 py-3 text-sm font-display text-[#18181b] whitespace-nowrap">
                    {s.label}
                    {!s.higher_is_better && (
                      <span className="ml-1.5 text-[9.5px] font-mono text-[#71717a]">
                        (lower is better)
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-[11px] font-mono text-[#52525b] whitespace-nowrap">
                    {s.category}
                  </td>
                  <td className="px-3 py-3 text-xs font-mono font-bold text-right text-[#18181b]">
                    {s.player_display}
                  </td>
                  <td className="px-3 py-3 text-xs font-mono text-right text-[#52525b]">
                    {s.rank_avg_display}
                  </td>
                  <td className="px-3 py-3 text-[11px] font-mono text-right text-[#71717a] whitespace-nowrap">
                    {s.p25} – {s.p75}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <div className="relative h-2.5 flex-1 rounded-[2px] border border-[#18181b] bg-[#ede9de] overflow-hidden">
                        <div
                          className={`h-full ${
                            s.status === 'strength'
                              ? 'bg-[#22864b]'
                              : s.status === 'focus'
                              ? 'bg-[#c86455]'
                              : 'bg-[#e6007e]'
                          }`}
                          style={{ width: `${s.percentile}%` }}
                        />
                        <div
                          className="absolute top-0 bottom-0 w-[2px] bg-[#18181b]"
                          style={{ left: '50%' }}
                        />
                      </div>
                      <span className="text-[11px] font-mono font-bold text-[#18181b] w-10 text-right">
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
          <div className="px-4 py-2.5 bg-[#f4fbf6] border-b border-[#18181b]/15 text-xs font-mono text-[#1f7a44] flex items-center gap-2">
            <Users className="w-4 h-4 shrink-0" />
            <span>
              <strong>Crowd-sourced pool:</strong> Each 10-player replay anonymously contributes all <strong>9 other lobby players</strong> at this rank tier.
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f9f7f2] text-[10px] font-mono font-bold uppercase tracking-wider text-[#52525b]">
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
                {renderTeamRows('Counter-Terrorist', ctPlayers, 'text-[#1d4ed8]')}
                {renderTeamRows('Terrorist', tPlayers, 'text-[#b43c2c]')}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
