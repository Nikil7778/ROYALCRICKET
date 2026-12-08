import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toPng } from 'html-to-image';
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  Download,
  GitCompare,
  Move,
  RotateCcw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { GalleryTeam, PlayingXISlot, RoomState } from '../types';
import { PlayerAvatar } from '../components/PlayerAvatar';

const ZONE_LABELS: Record<string, string> = {
  OPENER: 'Opener',
  TOP_ORDER: 'Top Order',
  MIDDLE_ORDER: 'Middle Order',
  ALL_ROUNDER: 'All-Rounder',
  BOWLER: 'Bowler',
  WICKETKEEPER: 'Wicketkeeper',
};

export function PlayingXIPresentationPage() {
  const { code, participantId } = useParams<{ code: string; participantId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const posterRef = useRef<HTMLDivElement | null>(null);

  const [state, setState] = useState<RoomState | null>(null);
  const [team, setTeam] = useState<GalleryTeam | null>(null);
  const [slots, setSlots] = useState<PlayingXISlot[]>([]);
  const [revealCount, setRevealCount] = useState(11);
  const [revealComplete, setRevealComplete] = useState(true);
  const [rearrangeMode, setRearrangeMode] = useState(false);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!code) return;
    apiFetch<{ state: RoomState }>(`/api/rooms/${code}`)
      .then((res) => {
        setState(res.state);
        const found =
          res.state.galleryTeams.find((t) => t.participantId === participantId) ||
          res.state.galleryTeams.find((t) => t.participantId === res.state.me?.id) ||
          res.state.galleryTeams[0] ||
          null;
        if (found) {
          setTeam(found);
          setSlots(found.slots);
        }
      })
      .catch(() => {});
  }, [code, participantId]);

  const startRevealAnimation = () => {
    setRevealCount(0);
    setRevealComplete(false);
  };

  useEffect(() => {
    if (searchParams.get('reveal') === '1' && team) {
      startRevealAnimation();
    }
  }, [team?.id]);

  useEffect(() => {
    if (revealCount >= 11) {
      const t = setTimeout(() => setRevealComplete(true), 350);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setRevealCount((c) => c + 1), 240);
    return () => clearTimeout(t);
  }, [revealCount]);

  const handleFieldClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!rearrangeMode || !selectedSlotId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(92, Math.max(8, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(92, Math.max(8, ((e.clientY - rect.top) / rect.height) * 100));
    setSlots((prev) =>
      prev.map((s) => (s.id === selectedSlotId ? { ...s, posX: x, posY: y } : s))
    );
    setSelectedSlotId(null);
  };

  const handleExportPoster = async () => {
    if (!posterRef.current || !team) return;
    setExporting(true);
    try {
      const dataUrl = await toPng(posterRef.current, {
        cacheBust: true,
        backgroundColor: '#080A12',
        pixelRatio: 2,
      });
      const link = document.createElement('a');
      link.download = `${team.teamName.replace(/[^a-z0-9]+/gi, '_')}_Playing_XI.png`;
      link.href = dataUrl;
      link.click();
    } catch {
      // ignore export failures if tainted cross-origin image
    } finally {
      setExporting(false);
    }
  };

  if (!state || !team) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-[#A5A5B5]">Loading Official Team Presentation...</p>
      </div>
    );
  }

  const openers = slots.filter((s) => s.fieldZone === 'OPENER');
  const middle = slots.filter((s) => s.fieldZone === 'MIDDLE_ORDER' || s.fieldZone === 'TOP_ORDER');
  const allRounders = slots.filter((s) => s.fieldZone === 'ALL_ROUNDER');
  const bowlers = slots.filter((s) => s.fieldZone === 'BOWLER');
  const keepers = slots.filter((s) => s.fieldZone === 'WICKETKEEPER');

  return (
    <div className="min-h-screen bg-[#080A12] pb-16">
      {/* Top Action Bar */}
      <div className="border-b border-[#D4AF37]/25 bg-[#0A0D17]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(`/room/${state.room.code}/gallery`)}
              className="px-3.5 py-2 rounded-xl bg-[#111522] border border-white/10 hover:border-[#D4AF37]/50 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Return to Room / Gallery
            </button>
            <button
              type="button"
              onClick={() => navigate(`/room/${state.room.code}/gallery?compare=${team.participantId}`)}
              className="px-3.5 py-2 rounded-xl bg-[#111522] border border-white/10 hover:border-[#D4AF37]/50 text-xs font-semibold text-[#F5D77A] flex items-center gap-1.5 cursor-pointer"
            >
              <GitCompare className="w-3.5 h-3.5" /> Compare Teams
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={startRevealAnimation}
              className="px-3.5 py-2 rounded-xl bg-[#111522] border border-[#D4AF37]/30 text-xs font-semibold text-[#F5D77A] flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Replay Reveal
            </button>
            <button
              type="button"
              onClick={() => {
                setRearrangeMode((r) => !r);
                setSelectedSlotId(null);
              }}
              className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                rearrangeMode
                  ? 'bg-[#D4AF37] text-[#080A12] border-[#FFF3B0]'
                  : 'bg-[#111522] text-white border-white/10'
              }`}
            >
              <Move className="w-3.5 h-3.5" /> {rearrangeMode ? 'Done Rearranging' : 'Rearrange Field'}
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportPoster}
              className="px-4 py-2 rounded-xl gold-btn text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> {exporting ? 'Exporting...' : 'Share Team Poster'}
            </button>
          </div>
        </div>
      </div>

      {/* Main Exportable Stadium Poster Container */}
      <div ref={posterRef} className="relative overflow-hidden">
        {/* Floodlit Stadium Backdrop */}
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-10 space-y-6">
          {/* Team Official Header */}
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            className="royal-glass rounded-2xl p-6 text-center relative overflow-hidden"
          >
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-[#D4AF37]/10 to-transparent" />
            <div className="relative z-10 space-y-1.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/50 text-[10px] font-bold uppercase tracking-[0.26em] text-[#F5D77A]">
                <Trophy className="w-3.5 h-3.5" /> Official Team Playing XI • 11 Players
              </div>
              <h1 className="font-display text-3xl sm:text-5xl font-extrabold gold-gradient-text tracking-wide">
                {team.teamName}
              </h1>
              <p className="text-xs sm:text-sm text-[#A5A5B5]">
                Owner: <strong className="text-white">{team.ownerName}</strong> • Arena:{' '}
                <strong className="text-[#F5D77A]">{state.room.name}</strong>
              </p>

              {revealComplete && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="inline-flex items-center gap-1.5 mt-2 px-4 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-xs font-extrabold tracking-[0.22em] uppercase"
                >
                  <CheckCircle2 className="w-4 h-4" /> FINAL XI CONFIRMED
                </motion.div>
              )}
            </div>
          </motion.div>

          {rearrangeMode && (
            <div className="px-4 py-2.5 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/50 text-[#F5D77A] text-xs text-center">
              {selectedSlotId
                ? 'Now click anywhere on the cricket oval to move the selected player.'
                : 'Click a player badge on the field, then click their new tactical position.'}
            </div>
          )}

          {/* Stadium Formation + Batting Order */}
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* Cricket Ground Formation */}
            <div className="lg:col-span-8">
              <div
                onClick={handleFieldClick}
                className={`relative w-full aspect-[4/3] sm:aspect-[16/11] rounded-3xl overflow-hidden border-2 border-[#D4AF37]/45 shadow-[0_25px_70px_rgba(0,0,0,0.85)] ${
                  rearrangeMode ? 'cursor-crosshair' : ''
                }`}
              >
                {/* Stadium Field Image */}
                <img
                  src="/assets/stadium-field.jpg"
                  alt="International Cricket Stadium Ground"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                {/* Atmospheric Darkened Surroundings */}
                <div
                  className="absolute inset-0 transition-opacity duration-700"
                  style={{
                    background:
                      'radial-gradient(circle at 50% 50%, rgba(8,10,18,0.12) 35%, rgba(8,10,18,0.72) 100%)',
                  }}
                />

                {/* Formation Zone Guide Badges */}
                <div className="pointer-events-none absolute top-3 left-4 px-2.5 py-1 rounded bg-black/60 border border-[#D4AF37]/30 text-[9px] uppercase tracking-widest text-[#F5D77A]">
                  Bowling & Pace Attack
                </div>
                <div className="pointer-events-none absolute bottom-3 left-4 px-2.5 py-1 rounded bg-black/60 border border-[#D4AF37]/30 text-[9px] uppercase tracking-widest text-[#F5D77A]">
                  Wicketkeeper & Opening Command
                </div>

                {/* 11 Player Nodes */}
                {slots.map((slot, idx) => {
                  const isVisible = idx < revealCount;
                  const isC = slot.playerId === team.captainPlayerId;
                  const isVC = slot.playerId === team.viceCaptainPlayerId;
                  const isWK = slot.playerId === team.wicketkeeperPlayerId;
                  const isSelected = selectedSlotId === slot.id;

                  return (
                    <motion.div
                      key={slot.id}
                      initial={{ opacity: 0, scale: 0.4 }}
                      animate={
                        isVisible
                          ? { opacity: 1, scale: isC || isVC ? 1.06 : 1 }
                          : { opacity: 0, scale: 0.4 }
                      }
                      transition={{ type: 'spring', stiffness: 240, damping: 20 }}
                      onClick={(e) => {
                        if (!rearrangeMode) return;
                        e.stopPropagation();
                        setSelectedSlotId(slot.id);
                      }}
                      style={{
                        left: `${slot.posX}%`,
                        top: `${slot.posY}%`,
                        transform: 'translate(-50%, -50%)',
                      }}
                      className={`absolute z-10 flex flex-col items-center w-[76px] sm:w-[96px] ${
                        rearrangeMode ? 'cursor-pointer' : ''
                      }`}
                    >
                      {/* Badges (C / VC / WK) */}
                      <div className="flex items-center gap-0.5 mb-0.5">
                        {isC && (
                          <span className="px-1.5 py-[1px] rounded bg-[#D4AF37] text-[#080A12] text-[8px] font-black tracking-wider shadow">
                            C
                          </span>
                        )}
                        {isVC && (
                          <span className="px-1.5 py-[1px] rounded bg-purple-600 text-white text-[8px] font-black tracking-wider shadow">
                            VC
                          </span>
                        )}
                        {isWK && (
                          <span className="px-1.5 py-[1px] rounded bg-emerald-500 text-[#080A12] text-[8px] font-black tracking-wider shadow">
                            WK
                          </span>
                        )}
                      </div>

                      {/* Real Player Photo Frame */}
                      <div
                        className={`relative w-12 h-14 sm:w-14 sm:h-16 rounded-xl overflow-hidden border-2 shadow-xl transition-all ${
                          isSelected
                            ? 'border-white ring-4 ring-[#F5D77A]'
                            : isC
                              ? 'border-[#F5D77A] shadow-[0_0_20px_rgba(245,215,122,0.75)]'
                              : isVC
                                ? 'border-purple-400 shadow-[0_0_16px_rgba(192,132,252,0.65)]'
                                : 'border-[#D4AF37]/80'
                        }`}
                      >
                        <PlayerAvatar player={slot.player} compact className="w-full h-full" />
                        <span className="absolute bottom-0.5 left-0.5 text-[10px] leading-none drop-shadow">
                          {slot.player.countryFlag}
                        </span>
                      </div>

                      {/* Nameplate */}
                      <div className="mt-1 px-2 py-0.5 rounded-md bg-[#080A12]/90 border border-[#D4AF37]/45 text-center w-full shadow-lg">
                        <div className="text-[9px] sm:text-[10px] font-bold text-white truncate">
                          {slot.player.fullName}
                        </div>
                        <div className="text-[8px] text-[#F5D77A] uppercase tracking-wider truncate">
                          {ZONE_LABELS[slot.fieldZone] || slot.player.primaryCategory.replace('_', ' ')}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              {/* Tactical Unit Separation Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mt-4">
                {[
                  { label: 'Openers', items: openers, color: 'border-red-500/40' },
                  { label: 'Middle Order', items: middle, color: 'border-amber-500/40' },
                  { label: 'All-Rounders', items: allRounders, color: 'border-purple-500/40' },
                  { label: 'Bowlers', items: bowlers, color: 'border-blue-500/40' },
                  { label: 'Wicketkeeper', items: keepers, color: 'border-emerald-500/40' },
                ].map((unit) => (
                  <div key={unit.label} className={`royal-panel rounded-xl p-3 border ${unit.color}`}>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#F5D77A] mb-1">
                      {unit.label} ({unit.items.length})
                    </div>
                    <div className="space-y-0.5">
                      {unit.items.map((s) => (
                        <div key={s.id} className="text-[11px] text-white/90 truncate">
                          {s.player.countryFlag} {s.player.fullName}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Separate Batting Order Card */}
            <div className="lg:col-span-4 royal-glass rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#D4AF37]/25 pb-3">
                <h2 className="font-display text-lg font-bold text-[#F5D77A] flex items-center gap-2">
                  <Sparkles className="w-4 h-4" /> Official Batting Order
                </h2>
                <span className="text-xs font-mono-num text-[#A5A5B5]">XI</span>
              </div>

              <div className="space-y-2">
                {slots.map((slot) => {
                  const isC = slot.playerId === team.captainPlayerId;
                  const isVC = slot.playerId === team.viceCaptainPlayerId;
                  const isWK = slot.playerId === team.wicketkeeperPlayerId;
                  return (
                    <div
                      key={slot.id}
                      className={`flex items-center gap-3 p-2 rounded-xl border ${
                        isC
                          ? 'bg-[#D4AF37]/15 border-[#D4AF37]/60'
                          : 'bg-[#080A12]/80 border-white/10'
                      }`}
                    >
                      <div className="w-6 h-6 rounded-lg bg-[#111522] border border-[#D4AF37]/30 flex items-center justify-center font-mono-num text-xs font-bold text-[#F5D77A] shrink-0">
                        {slot.battingOrder}
                      </div>
                      <PlayerAvatar player={slot.player} compact className="w-9 h-10 rounded-lg shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                          <span>{slot.player.fullName}</span>
                          {isC && (
                            <span className="px-1 py-0.2 rounded bg-[#D4AF37] text-[#080A12] text-[8px] font-black">
                              C
                            </span>
                          )}
                          {isVC && (
                            <span className="px-1 py-0.2 rounded bg-purple-600 text-white text-[8px] font-black">
                              VC
                            </span>
                          )}
                          {isWK && (
                            <span className="px-1 py-0.2 rounded bg-emerald-500 text-[#080A12] text-[8px] font-black">
                              WK
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[#A5A5B5]">
                          {slot.player.countryFlag} {slot.player.country} •{' '}
                          {ZONE_LABELS[slot.fieldZone] || slot.player.primaryCategory}
                        </div>
                      </div>
                      <div className="font-mono-num text-xs font-bold text-[#F5D77A]">
                        {slot.player.stats?.overallRating}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

