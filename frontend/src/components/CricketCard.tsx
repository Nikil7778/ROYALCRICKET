import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Crown, Flame, Shield, Sparkles, Swords, Zap } from 'lucide-react';
import { DraftCategory, Player } from '../types';
import { PlayerAvatar } from './PlayerAvatar';
import { soundEngine } from '../lib/sound';

interface CategoryTheme {
  label: string;
  borderGradient: string;
  accent: string;
  glow: string;
  bgTint: string;
  wingColor: string;
  icon: React.ReactNode;
}

export const CATEGORY_THEMES: Record<DraftCategory, CategoryTheme> = {
  BATTER: {
    label: 'Batter',
    borderGradient: 'from-[#F87171] via-[#DC2626] to-[#991B1B]',
    accent: '#EF4444',
    glow: 'rgba(220, 38, 38, 0.42)',
    bgTint: 'from-[#2A0E14] via-[#151515] to-[#0B0D14]',
    wingColor: '#DC2626',
    icon: <Swords className="w-3.5 h-3.5 text-red-300" />,
  },
  ALL_ROUNDER: {
    label: 'All-Rounder',
    borderGradient: 'from-[#C084FC] via-[#9333EA] to-[#581C87]',
    accent: '#A855F7',
    glow: 'rgba(147, 51, 234, 0.45)',
    bgTint: 'from-[#221038] via-[#151515] to-[#0B0D14]',
    wingColor: '#9333EA',
    icon: <Zap className="w-3.5 h-3.5 text-purple-300" />,
  },
  BOWLER: {
    label: 'Bowler',
    borderGradient: 'from-[#60A5FA] via-[#2563EB] to-[#1E3A8A]',
    accent: '#3B82F6',
    glow: 'rgba(37, 99, 235, 0.45)',
    bgTint: 'from-[#0E1F3D] via-[#151515] to-[#0B0D14]',
    wingColor: '#2563EB',
    icon: <Flame className="w-3.5 h-3.5 text-blue-300" />,
  },
  WICKETKEEPER: {
    label: 'Wicketkeeper',
    borderGradient: 'from-[#34D399] via-[#059669] to-[#064E3B]',
    accent: '#10B981',
    glow: 'rgba(5, 150, 105, 0.42)',
    bgTint: 'from-[#0A2B20] via-[#151515] to-[#0B0D14]',
    wingColor: '#059669',
    icon: <Shield className="w-3.5 h-3.5 text-emerald-300" />,
  },
};

const RARITY_STYLES: Record<string, { badge: string; ring: string }> = {
  ICONIC: { badge: 'bg-gradient-to-r from-[#F5D77A] via-[#D4AF37] to-[#F5D77A] text-[#080A12]', ring: 'shadow-[0_0_28px_rgba(245,215,122,0.55)]' },
  LEGENDARY: { badge: 'bg-[#D4AF37]/25 text-[#F5D77A] border border-[#D4AF37]/60', ring: 'shadow-[0_0_22px_rgba(212,175,55,0.4)]' },
  EPIC: { badge: 'bg-purple-500/25 text-purple-200 border border-purple-400/50', ring: '' },
  RARE: { badge: 'bg-sky-500/20 text-sky-200 border border-sky-400/40', ring: '' },
  COMMON: { badge: 'bg-white/10 text-[#A5A5B5] border border-white/15', ring: '' },
};

interface CricketCardProps {
  player: Player;
  selected?: boolean;
  onSelect?: () => void;
  actionLabel?: string;
  onAction?: (e: React.MouseEvent) => void;
  size?: 'sm' | 'md' | 'lg';
  disableFlip?: boolean;
}

export function CricketCard({
  player,
  selected = false,
  onSelect,
  actionLabel,
  onAction,
  size = 'md',
  disableFlip = false,
}: CricketCardProps) {
  const [flipped, setFlipped] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const theme = CATEGORY_THEMES[player.primaryCategory] || CATEGORY_THEMES.BATTER;
  const rarityStyle = RARITY_STYLES[player.rarity] || RARITY_STYLES.RARE;
  const stats = player.stats;

  const dimensions =
    size === 'sm'
      ? 'w-[196px] h-[312px]'
      : size === 'lg'
        ? 'w-[258px] h-[410px]'
        : 'w-[228px] h-[366px]';

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -py * 8, y: px * 8 });
  };

  const handleClick = () => {
    if (onSelect) {
      onSelect();
      return;
    }
    if (!disableFlip) {
      soundEngine.playCardFlip();
      setFlipped((f) => !f);
    }
  };

  const fmtStat = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v.toLocaleString());

  // Shield clip-path: notched top corners, side wing bevels, pointed bottom crest
  const shieldClip =
    'polygon(10% 0%, 90% 0%, 100% 6%, 100% 24%, 97% 28%, 97% 72%, 100% 76%, 100% 85%, 50% 100%, 0% 85%, 0% 76%, 3% 72%, 3% 28%, 0% 24%, 0% 6%)';

  return (
    <motion.div
      whileHover={{ y: -6, scale: 1.02 }}
      transition={{ type: 'spring', stiffness: 280, damping: 22 }}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
      onClick={handleClick}
      className={`relative ${dimensions} perspective-1200 cursor-pointer select-none group`}
      style={{
        transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
        transition: 'transform 0.15s ease-out',
      }}
    >
      {/* Extended Decorative Side Wings */}
      <div
        className="pointer-events-none absolute -left-2 top-[24%] bottom-[26%] w-3 opacity-85 transition-opacity group-hover:opacity-100"
        style={{
          background: `linear-gradient(180deg, transparent, ${selected ? '#F5D77A' : theme.wingColor}, transparent)`,
          clipPath: 'polygon(100% 0%, 0% 18%, 0% 82%, 100% 100%)',
          filter: `drop-shadow(0 0 8px ${selected ? 'rgba(245,215,122,0.8)' : theme.glow})`,
        }}
      />
      <div
        className="pointer-events-none absolute -right-2 top-[24%] bottom-[26%] w-3 opacity-85 transition-opacity group-hover:opacity-100"
        style={{
          background: `linear-gradient(180deg, transparent, ${selected ? '#F5D77A' : theme.wingColor}, transparent)`,
          clipPath: 'polygon(0% 0%, 100% 18%, 100% 82%, 0% 100%)',
          filter: `drop-shadow(0 0 8px ${selected ? 'rgba(245,215,122,0.8)' : theme.glow})`,
        }}
      />

      {/* 3D Flip Container */}
      <div
        className={`relative w-full h-full preserve-3d transition-transform duration-500 ${
          flipped ? 'rotate-y-180' : ''
        }`}
      >
        {/* FRONT FACE */}
        <div
          className={`absolute inset-0 backface-hidden p-[2.5px] transition-shadow duration-300 ${rarityStyle.ring}`}
          style={{
            clipPath: shieldClip,
            background: selected
              ? 'linear-gradient(160deg, #FFF3B0 0%, #D4AF37 50%, #F5D77A 100%)'
              : undefined,
            boxShadow: selected
              ? '0 0 36px rgba(245, 215, 122, 0.65)'
              : `0 18px 40px rgba(0,0,0,0.75), 0 0 24px ${theme.glow}`,
          }}
        >
          {/* Metallic Border Layer */}
          <div
            className={`w-full h-full p-[2px] bg-gradient-to-b ${
              selected ? 'from-[#FFF3B0] via-[#D4AF37] to-[#B8860B]' : theme.borderGradient
            }`}
            style={{ clipPath: shieldClip }}
          >
            {/* Dark Card Inner Body */}
            <div
              className={`relative w-full h-full bg-gradient-to-b ${theme.bgTint} flex flex-col overflow-hidden`}
              style={{ clipPath: shieldClip }}
            >
              {/* Ambient top spotlight */}
              <div
                className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 w-44 h-36 rounded-full blur-2xl opacity-45"
                style={{ backgroundColor: selected ? '#D4AF37' : theme.accent }}
              />

              {/* Top Section: Overall Rating, Flag, Category Icon */}
              <div className="relative z-10 flex items-start justify-between px-4 pt-3 pb-1">
                <div className="flex flex-col items-center leading-none">
                  <span className="font-display font-extrabold text-2xl text-[#F5D77A] drop-shadow">
                    {stats?.overallRating ?? 80}
                  </span>
                  <span className="text-[9px] uppercase tracking-[0.2em] text-[#A5A5B5] mt-0.5">
                    OVR
                  </span>
                </div>

                <div className="flex flex-col items-center">
                  {player.specialTag && (
                    <span className="px-2 py-0.5 rounded-sm text-[8px] font-bold tracking-[0.16em] uppercase bg-[#D4AF37]/20 text-[#F5D77A] border border-[#D4AF37]/40">
                      {player.specialTag}
                    </span>
                  )}
                  <span className={`mt-1 px-1.5 py-[1px] rounded text-[8px] font-bold tracking-wider uppercase ${rarityStyle.badge}`}>
                    {player.rarity}
                  </span>
                </div>

                <div className="flex flex-col items-center gap-1">
                  <span className="text-lg leading-none" title={player.country}>
                    {player.countryFlag}
                  </span>
                  <div
                    className="w-6 h-6 rounded-full bg-[#080A12]/80 border border-white/15 flex items-center justify-center"
                    title={theme.label}
                  >
                    {theme.icon}
                  </div>
                </div>
              </div>

              {/* Central Player Photograph (Dominates Card) */}
              <div className="relative mx-3 flex-1 min-h-0 rounded-t-md overflow-hidden border border-white/10">
                <PlayerAvatar player={player} className="w-full h-full" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#151515] via-[#151515]/70 to-transparent" />
                {selected && (
                  <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#D4AF37] text-[#080A12] text-[9px] font-extrabold tracking-widest uppercase flex items-center gap-1 shadow">
                    <Crown className="w-2.5 h-2.5" /> SELECTED
                  </div>
                )}
                {!disableFlip && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      soundEngine.playCardFlip();
                      setFlipped(true);
                    }}
                    className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/65 hover:bg-black/90 text-[9px] text-[#F5D77A] border border-[#D4AF37]/30 opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    STATS ↻
                  </button>
                )}
              </div>

              {/* Bottom Section: Name, Role, Ratings */}
              <div className="relative z-10 px-4 pt-1.5 pb-6 text-center bg-gradient-to-t from-[#090B11] via-[#12131A] to-transparent">
                <div className="font-display font-bold text-sm sm:text-[15px] text-white tracking-wide truncate">
                  {player.fullName}
                </div>
                <div className="text-[10px] uppercase tracking-[0.16em] text-[#A5A5B5] truncate mb-2">
                  {player.countryCode} • {theme.label}
                </div>

                {/* Ratings Strip */}
                <div className="grid grid-cols-3 gap-1 border-t border-[#D4AF37]/25 pt-1.5 text-center">
                  <div>
                    <div className="font-mono-num font-bold text-xs text-white">{stats?.battingRating ?? '—'}</div>
                    <div className="text-[8px] tracking-widest text-[#A5A5B5]">BAT</div>
                  </div>
                  <div className="border-x border-white/10">
                    <div className="font-mono-num font-bold text-xs text-white">{stats?.bowlingRating ?? '—'}</div>
                    <div className="text-[8px] tracking-widest text-[#A5A5B5]">BWL</div>
                  </div>
                  <div>
                    <div className="font-mono-num font-bold text-xs text-white">{stats?.fieldingRating ?? '—'}</div>
                    <div className="text-[8px] tracking-widest text-[#A5A5B5]">FLD</div>
                  </div>
                </div>

                {actionLabel && onAction && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAction(e);
                    }}
                    className="mt-2 w-full py-1.5 rounded text-[10px] font-extrabold uppercase tracking-[0.16em] gold-btn cursor-pointer"
                  >
                    {actionLabel}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* BACK FACE (Detailed Stats & Attribution) */}
        <div
          className="absolute inset-0 backface-hidden rotate-y-180 p-[2.5px]"
          style={{
            clipPath: shieldClip,
            boxShadow: `0 18px 40px rgba(0,0,0,0.8), 0 0 24px ${theme.glow}`,
          }}
        >
          <div
            className={`w-full h-full p-[2px] bg-gradient-to-b ${theme.borderGradient}`}
            style={{ clipPath: shieldClip }}
          >
            <div
              className="w-full h-full bg-[#0C0F19] px-4 pt-4 pb-6 flex flex-col justify-between text-left"
              style={{ clipPath: shieldClip }}
            >
              <div>
                <div className="flex items-center justify-between border-b border-[#D4AF37]/30 pb-1.5 mb-2">
                  <div className="min-w-0">
                    <div className="font-display font-bold text-xs text-[#F5D77A] truncate">
                      {player.fullName}
                    </div>
                    <div className="text-[9px] text-[#A5A5B5]">
                      {player.countryFlag} {player.country} • {player.activeStatus}
                    </div>
                  </div>
                  <Sparkles className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                </div>

                <div className="space-y-1 text-[10px] text-[#A5A5B5] mb-2.5">
                  <div className="flex justify-between">
                    <span>Era</span>
                    <span className="text-white font-medium">{player.cricketEra}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Bat</span>
                    <span className="text-white truncate">{player.battingStyle || 'Unavailable'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Bowl</span>
                    <span className="text-white truncate">{player.bowlingStyle || '—'}</span>
                  </div>
                </div>

                {/* International Stats Matrix */}
                <div className="rounded bg-[#141929] border border-white/10 p-2">
                  <div className="grid grid-cols-4 text-[9px] text-[#D4AF37] font-bold uppercase pb-1 border-b border-white/10">
                    <span>FMT</span>
                    <span className="text-right">MAT</span>
                    <span className="text-right">RUNS</span>
                    <span className="text-right">WKTS</span>
                  </div>
                  <div className="divide-y divide-white/5 text-[10px] font-mono-num">
                    <div className="grid grid-cols-4 py-1">
                      <span className="text-[#A5A5B5] font-sans">TEST</span>
                      <span className="text-right">{fmtStat(stats?.testMatches)}</span>
                      <span className="text-right">{fmtStat(stats?.testRuns)}</span>
                      <span className="text-right">{fmtStat(stats?.testWickets)}</span>
                    </div>
                    <div className="grid grid-cols-4 py-1">
                      <span className="text-[#A5A5B5] font-sans">ODI</span>
                      <span className="text-right">{fmtStat(stats?.odiMatches)}</span>
                      <span className="text-right">{fmtStat(stats?.odiRuns)}</span>
                      <span className="text-right">{fmtStat(stats?.odiWickets)}</span>
                    </div>
                    <div className="grid grid-cols-4 py-1">
                      <span className="text-[#A5A5B5] font-sans">T20I</span>
                      <span className="text-right">{fmtStat(stats?.t20iMatches)}</span>
                      <span className="text-right">{fmtStat(stats?.t20iRuns)}</span>
                      <span className="text-right">{fmtStat(stats?.t20iWickets)}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="text-center">
                <div className="text-[8px] text-[#A5A5B5]/70 truncate mb-1">
                  {player.image?.imageAttribution || 'Verified Player Record'}
                </div>
                <div className="text-[9px] text-[#F5D77A] tracking-widest uppercase">
                  Click Card to Flip Back ↻
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

