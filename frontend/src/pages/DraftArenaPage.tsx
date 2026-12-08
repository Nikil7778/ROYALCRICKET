import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Crown,
  Layers,
  Lock,
  Search,
  Shield,
  SkipForward,
  Sparkles,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useSession } from '../context/SessionContext';
import { DRAFT_CATEGORIES, DraftCategory, DraftStackCard, RoomState } from '../types';
import { CATEGORY_THEMES, CricketCard } from '../components/CricketCard';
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
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [cardSearch, setCardSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [confirmNextSetOpen, setConfirmNextSetOpen] = useState(false);
  const [showMyCollection, setShowMyCollection] = useState(false);
  const [revealCard, setRevealCard] = useState<DraftStackCard | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const handleStateSync = (nextState: RoomState, eventMeta?: any) => {
    setState(nextState);
    if (eventMeta?.type === 'CATEGORY_UNLOCKED') {
      soundEngine.playCategoryTransition();
      setSelectedCardId(null);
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
  const amReady = Boolean(state?.me?.isNextSetReady);
  const passesRemaining = state?.me?.passesRemaining ?? 0;

  const filteredCards = useMemo(() => {
    if (!state) return [];
    const q = cardSearch.trim().toLowerCase();
    if (!q) return state.availableCards;
    return state.availableCards.filter(
      (c) =>
        c.player.fullName.toLowerCase().includes(q) ||
        c.player.country.toLowerCase().includes(q)
    );
  }, [state, cardSearch]);

  const selectedCard = useMemo(
    () => state?.availableCards.find((c) => c.id === selectedCardId) || null,
    [state, selectedCardId]
  );

  const handlePickCard = async () => {
    if (!state || !selectedCard || !isMyTurn || amReady) return;
    setBusy(true);
    setError('');
    try {
      const pickedSnapshot = selectedCard;
      const res = await apiFetch<{ state: RoomState }>(`/api/rooms/${state.room.code}/pick`, {
        method: 'POST',
        body: JSON.stringify({ cardId: selectedCard.id }),
      });
      soundEngine.playCardPick();
      setRevealCard(pickedSnapshot);
      setTimeout(() => setRevealCard(null), 1600);
      setSelectedCardId(null);
      handleStateSync(res.state);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePass = async () => {
    if (!state || !isMyTurn || amReady || passesRemaining <= 0) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiFetch<{ state: RoomState }>(`/api/rooms/${state.room.code}/pass`, {
        method: 'POST',
      });
      soundEngine.playPass();
      setSelectedCardId(null);
      handleStateSync(res.state);
      showToast('Turn passed. Remaining passes updated.');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmNextSet = async () => {
    if (!state || amReady) return;
    setBusy(true);
    setError('');
    setConfirmNextSetOpen(false);
    try {
      const res = await apiFetch<{ state: RoomState; result: any }>(`/api/rooms/${state.room.code}/next-set`, {
        method: 'POST',
      });
      soundEngine.playCategoryTransition();
      setSelectedCardId(null);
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
        Entering Draft Arena...
      </div>
    );
  }

  const activeTurnPlayer = state.participants.find((p) => p.id === state.activeTurnParticipantId);

  return (
    <div className="relative min-h-[calc(100vh-4rem)] pb-28 overflow-hidden bg-[#080A12]">
      {/* Category Ambient Glow Backdrop */}
      <div
        className="pointer-events-none fixed inset-0 opacity-20 transition-colors duration-700"
        style={{
          background: `radial-gradient(circle at 50% 18%, ${theme.glow}, transparent 60%)`,
        }}
      />

      {/* Top Navigation / Stage Progress Bar */}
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
            {(['BATTER', 'ALL_ROUNDER', 'BOWLER', 'WICKETKEEPER'] as DraftCategory[]).map((cat, idx) => {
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
                  <span>{idx + 1}. {cat.replace('_', ' ')}</span>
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

      {/* Main Workspace */}
      <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 pt-5 grid lg:grid-cols-12 gap-6">
        {/* Main Central Stack Area */}
        <div className="lg:col-span-9 space-y-4">
          {/* Turn Banner + Search */}
          <div className="royal-glass rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                  isMyTurn && !amReady
                    ? 'bg-[#D4AF37] text-[#080A12] border-[#FFF3B0] shadow-[0_0_20px_rgba(245,215,122,0.5)]'
                    : 'bg-[#111522] text-[#F5D77A] border-[#D4AF37]/30'
                }`}
              >
                <Crown className="w-5 h-5" />
              </div>
              <div>
                {amReady ? (
                  <>
                    <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                      Next Set Confirmed — Category Locked
                    </div>
                    <div className="text-xs text-[#A5A5B5]">
                      Waiting for {state.participants.length - state.approvalCount} more participant(s) ({state.approvalCount}/{state.participants.length} ready)
                    </div>
                  </>
                ) : isMyTurn ? (
                  <>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#F5D77A]">
                      Your Turn to Draft!
                    </div>
                    <div className="text-xs text-[#A5A5B5]">
                      Select a card below and click <strong className="text-white">PICK CARD</strong>, use a Pass, or lock <strong className="text-white">NEXT SET</strong>.
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-xs font-bold uppercase tracking-wider text-white">
                      Active Turn: <span className="text-[#F5D77A]">{activeTurnPlayer?.displayName || '—'}</span>
                    </div>
                    <div className="text-xs text-[#A5A5B5]">
                      You can browse & flip cards while awaiting your turn.
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="px-3 py-1.5 rounded-lg bg-[#080A12] border border-white/10 text-xs font-mono-num">
                <span className="text-[#A5A5B5]">Remaining: </span>
                <strong className="text-[#F5D77A]">{state.totalRemainingInCategory}</strong>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#A5A5B5] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={cardSearch}
                  onChange={(e) => setCardSearch(e.target.value)}
                  placeholder="Filter stack..."
                  className="pl-8 pr-3 py-1.5 rounded-lg bg-[#080A12] border border-white/10 text-xs text-white focus:border-[#D4AF37] focus:outline-none w-36 sm:w-44"
                />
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

          {/* Card Stack Area: Horizontal scroll on mobile, responsive grid on desktop */}
          {filteredCards.length === 0 ? (
            <div className="royal-panel rounded-2xl p-12 text-center space-y-3">
              <Layers className="w-10 h-10 text-[#D4AF37] mx-auto" />
              <h3 className="font-display text-xl text-white">
                {state.totalRemainingInCategory === 0
                  ? 'All Cards in This Category Have Been Drafted'
                  : 'No Cards Match Your Filter'}
              </h3>
              <p className="text-xs text-[#A5A5B5]">
                {state.totalRemainingInCategory === 0
                  ? 'Confirm NEXT SET below once you are ready to unlock the next category.'
                  : 'Clear the search filter to view available cards.'}
              </p>
            </div>
          ) : (
            <div className="flex md:grid md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6 overflow-x-auto md:overflow-visible pb-6 pt-2 px-2 snap-x snap-mandatory justify-items-center">
              {filteredCards.map((card) => {
                const isSel = selectedCardId === card.id;
                return (
                  <div key={card.id} className="snap-center shrink-0">
                    <CricketCard
                      player={card.player}
                      selected={isSel}
                      onSelect={() => {
                        if (amReady) return;
                        setSelectedCardId((prev) => (prev === card.id ? null : card.id));
                      }}
                      size="md"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Side Panel: Participants Status */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="royal-panel rounded-2xl p-4 space-y-3 sticky top-20">
            <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-3">
              <h2 className="font-display text-sm font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#D4AF37]" /> Strategists
              </h2>
              <span className="text-[11px] font-mono-num text-[#F5D77A]">
                Ready {state.approvalCount}/{state.participants.length}
              </span>
            </div>

            <div className="space-y-2 max-h-[58vh] overflow-y-auto pr-1">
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
                          <span className="text-xs font-bold text-white truncate">
                            {p.displayName}
                          </span>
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
          </div>
        </aside>
      </div>

      {/* Fixed Bottom Action Bar */}
      <div className="fixed bottom-0 inset-x-0 z-40 border-t border-[#D4AF37]/30 bg-[#080A12]/95 backdrop-blur-xl">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="hidden sm:flex items-center gap-3 text-xs">
            <div>
              <span className="text-[#A5A5B5]">Selected: </span>
              <strong className="text-[#F5D77A]">
                {selectedCard ? selectedCard.player.fullName : 'Tap a card above'}
              </strong>
            </div>
            <span className="text-white/20">|</span>
            <div>
              <span className="text-[#A5A5B5]">Passes Left: </span>
              <strong className="font-mono-num text-white">{passesRemaining}</strong>
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              type="button"
              disabled={!isMyTurn || !selectedCard || amReady || busy}
              onClick={handlePickCard}
              className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl font-display font-bold text-xs uppercase tracking-wider gold-btn disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              Pick Card
            </button>

            <button
              type="button"
              disabled={!isMyTurn || amReady || passesRemaining <= 0 || busy}
              onClick={handlePass}
              className="px-4 py-2.5 rounded-xl bg-[#111522] border border-white/15 hover:border-[#D4AF37]/50 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-35 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5 text-[#D4AF37]" />
              Pass ({passesRemaining})
            </button>

            <button
              type="button"
              disabled={amReady || busy}
              onClick={() => setConfirmNextSetOpen(true)}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors ${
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
              <strong className="text-emerald-300">READY</strong> and cannot draft additional{' '}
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

      {/* Pick Reveal Animation Overlay */}
      <AnimatePresence>
        {revealCard && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex flex-col items-center justify-center p-4 pointer-events-none"
          >
            <motion.div
              initial={{ scale: 0.65, rotateY: 90 }}
              animate={{ scale: 1.05, rotateY: 0 }}
              exit={{ scale: 0.85, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 220, damping: 18 }}
              className="flex flex-col items-center"
            >
              <div className="mb-4 px-4 py-1.5 rounded-full bg-[#D4AF37] text-[#080A12] font-display font-extrabold text-xs tracking-[0.25em] uppercase shadow-[0_0_25px_rgba(245,215,122,0.8)]">
                Drafted To Your Squad
              </div>
              <CricketCard player={revealCard.player} selected size="lg" disableFlip />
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

