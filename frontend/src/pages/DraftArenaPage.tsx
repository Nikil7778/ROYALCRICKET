import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Ban,
  CheckCircle2,
  Clock,
  Crown,
  Layers,
  Lock,
  Shield,
  SkipForward,
  Sparkles,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useSession } from '../context/SessionContext';
import { DRAFT_CATEGORIES, DraftCategory, DraftStackCard, RoomState } from '../types';
import { CATEGORY_THEMES, CricketCard } from '../components/CricketCard';
import { MysteryCard } from '../components/MysteryCard';
import { soundEngine } from '../lib/sound';

const STAGE_LABELS: Record<DraftCategory, string> = {
  BATTER: 'Stage 1: Batters',
  ALL_ROUNDER: 'Stage 2: All-Rounders',
  BOWLER: 'Stage 3: Bowlers',
  WICKETKEEPER: 'Stage 4: Wicketkeepers',
};

export function DraftArenaPage() {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const { user, socket } = useSession();

  const [state, setState] = useState<RoomState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [confirmNextSetOpen, setConfirmNextSetOpen] = useState(false);
  const [showMyCollection, setShowMyCollection] = useState(false);
  const [showAllVaultCategories, setShowAllVaultCategories] = useState(false);
  const [pickedOverlayCard, setPickedOverlayCard] = useState<DraftStackCard | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const handleStateSync = (nextState: RoomState, eventMeta?: any) => {
    setState(nextState);
    if (eventMeta?.type === 'CATEGORY_UNLOCKED') {
      soundEngine.playCategoryTransition();
      showToast(`Unlocked ${STAGE_LABELS[eventMeta.unlockedCategory as DraftCategory] || 'Next Category'}!`);
    } else if (eventMeta?.type === 'DRAFT_COMPLETED') {
      soundEngine.playCategoryTransition();
      navigate(`/room/${nextState.room.code}/squad`, { replace: true });
      return;
    }

    if (nextState.room.status === 'LOBBY') {
      navigate(`/room/${nextState.room.code}`, { replace: true });
    } else if (nextState.room.status === 'SQUAD_BUILDER') {
      navigate(`/room/${nextState.room.code}/squad`, { replace: true });
    } else if (nextState.room.status === 'COMPLETED') {
      navigate(`/room/${nextState.room.code}/gallery`, { replace: true });
    }
  };

  useEffect(() => {
    if (!code) return;
    apiFetch<{ state: RoomState }>(`/api/rooms/${code}`)
      .then((res) => handleStateSync(res.state))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [code]);

  useEffect(() => {
    if (!socket || !code) return;
    socket.emit('room:subscribe', { code }, (resp: any) => {
      if (resp?.state) handleStateSync(resp.state);
    });

    const onRoomState = ({ state: nextState, eventMeta }: { state: RoomState; eventMeta?: any }) => {
      handleStateSync(nextState, eventMeta);
    };
    socket.on('room:state', onRoomState);
    return () => {
      socket.off('room:state', onRoomState);
    };
  }, [socket, code]);

  // Turn timer countdown ticker
  useEffect(() => {
    if (!state?.settings?.draftTimerSeconds || !state.room.turnStartedAt || state.room.status !== 'DRAFTING') {
      setSecondsLeft(null);
      return;
    }
    const timerSec = state.settings.draftTimerSeconds;
    const updateTimer = () => {
      const elapsed = Math.floor((Date.now() - new Date(state.room.turnStartedAt!).getTime()) / 1000);
      setSecondsLeft(Math.max(0, timerSec - elapsed));
    };
    updateTimer();
    const id = setInterval(updateTimer, 500);
    return () => clearInterval(id);
  }, [state?.room.turnStartedAt, state?.settings?.draftTimerSeconds, state?.room.status]);

  const currentCat = (state?.room.currentCategory || 'BATTER') as DraftCategory;
  const theme = CATEGORY_THEMES[currentCat] || CATEGORY_THEMES.BATTER;

  const isMyTurn = Boolean(state && user && state.activeTurnUserId === user.id);
  const isAdmin = Boolean(state && user && state.room.adminUserId === user.id);
  const amReady = Boolean(state?.me?.isNextSetReady);
  const passesRemaining = state?.me?.passesRemaining ?? 0;
  const revealedCard = state?.currentRevealedCard ?? null;
  const isOpponentRevealing = Boolean(state?.isCardRevealed && !revealedCard && !isMyTurn);

  const handleRevealCard = async () => {
    if (!state || !isMyTurn || amReady || revealedCard || busy || state.emptyPool) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiFetch<{
        state: RoomState;
        revealedCard: DraftStackCard | null;
        emptyPool: boolean;
      }>(`/api/rooms/${state.room.code}/reveal`, {
        method: 'POST',
      });
      soundEngine.playCardFlip();
      handleStateSync(res.state);
      if (res.emptyPool) {
        showToast('No remaining players left in this category vault.');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePickCard = async () => {
    if (!state || !revealedCard || !isMyTurn || amReady || busy) return;
    setBusy(true);
    setError('');
    try {
      const pickedSnapshot = revealedCard;
      const res = await apiFetch<{ state: RoomState }>(`/api/rooms/${state.room.code}/pick`, {
        method: 'POST',
        body: JSON.stringify({ cardId: revealedCard.id }),
      });
      soundEngine.playCardPick();
      setPickedOverlayCard(pickedSnapshot);
      setTimeout(() => setPickedOverlayCard(null), 1500);
      handleStateSync(res.state);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePass = async () => {
    if (!state || !isMyTurn || amReady || !revealedCard || passesRemaining <= 0 || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiFetch<{
        state: RoomState;
        nextRevealedCard: DraftStackCard | null;
        emptyPool: boolean;
      }>(`/api/rooms/${state.room.code}/pass`, {
        method: 'POST',
      });
      soundEngine.playPass();
      setTimeout(() => soundEngine.playCardFlip(), 180);
      handleStateSync(res.state);
      if (res.emptyPool) {
        showToast('Pass recorded, and the remaining pool in this category is now empty.');
      } else {
        showToast('Card passed! A fresh mystery player has been revealed.');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmNextSet = async () => {
    if (!state || amReady || busy) return;
    setBusy(true);
    setError('');
    setConfirmNextSetOpen(false);
    try {
      const res = await apiFetch<{ state: RoomState; result: any }>(`/api/rooms/${state.room.code}/next-set`, {
        method: 'POST',
      });
      soundEngine.playCategoryTransition();
      handleStateSync(res.state);
      if (!res.result?.unlockedCategory && !res.result?.completedDraft) {
        showToast('Category locked! Waiting for other participants to confirm Next Set.');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading || !state) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16 text-center text-[#A5A5B5]">
        Entering Mystery Draft Arena...
      </div>
    );
  }

  const activeTurnPlayer = state.participants.find((p) => p.id === state.activeTurnParticipantId);
  const displayedDraftedCards = showAllVaultCategories
    ? state.myDraftedCards
    : state.myDraftedCards.filter((c) => c.category === currentCat);

  return (
    <div className="relative min-h-[calc(100vh-4rem)] pb-28 overflow-hidden bg-[#080A12]">
      {/* Category Ambient Glow Backdrop */}
      <div
        className="pointer-events-none fixed inset-0 opacity-25 transition-colors duration-700"
        style={{
          background: `radial-gradient(circle at 50% 24%, ${theme.glow}, transparent 62%)`,
        }}
      />

      {/* TOP SECTION: Navigation, Category Stepper & Live Draft Telemetry */}
      <div className="relative z-10 border-b border-[#D4AF37]/20 bg-[#0D101B]/90 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-[#A5A5B5]">
                {state.room.name} • <span className="font-mono-num text-[#F5D77A]">{state.room.code}</span>
              </div>
              <h1 className="font-display text-lg sm:text-xl font-bold text-white flex items-center gap-2">
                {STAGE_LABELS[currentCat]}
              </h1>
            </div>
          </div>

          {/* 4-Stage Stepper */}
          <div className="hidden lg:flex items-center gap-2">
            {DRAFT_CATEGORIES.map((cat, idx) => {
              const catState = state.categoryStates.find((cs) => cs.category === cat);
              const isActive = cat === currentCat;
              const isDone = catState?.status === 'COMPLETED';
              return (
                <div
                  key={cat}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 border ${
                    isActive
                      ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F5D77A]'
                      : isDone
                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                        : 'bg-[#080A12] border-white/10 text-[#A5A5B5]'
                  }`}
                >
                  {isDone ? <CheckCircle2 className="w-3.5 h-3.5" /> : !isActive && <Lock className="w-3 h-3" />}
                  <span>
                    {idx + 1}. {cat.replace('_', ' ')}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5">
            {secondsLeft !== null && (
              <div
                className={`px-3 py-1.5 rounded-lg border font-mono-num text-xs font-bold flex items-center gap-1.5 ${
                  secondsLeft <= 8
                    ? 'bg-red-500/20 border-red-400 text-red-200 animate-pulse'
                    : 'bg-[#080A12] border-[#D4AF37]/35 text-[#F5D77A]'
                }`}
              >
                <Clock className="w-3.5 h-3.5" /> {secondsLeft}s
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowMyCollection(true)}
              className="px-3.5 py-2 rounded-xl bg-[#111522] border border-[#D4AF37]/40 hover:bg-[#D4AF37]/15 text-xs font-bold text-[#F5D77A] flex items-center gap-1.5 cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" /> My Squad ({state.myDraftedCards.length})
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 pt-5 space-y-6">
        {/* TOP TELEMETRY BAR: Active Participant, Turn Indicator, Remaining Count, Passes Left */}
        <div className="royal-glass rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center font-display font-bold text-base border shrink-0 ${
                isMyTurn && !amReady
                  ? 'bg-gradient-to-br from-[#F5D77A] to-[#D4AF37] text-[#080A12] border-[#FFF3B0] shadow-[0_0_22px_rgba(245,215,122,0.5)]'
                  : 'bg-[#111522] text-[#F5D77A] border-[#D4AF37]/35'
              }`}
            >
              {(activeTurnPlayer?.displayName?.[0] || 'R').toUpperCase()}
            </div>
            <div>
              {amReady ? (
                <>
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Next Set Confirmed — Category Locked
                  </div>
                  <div className="text-xs text-[#A5A5B5]">
                    Waiting for {state.participants.length - state.approvalCount} more strategist(s) (
                    {state.approvalCount}/{state.participants.length} ready)
                  </div>
                </>
              ) : isMyTurn ? (
                <>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#F5D77A] flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5" /> Your Turn — Mystery Card Arena
                  </div>
                  <div className="text-xs text-[#A5A5B5]">
                    {revealedCard
                      ? 'Inspect the revealed cricketer, then choose PICK THIS PLAYER or PASS THIS PLAYER.'
                      : 'Click the golden Mystery Card below to reveal a random cricketer from this pool.'}
                  </div>
                </>
              ) : (
                <>
                  <div className="text-xs font-bold uppercase tracking-wider text-white">
                    Active Turn:{' '}
                    <span className="text-[#F5D77A]">{activeTurnPlayer?.displayName || '—'}</span>
                  </div>
                  <div className="text-xs text-[#A5A5B5]">
                    {isOpponentRevealing
                      ? `${activeTurnPlayer?.displayName} is deciding whether to Pick or Pass their revealed player.`
                      : 'Remaining players stay sealed in the vault until each reveal.'}
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="px-3.5 py-2 rounded-xl bg-[#080A12] border border-white/10 text-xs flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span className="text-[#A5A5B5]">Remaining in Pool:</span>
              <strong className="font-mono-num text-[#F5D77A]">{state.totalRemainingInCategory}</strong>
            </div>

            <div
              className={`px-3.5 py-2 rounded-xl border text-xs flex items-center gap-2 ${
                passesRemaining <= 0
                  ? 'bg-red-500/10 border-red-500/40 text-red-200'
                  : 'bg-[#080A12] border-[#D4AF37]/30 text-white'
              }`}
            >
              <SkipForward className={`w-3.5 h-3.5 ${passesRemaining <= 0 ? 'text-red-300' : 'text-[#D4AF37]'}`} />
              <span className="text-[#A5A5B5]">Your Passes:</span>
              <strong className="font-mono-num">
                {passesRemaining <= 0 ? '0 (NO PASSES LEFT)' : passesRemaining}
              </strong>
            </div>
          </div>
        </div>

        {error && (
          <div className="px-4 py-2.5 rounded-xl bg-red-500/15 border border-red-500/40 text-red-200 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" /> {error}
          </div>
        )}

        {toast && (
          <div className="px-4 py-2.5 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/50 text-[#F5D77A] text-xs font-semibold flex items-center gap-2">
            <Sparkles className="w-4 h-4 shrink-0" /> {toast}
          </div>
        )}

        {state.emptyPool && (
          <div className="px-4 py-3 rounded-xl bg-amber-500/15 border border-amber-400/45 text-amber-100 text-xs flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <strong className="uppercase tracking-wider text-amber-300 block mb-0.5">
                Category Vault Depleted
              </strong>
              <span>
                {isAdmin
                  ? 'Admin Notice: All eligible players in this category stack have been picked or passed. Instruct strategists to click Next Set to move to the next category safely.'
                  : 'All available players in this category have been drawn or passed. Click Next Set when ready to unlock the next category.'}
              </span>
            </div>
          </div>
        )}

        {/* CENTER SECTION: Single Mystery / Revealed Player Card & Pick/Pass Decision */}
        <section className="royal-panel rounded-3xl px-4 sm:px-8 py-8 sm:py-10 relative overflow-hidden flex flex-col items-center justify-center min-h-[540px]">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-44 opacity-30"
            style={{
              background: `radial-gradient(ellipse at top, ${theme.glow}, transparent 72%)`,
            }}
          />

          <div className="relative z-10 text-center mb-6 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-[0.26em] text-[#D4AF37]">
              {revealedCard ? 'Mystery Player Revealed' : 'Royal Mystery Vault'}
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              {revealedCard
                ? `${revealedCard.player.countryFlag} ${revealedCard.player.fullName}`
                : amReady
                  ? 'Your Category Draft Is Complete'
                  : isMyTurn
                    ? 'Reveal Your Next Contender'
                    : `Sealed For ${activeTurnPlayer?.displayName || 'Active Turn'}`}
            </h2>
            {revealedCard && (
              <p className="text-xs text-[#A5A5B5]">
                Tap the card to flip and inspect career statistics before deciding.
              </p>
            )}
          </div>

          <div className="relative z-10">
            <MysteryCard
              category={currentCat}
              revealedCard={revealedCard}
              isMyTurn={isMyTurn}
              amReady={amReady}
              busy={busy}
              emptyPool={state.emptyPool}
              isOpponentRevealing={isOpponentRevealing}
              activeTurnName={activeTurnPlayer?.displayName}
              onReveal={handleRevealCard}
            />
          </div>

          {/* Primary Decision Actions Below Card */}
          <div className="relative z-10 mt-8 w-full max-w-md flex flex-col items-center gap-3">
            {isMyTurn && !amReady && !revealedCard && !state.emptyPool && (
              <button
                type="button"
                disabled={busy}
                onClick={handleRevealCard}
                className="w-full sm:w-auto min-w-[260px] px-7 py-3.5 rounded-xl font-display font-extrabold text-sm uppercase tracking-[0.16em] gold-btn flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                {busy ? 'Revealing Player...' : 'Click to Reveal'}
              </button>
            )}

            {isMyTurn && !amReady && revealedCard && (
              <>
                <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handlePickCard}
                    className="px-5 py-3.5 rounded-xl font-display font-extrabold text-xs uppercase tracking-[0.14em] gold-btn flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {busy ? 'Picking...' : 'Pick This Player'}
                  </button>

                  {passesRemaining > 0 ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handlePass}
                      className="px-5 py-3.5 rounded-xl bg-[#111522] border border-[#D4AF37]/45 hover:border-[#F5D77A] hover:bg-[#192036] text-xs font-display font-bold uppercase tracking-[0.14em] text-white disabled:opacity-45 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <SkipForward className="w-4 h-4 text-[#D4AF37]" />
                      Pass This Player ({passesRemaining})
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="px-5 py-3.5 rounded-xl bg-red-500/10 border border-red-500/35 text-xs font-display font-bold uppercase tracking-[0.14em] text-red-300 opacity-85 cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      <Ban className="w-4 h-4" />
                      NO PASSES LEFT
                    </button>
                  )}
                </div>

                {passesRemaining <= 0 && (
                  <p className="text-[11px] text-amber-200/90 text-center">
                    You have used all passes for this category. Click <strong>PICK THIS PLAYER</strong> to claim this player.
                  </p>
                )}
              </>
            )}
          </div>
        </section>

        {/* BOTTOM SECTION: Your Drafted Players + Other Participants' Progress */}
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Current Participant's Drafted Collection */}
          <section className="lg:col-span-8 royal-panel rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D4AF37]/20 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#D4AF37]" /> Your Drafted Players ({displayedDraftedCards.length})
                </h3>
                <p className="text-[11px] text-[#A5A5B5]">
                  Your selections remain private until Squad Builder unlocks.
                </p>
              </div>
              <div className="flex items-center gap-1.5 bg-[#080A12] p-1 rounded-lg border border-white/10">
                <button
                  type="button"
                  onClick={() => setShowAllVaultCategories(false)}
                  className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider cursor-pointer ${
                    !showAllVaultCategories ? 'bg-[#D4AF37] text-[#080A12]' : 'text-[#A5A5B5] hover:text-white'
                  }`}
                >
                  {currentCat.replace('_', ' ')} ({state.myDraftedCards.filter((c) => c.category === currentCat).length})
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllVaultCategories(true)}
                  className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider cursor-pointer ${
                    showAllVaultCategories ? 'bg-[#D4AF37] text-[#080A12]' : 'text-[#A5A5B5] hover:text-white'
                  }`}
                >
                  All ({state.myDraftedCards.length})
                </button>
              </div>
            </div>

            {displayedDraftedCards.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#A5A5B5]/75">
                No {showAllVaultCategories ? '' : currentCat.toLowerCase().replace('_', ' ') + ' '}cards drafted yet. Reveal a mystery card to start your collection.
              </div>
            ) : (
              <div className="flex gap-4 overflow-x-auto pb-3 pt-1 snap-x snap-mandatory">
                {displayedDraftedCards.map((item) => (
                  <div key={item.ownershipId} className="snap-start shrink-0">
                    <CricketCard player={item.player} size="sm" />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Other Participants' Draft Progress & Readiness */}
          <aside className="lg:col-span-4 royal-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-3">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#D4AF37]" /> Draft Progress
              </h3>
              <span className="text-[11px] font-mono-num text-[#F5D77A]">
                Ready {state.approvalCount}/{state.participants.length}
              </span>
            </div>

            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {state.participants.map((p) => {
                const isTurn = p.id === state.activeTurnParticipantId;
                const isMe = p.userId === user?.id;
                return (
                  <div
                    key={p.id}
                    className={`p-3 rounded-xl border transition-all ${
                      isTurn
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37] shadow-[0_0_16px_rgba(212,175,55,0.2)]'
                        : 'bg-[#080A12] border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-white truncate">{p.displayName}</span>
                          {isMe && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-white/10 text-[#F5D77A]">
                              YOU
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[#A5A5B5] mt-0.5 font-mono-num">
                          Picked: <strong className="text-white">{p.pickedCount}</strong> • Passes:{' '}
                          <strong className="text-[#F5D77A]">{p.passesRemaining}</strong>
                        </div>
                      </div>

                      <span
                        className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider shrink-0 ${
                          p.isNextSetReady
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : isTurn
                              ? 'bg-[#D4AF37] text-[#080A12]'
                              : 'bg-white/5 text-[#A5A5B5]'
                        }`}
                      >
                        {p.isNextSetReady ? 'READY' : isTurn ? 'TURN' : 'PICKING'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>
        </div>
      </div>

      {/* Fixed Bottom Action Bar (Guarded Next Set + Status) */}
      <div className="fixed bottom-0 inset-x-0 z-40 border-t border-[#D4AF37]/30 bg-[#080A12]/95 backdrop-blur-xl">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs">
            <div>
              <span className="text-[#A5A5B5]">Vault Left: </span>
              <strong className="font-mono-num text-[#F5D77A]">{state.totalRemainingInCategory}</strong>
            </div>
            <span className="text-white/20">|</span>
            <div>
              <span className="text-[#A5A5B5]">Passes: </span>
              <strong className={`font-mono-num ${passesRemaining <= 0 ? 'text-red-300' : 'text-white'}`}>
                {passesRemaining <= 0 ? 'NO PASSES LEFT' : passesRemaining}
              </strong>
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              type="button"
              disabled={amReady || busy}
              onClick={() => setConfirmNextSetOpen(true)}
              className={`px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors ${
                amReady
                  ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
                  : 'bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/60 text-emerald-200'
              }`}
            >
              {amReady ? '✓ Ready for Next Set' : 'Next Set'}
              {!amReady && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Guarded Next Set Confirmation Modal */}
      {confirmNextSetOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="royal-glass rounded-2xl p-6 max-w-md w-full space-y-4">
            <h3 className="font-display text-xl font-bold gold-gradient-text">
              Lock {currentCat.replace('_', ' ')} Category?
            </h3>
            <p className="text-sm text-[#A5A5B5] leading-relaxed">
              Once you confirm <strong className="text-white">Next Set</strong>, you will be marked{' '}
              <strong className="text-emerald-300">READY</strong> and cannot reveal or draft additional{' '}
              {currentCat.toLowerCase().replace('_', ' ')}s. The next stage unlocks automatically once all{' '}
              {state.participants.length} participants confirm.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmNextSetOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#A5A5B5] hover:text-white cursor-pointer"
              >
                Keep Drafting
              </button>
              <button
                type="button"
                onClick={handleConfirmNextSet}
                className="px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-emerald-500 hover:bg-emerald-400 text-[#080A12] cursor-pointer"
              >
                Confirm Next Set
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pick Confirmed Animation Overlay */}
      <AnimatePresence>
        {pickedOverlayCard && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex flex-col items-center justify-center p-4 pointer-events-none"
          >
            <motion.div
              initial={{ scale: 0.72, y: 20 }}
              animate={{ scale: 1.03, y: 0 }}
              exit={{ scale: 0.85, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 220, damping: 18 }}
              className="flex flex-col items-center"
            >
              <div className="mb-4 px-4 py-1.5 rounded-full bg-[#D4AF37] text-[#080A12] font-display font-extrabold text-xs tracking-[0.25em] uppercase shadow-[0_0_25px_rgba(245,215,122,0.8)]">
                Drafted To Your Squad
              </div>
              <CricketCard player={pickedOverlayCard.player} selected size="lg" disableFlip />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* My Drafted Collection Drawer */}
      {showMyCollection && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex justify-end">
          <div className="w-full max-w-2xl bg-[#0B0E18] border-l border-[#D4AF37]/30 h-full overflow-y-auto p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <h3 className="font-display text-xl font-bold gold-gradient-text">
                  Your Drafted Vault ({state.myDraftedCards.length})
                </h3>
                <p className="text-xs text-[#A5A5B5]">
                  Private until Squad Builder unlocks after Wicketkeepers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMyCollection(false)}
                className="px-3.5 py-1.5 rounded-lg bg-[#111522] text-xs font-semibold text-white border border-white/10 cursor-pointer"
              >
                Close
              </button>
            </div>

            {DRAFT_CATEGORIES.map((cat) => {
              const items = state.myDraftedCards.filter((c) => c.category === cat);
              return (
                <div key={cat} className="space-y-3">
                  <div className="text-xs font-bold uppercase tracking-widest text-[#D4AF37]">
                    {cat.replace('_', ' ')} ({items.length})
                  </div>
                  {items.length === 0 ? (
                    <div className="text-xs text-[#A5A5B5]/60 italic">No players drafted in this category yet.</div>
                  ) : (
                    <div className="flex flex-wrap gap-4">
                      {items.map((item) => (
                        <CricketCard key={item.ownershipId} player={item.player} size="sm" />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
