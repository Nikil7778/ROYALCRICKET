import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Compass,
  Crown,
  Layers,
  PlusCircle,
  Shield,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Player } from '../types';
import { CricketCard } from '../components/CricketCard';

export function LandingPage() {
  const navigate = useNavigate();
  const [featuredPlayers, setFeaturedPlayers] = useState<Player[]>([]);
  const [joinCode, setJoinCode] = useState('');

  useEffect(() => {
    apiFetch<{ players: Player[] }>('/api/players?limit=4&sortBy=rating')
      .then((res) => setFeaturedPlayers(res.players.slice(0, 4)))
      .catch(() => {});
  }, []);

  const handleQuickJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (cleaned) {
      navigate(`/room-hub?join=${encodeURIComponent(cleaned)}`);
    } else {
      navigate('/room-hub');
    }
  };

  return (
    <div className="relative min-h-[calc(100vh-4rem)] overflow-hidden bg-[#080A12]">
      {/* Architectural Night Stadium Backdrop & Floodlights */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-25 scale-105"
          style={{ backgroundImage: "url('/assets/stadium-field.jpg')" }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#080A12]/80 via-[#080A12]/70 to-[#080A12]" />

        {/* Left & Right Stadium Floodlight Beams */}
        <div
          className="absolute -top-32 -left-24 w-[620px] h-[620px] rounded-full opacity-25 blur-3xl"
          style={{
            background: 'radial-gradient(circle, rgba(245,215,122,0.45) 0%, rgba(37,99,235,0.18) 45%, transparent 72%)',
          }}
        />
        <div
          className="absolute -top-32 -right-24 w-[620px] h-[620px] rounded-full opacity-25 blur-3xl"
          style={{
            background: 'radial-gradient(circle, rgba(147,51,234,0.38) 0%, rgba(212,175,55,0.22) 45%, transparent 72%)',
          }}
        />
        {/* Subtle Horizon Pitch Ring */}
        <div className="absolute left-1/2 top-[58%] -translate-x-1/2 w-[1100px] h-[420px] rounded-[100%] border border-[#D4AF37]/15 opacity-60" />
      </div>

      {/* Hero Content */}
      <section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid lg:grid-cols-12 gap-12 items-center">
          {/* Left Column: Title, Tagline, Actions */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65 }}
            className="lg:col-span-6 space-y-7"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#111522]/90 border border-[#D4AF37]/35 text-[11px] font-semibold tracking-[0.22em] uppercase text-[#F5D77A]">
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
              Multiplayer Collectible Draft Arena
            </div>

            <div className="space-y-3">
              <h1 className="font-display font-extrabold text-4xl sm:text-5xl lg:text-6xl tracking-tight leading-[1.06]">
                <span className="gold-gradient-text">ROYAL CRICKET</span>
                <br />
                <span className="text-white">DRAFT ARENA</span>
              </h1>
              <p className="font-display text-sm sm:text-base tracking-[0.28em] uppercase text-[#D4AF37]">
                DRAFT YOUR LEGENDS. BUILD YOUR LEGACY.
              </p>
            </div>

            <p className="text-base sm:text-lg text-[#A5A5B5] max-w-xl leading-relaxed">
              Command private multiplayer rooms of up to 10 strategists. Draft verified international legends across four tactical categories, outmaneuver rivals with limited passes, and unveil your final Playing XI beneath the stadium floodlights.
            </p>

            {/* Primary CTA Buttons */}
            <div className="flex flex-wrap items-center gap-3.5">
              <Link
                to="/room-hub?mode=create"
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl font-display font-bold text-sm tracking-wider uppercase gold-btn"
              >
                <PlusCircle className="w-4 h-4" />
                Create Room
              </Link>

              <Link
                to="/room-hub?mode=join"
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl font-display font-bold text-sm tracking-wider uppercase bg-[#111522] border border-[#D4AF37]/45 text-[#F5D77A] hover:bg-[#D4AF37]/10 transition-colors"
              >
                <Users className="w-4 h-4" />
                Join Room
              </Link>

              <Link
                to="/players"
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl text-sm font-semibold text-white/90 bg-white/5 border border-white/10 hover:border-[#D4AF37]/40 hover:text-white transition-colors"
              >
                <Compass className="w-4 h-4 text-[#D4AF37]" />
                Explore Players
              </Link>
            </div>

            {/* Quick Room Code Bar */}
            <form
              onSubmit={handleQuickJoin}
              className="royal-glass rounded-xl p-2 flex items-center gap-2 max-w-md"
            >
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ENTER PRIVATE ROOM CODE (E.G. ROY742)"
                maxLength={10}
                className="flex-1 bg-transparent px-3 py-2 text-xs sm:text-sm font-mono-num tracking-widest text-white placeholder:text-[#A5A5B5]/60 focus:outline-none uppercase"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#D4AF37]/20 hover:bg-[#D4AF37]/35 border border-[#D4AF37]/50 text-[#F5D77A] text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
              >
                Enter <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>
          </motion.div>

          {/* Right Column: Animated Shield Card Showcase */}
          <div className="lg:col-span-6 flex items-center justify-center relative min-h-[420px]">
            <div className="relative w-full max-w-[540px] h-[420px] flex items-center justify-center">
              {featuredPlayers.length > 0 ? (
                featuredPlayers.slice(0, 3).map((player, idx) => {
                  const offsets = [
                    { x: -135, y: 18, rotate: -10, z: 10, scale: 0.88 },
                    { x: 0, y: -8, rotate: 0, z: 30, scale: 1 },
                    { x: 135, y: 22, rotate: 10, z: 20, scale: 0.88 },
                  ][idx];
                  return (
                    <motion.div
                      key={player.id}
                      initial={{ opacity: 0, y: 40, scale: 0.85 }}
                      animate={{
                        opacity: 1,
                        x: offsets.x,
                        y: offsets.y,
                        rotate: offsets.rotate,
                        scale: offsets.scale,
                      }}
                      transition={{ duration: 0.7, delay: idx * 0.15 }}
                      style={{ zIndex: offsets.z }}
                      className="absolute hidden sm:block"
                    >
                      <CricketCard player={player} size="md" />
                    </motion.div>
                  );
                })
              ) : (
                <div className="royal-glass rounded-2xl p-8 text-center max-w-sm border border-[#D4AF37]/30">
                  <Crown className="w-12 h-12 text-[#D4AF37] mx-auto mb-3 animate-pulse" />
                  <p className="font-display text-lg text-[#F5D77A]">Royal Card Vault</p>
                  <p className="text-xs text-[#A5A5B5] mt-1">
                    Verified international cricketer collectibles loading from the arena database.
                  </p>
                </div>
              )}

              {/* Mobile single featured card */}
              {featuredPlayers[0] && (
                <div className="sm:hidden">
                  <CricketCard player={featuredPlayers[0]} size="md" />
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Gameplay Flow Breakdown */}
      <section className="relative z-10 border-t border-[#D4AF37]/15 bg-[#0B0E18]/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 gap-4">
            <div>
              <p className="text-xs font-bold tracking-[0.24em] uppercase text-[#D4AF37]">
                Four-Stage Tactical Format
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
                How the Royal Draft Unfolds
              </h2>
            </div>
            <Link
              to="/players"
              className="text-xs font-semibold tracking-wider uppercase text-[#F5D77A] hover:underline flex items-center gap-1.5"
            >
              Browse International Pool <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                step: '01',
                icon: <Users className="w-5 h-5 text-[#F5D77A]" />,
                title: 'Private Room & Rules',
                desc: 'Host a 2–10 player room. The arena scales card stacks automatically (U×12 Batters, All-Rounders, Bowlers & U×5 Keepers) and enforces custom pass limits.',
              },
              {
                step: '02',
                icon: <Layers className="w-5 h-5 text-red-400" />,
                title: 'Four-Category Draft',
                desc: 'Draft turn-by-turn across Batters, All-Rounders, Bowlers, and Wicketkeepers. Advance together only when every participant locks Next Set.',
              },
              {
                step: '03',
                icon: <Shield className="w-5 h-5 text-emerald-400" />,
                title: 'Squad Builder XI',
                desc: 'Assemble your best 11 from drafted cards, set batting order 1–11, and designate your Captain, Vice-Captain, and Wicketkeeper.',
              },
              {
                step: '04',
                icon: <Trophy className="w-5 h-5 text-[#D4AF37]" />,
                title: 'Stadium Presentation',
                desc: 'Unveil your Playing XI on a floodlit international cricket ground, export your team poster, and compare squads in the Multiplayer Gallery.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="royal-panel rounded-xl p-6 hover:border-[#D4AF37]/45 transition-colors"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="w-10 h-10 rounded-lg bg-[#080A12] border border-[#D4AF37]/30 flex items-center justify-center">
                    {item.icon}
                  </div>
                  <span className="font-mono-num text-xs font-bold text-[#D4AF37]/70">
                    STAGE {item.step}
                  </span>
                </div>
                <h3 className="font-display font-bold text-lg text-white mb-2">{item.title}</h3>
                <p className="text-xs sm:text-sm text-[#A5A5B5] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

