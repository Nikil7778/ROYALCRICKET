import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Crown, Lock, Sparkles } from 'lucide-react';
import { DraftCategory, DraftStackCard } from '../types';
import { CATEGORY_THEMES, CricketCard } from './CricketCard';

const SHIELD_CLIP_PATH =
  'polygon(10% 0%, 90% 0%, 100% 6%, 100% 24%, 97% 28%, 97% 72%, 100% 76%, 100% 85%, 50% 100%, 0% 85%, 0% 76%, 3% 72%, 3% 28%, 0% 24%, 0% 6%)';

const GOLD_PARTICLES = [
  { left: '16%', top: '18%', size: 4, delay: 0 },
  { left: '82%', top: '22%', size: 3, delay: 0.4 },
  { left: '24%', top: '76%', size: 3, delay: 0.8 },
  { left: '76%', top: '72%', size: 4, delay: 1.2 },
  { left: '50%', top: '12%', size: 3, delay: 0.6 },
  { left: '14%', top: '50%', size: 3, delay: 1.0 },
  { left: '86%', top: '52%', size: 3, delay: 1.4 },
  { left: '50%', top: '88%', size: 4, delay: 0.2 },
];

interface MysteryCardProps {
  category: DraftCategory;
  revealedCard: DraftStackCard | null;
  isMyTurn: boolean;
  amReady: boolean;
  busy: boolean;
  emptyPool: boolean;
  isOpponentRevealing: boolean;
  activeTurnName?: string;
  onReveal: () => void;
}

export function MysteryCard({
  category,
  revealedCard,
  isMyTurn,
  amReady,
  busy,
  emptyPool,
  isOpponentRevealing,
  activeTurnName,
  onReveal,
}: MysteryCardProps) {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const theme = CATEGORY_THEMES[category] || CATEGORY_THEMES.BATTER;
  const isRevealed = Boolean(revealedCard);
  const canClickReveal = isMyTurn && !amReady && !busy && !isRevealed && !emptyPool;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -py * 10, y: px * 10 });
  };

  return (
    <div
      className="relative flex items-center justify-center select-none"
      style={{ perspective: '1400px' }}
    >
      {/* Dramatic Ambient Aura Behind Card */}
      <motion.div
        animate={{
          opacity: isRevealed ? 0.85 : canClickReveal ? [0.45, 0.78, 0.45] : 0.28,
          scale: isRevealed ? 1.06 : [0.98, 1.04, 0.98],
        }}
        transition={{
          duration: isRevealed ? 0.45 : 3.2,
          repeat: isRevealed ? 0 : Infinity,
          ease: 'easeInOut',
        }}
        className="pointer-events-none absolute -inset-6 rounded-full blur-3xl"
        style={{
          background: isRevealed
            ? `radial-gradient(circle, ${theme.glow} 0%, rgba(212,175,55,0.22) 50%, transparent 72%)`
            : 'radial-gradient(circle, rgba(212,175,55,0.34) 0%, rgba(17,21,34,0.4) 55%, transparent 75%)',
        }}
      />

      {/* 3D Tilt + Flip Container */}
      <motion.div
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setTilt({ x: 0, y: 0 })}
        animate={{
          rotateX: tilt.x,
          rotateY: (isRevealed ? 180 : 0) + tilt.y,
          y: canClickReveal ? -4 : 0,
        }}
        whileHover={canClickReveal ? { scale: 1.025 } : undefined}
        transition={{
          rotateY: { type: 'spring', stiffness: 150, damping: 18 },
          rotateX: { type: 'spring', stiffness: 240, damping: 22 },
          y: { duration: 0.25 },
        }}
        style={{ transformStyle: 'preserve-3d' }}
        className="relative w-[258px] h-[410px]"
      >
        {/* CARD BACK: FACE-DOWN MYSTERY SHIELD */}
        <div
          role={canClickReveal ? 'button' : undefined}
          tabIndex={canClickReveal ? 0 : undefined}
          onClick={() => canClickReveal && onReveal()}
          onKeyDown={(e) => {
            if (canClickReveal && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              onReveal();
            }
          }}
          aria-label={canClickReveal ? 'Click to reveal mystery cricket card' : 'Mystery cricket card'}
          className={`absolute inset-0 ${canClickReveal ? 'cursor-pointer' : 'cursor-default'}`}
          style={{
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
          }}
        >
          {/* Outer Metallic Gold Shield Border */}
          <div
            className={`relative w-full h-full p-[3px] transition-all duration-300 ${
              canClickReveal
                ? 'shadow-[0_0_38px_rgba(245,215,122,0.45)]'
                : 'shadow-[0_14px_34px_rgba(0,0,0,0.75)]'
            }`}
            style={{
              clipPath: SHIELD_CLIP_PATH,
              background: canClickReveal
                ? 'linear-gradient(145deg, #FFF3B0 0%, #D4AF37 45%, #8F6B14 75%, #F5D77A 100%)'
                : 'linear-gradient(145deg, #D4AF37 0%, #6D5517 50%, #D4AF37 100%)',
            }}
          >
            {/* Side Decorative Wings */}
            <div
              className="pointer-events-none absolute -left-0.5 top-[28%] bottom-[28%] w-1.5"
              style={{ background: '#F5D77A', opacity: canClickReveal ? 0.95 : 0.45 }}
            />
            <div
              className="pointer-events-none absolute -right-0.5 top-[28%] bottom-[28%] w-1.5"
              style={{ background: '#F5D77A', opacity: canClickReveal ? 0.95 : 0.45 }}
            />

            {/* Inner Black & Midnight Navy Surface */}
            <div
              className="relative w-full h-full flex flex-col items-center justify-between px-5 py-7 overflow-hidden bg-gradient-to-b from-[#080A12] via-[#111522] to-[#080A12]"
              style={{ clipPath: SHIELD_CLIP_PATH }}
            >
              {/* Subtle Royal Grid Overlay */}
              <div
                className="pointer-events-none absolute inset-0 opacity-15"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 50% 42%, rgba(212,175,55,0.28) 0%, transparent 58%), repeating-linear-gradient(45deg, rgba(212,175,55,0.12) 0px, rgba(212,175,55,0.12) 1px, transparent 1px, transparent 14px)',
                }}
              />

              {/* Animated Gold Particles */}
              {GOLD_PARTICLES.map((p, idx) => (
                <motion.span
                  key={idx}
                  animate={{ opacity: [0.2, 0.9, 0.2], y: [-3, 3, -3] }}
                  transition={{ duration: 2.6, repeat: Infinity, delay: p.delay, ease: 'easeInOut' }}
                  className="pointer-events-none absolute rounded-full bg-[#F5D77A]"
                  style={{
                    left: p.left,
                    top: p.top,
                    width: p.size,
                    height: p.size,
                    boxShadow: '0 0 10px rgba(245,215,122,0.8)',
                  }}
                />
              ))}

              {/* Top Category Seal */}
              <div className="relative z-10 flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#080A12]/80 border border-[#D4AF37]/45">
                {theme.icon}
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#F5D77A]">
                  {theme.label} Mystery
                </span>
              </div>

              {/* Center Royal Cricket Draft Arena Emblem */}
              <div className="relative z-10 flex flex-col items-center justify-center my-auto">
                <div className="relative w-28 h-28 flex items-center justify-center">
                  <motion.div
                    animate={canClickReveal ? { rotate: 360 } : undefined}
                    transition={{ duration: 18, repeat: Infinity, ease: 'linear' }}
                    className="absolute inset-0 rounded-full border border-dashed border-[#D4AF37]/50"
                  />
                  <div className="w-22 h-22 rounded-full bg-gradient-to-br from-[#191E32] to-[#080A12] border-2 border-[#D4AF37]/80 flex items-center justify-center shadow-[0_0_25px_rgba(212,175,55,0.35)]">
                    <Crown className="w-10 h-10 text-[#F5D77A] drop-shadow-[0_0_12px_rgba(245,215,122,0.6)]" />
                  </div>
                </div>

                <div className="mt-4 text-center">
                  <div className="font-display text-[11px] font-bold tracking-[0.28em] uppercase text-[#D4AF37]">
                    Royal Cricket
                  </div>
                  <div className="font-display text-sm font-extrabold tracking-[0.22em] uppercase gold-gradient-text">
                    Draft Arena
                  </div>
                </div>
              </div>

              {/* Bottom Prompt CTA */}
              <div className="relative z-10 w-full text-center space-y-1.5">
                {emptyPool ? (
                  <div className="mx-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-200 text-[10px] font-bold uppercase tracking-widest">
                    <Lock className="w-3.5 h-3.5" /> Vault Empty
                  </div>
                ) : amReady ? (
                  <div className="mx-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/45 text-emerald-300 text-[10px] font-bold uppercase tracking-widest">
                    <Lock className="w-3.5 h-3.5" /> Category Locked
                  </div>
                ) : isMyTurn ? (
                  <motion.div
                    animate={{ scale: [1, 1.04, 1] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                    className="mx-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] via-[#F5D77A] to-[#D4AF37] text-[#080A12] text-[11px] font-display font-extrabold uppercase tracking-[0.2em] shadow-[0_0_22px_rgba(245,215,122,0.55)]"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {busy ? 'Revealing...' : 'Click to Reveal'}
                  </motion.div>
                ) : (
                  <div className="space-y-1">
                    <div className="mx-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-white/15 text-[#A5A5B5] text-[10px] font-bold uppercase tracking-widest">
                      <Lock className="w-3 h-3 text-[#D4AF37]" />
                      {isOpponentRevealing ? 'Decision In Progress' : 'Awaiting Turn'}
                    </div>
                    <div className="text-[10px] text-[#A5A5B5] truncate px-2">
                      {activeTurnName ? `${activeTurnName} is drafting` : 'Sealed Vault'}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* CARD FRONT: REVEALED PLAYER CARD */}
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{
            transform: 'rotateY(180deg)',
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
          }}
        >
          {revealedCard && (
            <motion.div
              key={revealedCard.id}
              initial={{ opacity: 0.25, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 200, damping: 20 }}
            >
              <CricketCard
                player={revealedCard.player}
                size="lg"
                selected
              />
            </motion.div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
