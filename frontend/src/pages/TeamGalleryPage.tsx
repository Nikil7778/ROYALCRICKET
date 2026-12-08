import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Crown, Eye, GitCompare, Shield, Trophy, Users } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useSession } from '../context/SessionContext';
import { GalleryTeam, RoomState } from '../types';
import { PlayerAvatar } from '../components/PlayerAvatar';

export function TeamGalleryPage() {
  const { code } = useParams<{ code: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { socket } = useSession();

  const [state, setState] = useState<RoomState | null>(null);
  const [compareA, setCompareA] = useState<string>(searchParams.get('compare') || '');
  const [compareB, setCompareB] = useState<string>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!code) return;
    apiFetch<{ state: RoomState }>(`/api/rooms/${code}`)
      .then((res) => {
        setState(res.state);
        if (res.state.galleryTeams.length >= 2) {
          setCompareA((prev) => prev || res.state.galleryTeams[0].participantId);
          setCompareB((prev) => prev || res.state.galleryTeams[1].participantId);
        }
      })
      .finally(() => setLoading(false));
  }, [code]);

  useEffect(() => {
    if (!socket || !code) return;
    socket.emit('room:subscribe', { code });
    const onRoomState = ({ state: nextState }: { state: RoomState }) => {
      setState(nextState);
    };
    socket.on('room:state', onRoomState);
    return () => {
      socket.off('room:state', onRoomState);
    };
  }, [socket, code]);

  if (loading || !state) {
    return <div className="max-w-7xl mx-auto px-4 py-16 text-center text-[#A5A5B5]">Loading Team Gallery...</div>;
  }

  const teamStats = (team: GalleryTeam) => {
    const avgOvr =
      team.slots.reduce((acc, s) => acc + (s.player.stats?.overallRating ?? 75), 0) /
      Math.max(1, team.slots.length);
    const batAvg =
      team.slots.reduce((acc, s) => acc + (s.player.stats?.battingRating ?? 70), 0) /
      Math.max(1, team.slots.length);
    const bowlAvg =
      team.slots.reduce((acc, s) => acc + (s.player.stats?.bowlingRating ?? 65), 0) /
      Math.max(1, team.slots.length);
    return { avgOvr: avgOvr.toFixed(1), batAvg: batAvg.toFixed(1), bowlAvg: bowlAvg.toFixed(1) };
  };

  const leftTeam = state.galleryTeams.find((t) => t.participantId === compareA) || null;
  const rightTeam = state.galleryTeams.find((t) => t.participantId === compareB) || null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header */}
      <div className="royal-glass rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.22em] text-[#D4AF37] flex items-center gap-1.5">
            <Trophy className="w-4 h-4" /> Multiplayer Team Gallery
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
            {state.room.name} — Final Playing XIs
          </h1>
          <p className="text-xs text-[#A5A5B5] mt-1">
            {state.galleryTeams.length} of {state.participants.length} strategists have unveiled their final Playing XI.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => navigate(`/room/${state.room.code}/squad`)}
            className="px-4 py-2.5 rounded-xl bg-[#111522] border border-[#D4AF37]/40 text-xs font-bold text-[#F5D77A] flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> My Squad Builder
          </button>
        </div>
      </div>

      {/* Gallery Grid */}
      {state.galleryTeams.length === 0 ? (
        <div className="royal-panel rounded-2xl p-12 text-center space-y-3">
          <Users className="w-10 h-10 text-[#D4AF37] mx-auto" />
          <h3 className="font-display text-xl text-white">No Playing XIs Submitted Yet</h3>
          <p className="text-xs text-[#A5A5B5]">
            Once participants finalize their 11 players in Squad Builder, their teams will appear here.
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {state.galleryTeams.map((team) => {
            const cap = team.slots.find((s) => s.playerId === team.captainPlayerId)?.player;
            const vc = team.slots.find((s) => s.playerId === team.viceCaptainPlayerId)?.player;
            const metrics = teamStats(team);

            const counts = {
              BAT: team.slots.filter((s) => s.player.primaryCategory === 'BATTER').length,
              AR: team.slots.filter((s) => s.player.primaryCategory === 'ALL_ROUNDER').length,
              BWL: team.slots.filter((s) => s.player.primaryCategory === 'BOWLER').length,
              WK: team.slots.filter((s) => s.player.primaryCategory === 'WICKETKEEPER').length,
            };

            return (
              <div key={team.id} className="royal-panel rounded-2xl p-5 space-y-4 hover:border-[#D4AF37]/45 transition-colors">
                <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
                  <div>
                    <h2 className="font-display text-xl font-bold gold-gradient-text">{team.teamName}</h2>
                    <div className="text-xs text-[#A5A5B5] mt-0.5">
                      Commander: <strong className="text-white">{team.ownerName}</strong>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono-num text-lg font-bold text-[#F5D77A]">{metrics.avgOvr}</div>
                    <div className="text-[9px] uppercase tracking-widest text-[#A5A5B5]">AVG OVR</div>
                  </div>
                </div>

                {/* Leadership & Composition */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap gap-2">
                    <span className="px-2 py-1 rounded bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F5D77A]">
                      C: {cap?.fullName || '—'}
                    </span>
                    <span className="px-2 py-1 rounded bg-purple-500/15 border border-purple-400/40 text-purple-200">
                      VC: {vc?.fullName || '—'}
                    </span>
                  </div>
                  <div className="font-mono-num text-[11px] text-[#A5A5B5]">
                    {counts.BAT}B • {counts.AR}AR • {counts.BWL}BW • {counts.WK}WK
                  </div>
                </div>

                {/* 11 Portraits Strip */}
                <div className="grid grid-cols-6 sm:grid-cols-11 gap-1.5">
                  {team.slots.map((slot) => (
                    <div key={slot.id} className="flex flex-col items-center" title={slot.player.fullName}>
                      <div className="w-full aspect-[3/4] rounded-lg overflow-hidden border border-[#D4AF37]/30 relative">
                        <PlayerAvatar player={slot.player} compact className="w-full h-full" />
                        {slot.playerId === team.captainPlayerId && (
                          <span className="absolute top-0.5 left-0.5 px-1 rounded bg-[#D4AF37] text-[#080A12] text-[7px] font-black">
                            C
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => navigate(`/room/${state.room.code}/presentation/${team.participantId}`)}
                  className="w-full py-2.5 rounded-xl gold-btn text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Eye className="w-4 h-4" /> Open Stadium Presentation
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Side-by-Side Team Comparison */}
      {state.galleryTeams.length >= 2 && (
        <div className="royal-glass rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#D4AF37]/25 pb-4">
            <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
              <GitCompare className="w-5 h-5 text-[#D4AF37]" /> Side-by-Side Squad Comparison
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={compareA}
                onChange={(e) => setCompareA(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-[#080A12] border border-[#D4AF37]/40 text-xs text-white"
              >
                {state.galleryTeams.map((t) => (
                  <option key={t.participantId} value={t.participantId}>
                    {t.teamName} ({t.ownerName})
                  </option>
                ))}
              </select>
              <span className="text-xs font-bold text-[#D4AF37]">VS</span>
              <select
                value={compareB}
                onChange={(e) => setCompareB(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-[#080A12] border border-[#D4AF37]/40 text-xs text-white"
              >
                {state.galleryTeams.map((t) => (
                  <option key={t.participantId} value={t.participantId}>
                    {t.teamName} ({t.ownerName})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {leftTeam && rightTeam && (
            <div className="grid md:grid-cols-2 gap-6">
              {[leftTeam, rightTeam].map((t) => {
                const m = teamStats(t);
                return (
                  <div key={t.id} className="rounded-xl bg-[#080A12] border border-white/10 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-display font-bold text-base text-[#F5D77A]">{t.teamName}</div>
                        <div className="text-[11px] text-[#A5A5B5]">{t.ownerName}</div>
                      </div>
                      <div className="flex gap-3 text-center font-mono-num text-xs">
                        <div>
                          <div className="font-bold text-white">{m.avgOvr}</div>
                          <div className="text-[9px] text-[#A5A5B5]">OVR</div>
                        </div>
                        <div>
                          <div className="font-bold text-red-300">{m.batAvg}</div>
                          <div className="text-[9px] text-[#A5A5B5]">BAT</div>
                        </div>
                        <div>
                          <div className="font-bold text-blue-300">{m.bowlAvg}</div>
                          <div className="text-[9px] text-[#A5A5B5]">BWL</div>
                        </div>
                      </div>
                    </div>
                    <div className="divide-y divide-white/5">
                      {t.slots.map((s) => (
                        <div key={s.id} className="py-1.5 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono-num text-[10px] text-[#A5A5B5] w-4">{s.battingOrder}.</span>
                            <span className="truncate text-white">{s.player.fullName}</span>
                            {s.playerId === t.captainPlayerId && (
                              <span className="px-1 rounded bg-[#D4AF37] text-[#080A12] text-[8px] font-black">C</span>
                            )}
                            {s.playerId === t.viceCaptainPlayerId && (
                              <span className="px-1 rounded bg-purple-500 text-white text-[8px] font-black">VC</span>
                            )}
                            {s.playerId === t.wicketkeeperPlayerId && (
                              <span className="px-1 rounded bg-emerald-500 text-[#080A12] text-[8px] font-black">WK</span>
                            )}
                          </div>
                          <span className="font-mono-num text-[#F5D77A]">{s.player.stats?.overallRating}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

