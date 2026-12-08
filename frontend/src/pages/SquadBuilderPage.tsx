import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Crown,
  Shield,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useSession } from '../context/SessionContext';
import { DRAFT_CATEGORIES, DraftCategory, OwnedCard, RoomState } from '../types';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { soundEngine } from '../lib/sound';

function computeDefaultFieldPosition(idx: number, category: DraftCategory, isWk: boolean): { zone: string; x: number; y: number } {
  if (isWk) return { zone: 'WICKETKEEPER', x: 50, y: 84 };
  if (idx <= 1) {
    return { zone: 'OPENER', x: idx === 0 ? 34 : 66, y: 66 };
  }
  if (category === 'BOWLER') {
    const bowlerCoords = [
      { x: 24, y: 18 },
      { x: 50, y: 14 },
      { x: 76, y: 18 },
      { x: 16, y: 36 },
      { x: 84, y: 36 },
    ];
    const c = bowlerCoords[idx % bowlerCoords.length];
    return { zone: 'BOWLER', x: c.x, y: c.y };
  }
  if (category === 'ALL_ROUNDER') {
    const arCoords = [
      { x: 28, y: 40 },
      { x: 72, y: 40 },
      { x: 50, y: 32 },
    ];
    const c = arCoords[idx % arCoords.length];
    return { zone: 'ALL_ROUNDER', x: c.x, y: c.y };
  }
  const midCoords = [
    { x: 50, y: 54 },
    { x: 26, y: 56 },
    { x: 74, y: 56 },
  ];
  const c = midCoords[idx % midCoords.length];
  return { zone: 'MIDDLE_ORDER', x: c.x, y: c.y };
}

export function SquadBuilderPage() {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const { user, socket } = useSession();

  const [state, setState] = useState<RoomState | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [teamName, setTeamName] = useState('');
  const [captainId, setCaptainId] = useState('');
  const [viceCaptainId, setViceCaptainId] = useState('');
  const [wicketkeeperId, setWicketkeeperId] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!code) return;
    apiFetch<{ state: RoomState }>(`/api/rooms/${code}`)
      .then((res) => {
        setState(res.state);
        if (user && !teamName) {
          setTeamName(`${user.displayName}'s Royal XI`);
        }
        // Pre-populate if user already submitted once
        const myExisting = res.state.galleryTeams.find((t) => t.participantId === res.state.me?.id);
        if (myExisting) {
          setTeamName(myExisting.teamName);
          setSelectedIds(myExisting.slots.map((s) => s.playerId));
          setCaptainId(myExisting.captainPlayerId);
          setViceCaptainId(myExisting.viceCaptainPlayerId);
          setWicketkeeperId(myExisting.wicketkeeperPlayerId);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [code, user]);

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

  const ownedByPlayerId = useMemo(() => {
    const map = new Map<string, OwnedCard>();
    state?.myDraftedCards.forEach((c) => map.set(c.player.id, c));
    return map;
  }, [state]);

  const selectedCards = useMemo(
    () => selectedIds.map((pid) => ownedByPlayerId.get(pid)).filter(Boolean) as OwnedCard[],
    [selectedIds, ownedByPlayerId]
  );

  const toggleSelectPlayer = (playerId: string) => {
    setError('');
    if (selectedIds.includes(playerId)) {
      setSelectedIds((prev) => prev.filter((id) => id !== playerId));
      if (captainId === playerId) setCaptainId('');
      if (viceCaptainId === playerId) setViceCaptainId('');
      if (wicketkeeperId === playerId) setWicketkeeperId('');
    } else {
      if (selectedIds.length >= 11) {
        setError('Maximum 11 players allowed in your Playing XI. Remove a player first.');
        return;
      }
      const next = [...selectedIds, playerId];
      setSelectedIds(next);
      const card = ownedByPlayerId.get(playerId);
      if (card?.category === 'WICKETKEEPER' && !wicketkeeperId) {
        setWicketkeeperId(playerId);
      }
    }
  };

  const moveOrder = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= selectedIds.length) return;
    const copy = [...selectedIds];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setSelectedIds(copy);
  };

  // Diagnostics & validation
  const rules = state?.settings?.compositionRules || {
    minBatters: 3,
    minAllRounders: 1,
    minBowlers: 3,
    minWicketkeepers: 1,
  };

  const ownedCounts = useMemo(() => {
    const counts = { BATTER: 0, ALL_ROUNDER: 0, BOWLER: 0, WICKETKEEPER: 0 };
    state?.myDraftedCards.forEach((c) => counts[c.category]++);
    return counts;
  }, [state]);

  const selectedCounts = useMemo(() => {
    const counts = { BATTER: 0, ALL_ROUNDER: 0, BOWLER: 0, WICKETKEEPER: 0 };
    selectedCards.forEach((c) => counts[c.category]++);
    return counts;
  }, [selectedCards]);

  const poolDeficits: string[] = [];
  if (ownedCounts.BATTER < rules.minBatters) poolDeficits.push(`Need ${rules.minBatters} Batters (drafted ${ownedCounts.BATTER})`);
  if (ownedCounts.ALL_ROUNDER < rules.minAllRounders) poolDeficits.push(`Need ${rules.minAllRounders} All-Rounders (drafted ${ownedCounts.ALL_ROUNDER})`);
  if (ownedCounts.BOWLER < rules.minBowlers) poolDeficits.push(`Need ${rules.minBowlers} Bowlers (drafted ${ownedCounts.BOWLER})`);
  if (ownedCounts.WICKETKEEPER < rules.minWicketkeepers) poolDeficits.push(`Need ${rules.minWicketkeepers} Wicketkeepers (drafted ${ownedCounts.WICKETKEEPER})`);

  const validationIssues: string[] = [];
  if (selectedIds.length !== 11) validationIssues.push(`Select exactly 11 players (${selectedIds.length}/11).`);
  if (!captainId || !selectedIds.includes(captainId)) validationIssues.push('Designate a Captain (C).');
  if (!viceCaptainId || !selectedIds.includes(viceCaptainId) || viceCaptainId === captainId)
    validationIssues.push('Designate a Vice-Captain (VC) different from Captain.');
  if (!wicketkeeperId || !selectedIds.includes(wicketkeeperId))
    validationIssues.push('Designate a Wicketkeeper (WK).');
  if (selectedCounts.BATTER < rules.minBatters) validationIssues.push(`Min ${rules.minBatters} Batters required.`);
  if (selectedCounts.ALL_ROUNDER < rules.minAllRounders) validationIssues.push(`Min ${rules.minAllRounders} All-Rounders required.`);
  if (selectedCounts.BOWLER < rules.minBowlers) validationIssues.push(`Min ${rules.minBowlers} Bowlers required.`);
  if (selectedCounts.WICKETKEEPER < rules.minWicketkeepers) validationIssues.push(`Min ${rules.minWicketkeepers} Wicketkeepers required.`);

  const handleAutoFillBestXI = () => {
    if (!state) return;
    const sorted = [...state.myDraftedCards].sort(
      (a, b) => (b.player.stats?.overallRating ?? 75) - (a.player.stats?.overallRating ?? 75)
    );
    const picked: OwnedCard[] = [];
    const pickCategory = (cat: DraftCategory, minCount: number) => {
      for (const c of sorted) {
        if (c.category === cat && !picked.includes(c) && picked.filter((x) => x.category === cat).length < minCount) {
          picked.push(c);
        }
      }
    };
    pickCategory('WICKETKEEPER', Math.max(1, rules.minWicketkeepers));
    pickCategory('BATTER', Math.max(3, rules.minBatters));
    pickCategory('ALL_ROUNDER', Math.max(1, rules.minAllRounders));
    pickCategory('BOWLER', Math.max(3, rules.minBowlers));
    for (const c of sorted) {
      if (picked.length >= 11) break;
      if (!picked.includes(c)) picked.push(c);
    }

    // Order realistically: Batters/WK first, All-rounders, Bowlers
    const orderWeight: Record<DraftCategory, number> = {
      BATTER: 1,
      WICKETKEEPER: 2,
      ALL_ROUNDER: 3,
      BOWLER: 4,
    };
    picked.sort((a, b) => orderWeight[a.category] - orderWeight[b.category]);
    const ids = picked.map((p) => p.player.id);
    setSelectedIds(ids);
    if (ids[0]) setCaptainId(ids[0]);
    if (ids[1]) setViceCaptainId(ids[1]);
    const wk = picked.find((p) => p.category === 'WICKETKEEPER') || picked[0];
    if (wk) setWicketkeeperId(wk.player.id);
  };

  const handleSubmitXI = async () => {
    if (!state || validationIssues.length > 0) return;
    setSubmitting(true);
    setError('');
    try {
      const slots = selectedCards.map((card, idx) => {
        const pos = computeDefaultFieldPosition(idx, card.category, card.player.id === wicketkeeperId);
        return {
          playerId: card.player.id,
          battingOrder: idx + 1,
          fieldZone: pos.zone,
          posX: pos.x,
          posY: pos.y,
        };
      });

      await apiFetch(`/api/rooms/${state.room.code}/playing-xi`, {
        method: 'POST',
        body: JSON.stringify({
          teamName: teamName.trim() || `${user?.displayName}'s Royal XI`,
          captainPlayerId: captainId,
          viceCaptainPlayerId: viceCaptainId,
          wicketkeeperPlayerId: wicketkeeperId,
          slots,
        }),
      });
      soundEngine.playTeamSubmit();
      navigate(`/room/${state.room.code}/presentation/${state.me?.id}?reveal=1`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !state) {
    return <div className="max-w-7xl mx-auto px-4 py-16 text-center text-[#A5A5B5]">Loading Squad Builder...</div>;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="royal-glass rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.22em] text-[#D4AF37] flex items-center gap-1.5">
            <Shield className="w-4 h-4" /> Squad Builder
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
            Forge Your Playing XI
          </h1>
          <p className="text-xs text-[#A5A5B5] mt-1">
            Select 11 drafted players, arrange batting order 1–11, and assign Captain, Vice-Captain, and Wicketkeeper.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleAutoFillBestXI}
            className="px-4 py-2.5 rounded-xl bg-[#111522] border border-[#D4AF37]/40 hover:bg-[#D4AF37]/15 text-xs font-bold text-[#F5D77A] flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> Auto-Select Best XI
          </button>
          <button
            type="button"
            onClick={() => navigate(`/room/${state.room.code}/gallery`)}
            className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold text-white hover:border-[#D4AF37]/40 cursor-pointer"
          >
            Team Gallery
          </button>
        </div>
      </div>

      {poolDeficits.length > 0 && (
        <div className="p-4 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-200 text-xs flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong>Drafted Pool Shortage:</strong> {poolDeficits.join(' • ')}. Your drafted collection does not meet all room composition minimums.
          </div>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/40 text-red-200 text-xs">
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Drafted Collection by Category */}
        <div className="lg:col-span-7 space-y-5">
          {DRAFT_CATEGORIES.map((cat) => {
            const list = state.myDraftedCards.filter((c) => c.category === cat);
            return (
              <div key={cat} className="royal-panel rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="font-display text-sm font-bold uppercase tracking-wider text-[#F5D77A]">
                    {cat.replace('_', ' ')}S ({list.length})
                  </span>
                  <span className="text-[11px] font-mono-num text-[#A5A5B5]">
                    Selected: {selectedCounts[cat]}
                  </span>
                </div>

                {list.length === 0 ? (
                  <p className="text-xs text-[#A5A5B5]/60 italic">None drafted in this category.</p>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {list.map((item) => {
                      const isSel = selectedIds.includes(item.player.id);
                      return (
                        <button
                          key={item.ownershipId}
                          type="button"
                          onClick={() => toggleSelectPlayer(item.player.id)}
                          className={`flex items-center gap-3 p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                            isSel
                              ? 'bg-[#D4AF37]/15 border-[#D4AF37] shadow-[0_0_16px_rgba(212,175,55,0.2)]'
                              : 'bg-[#080A12] border-white/10 hover:border-white/25'
                          }`}
                        >
                          <PlayerAvatar
                            player={item.player}
                            compact
                            className="w-12 h-14 rounded-lg shrink-0 border border-white/10"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-white truncate">
                              {item.player.fullName}
                            </div>
                            <div className="text-[10px] text-[#A5A5B5]">
                              {item.player.countryFlag} {item.player.countryCode} • OVR{' '}
                              <strong className="text-[#F5D77A] font-mono-num">
                                {item.player.stats?.overallRating}
                              </strong>
                            </div>
                          </div>
                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                              isSel ? 'bg-[#D4AF37] text-[#080A12]' : 'bg-white/5 text-[#A5A5B5]'
                            }`}
                          >
                            {isSel ? '✓' : '+'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Right: Playing XI Batting Order & Leadership */}
        <div className="lg:col-span-5">
          <div className="royal-glass rounded-2xl p-5 space-y-4 sticky top-20">
            <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-3">
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#D4AF37]" /> Playing XI Lineup ({selectedIds.length}/11)
              </h2>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-widest text-[#A5A5B5] mb-1">
                Team Name
              </label>
              <input
                type="text"
                value={teamName}
                maxLength={40}
                onChange={(e) => setTeamName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[#080A12] border border-white/10 focus:border-[#D4AF37] text-sm text-white focus:outline-none"
              />
            </div>

            {/* Selected 11 Batting Order List */}
            <div className="space-y-1.5 max-h-[380px] overflow-y-auto pr-1">
              {selectedCards.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#A5A5B5]">
                  Select 11 players from your drafted vault on the left.
                </div>
              ) : (
                selectedCards.map((c, idx) => {
                  const pid = c.player.id;
                  const isC = captainId === pid;
                  const isVC = viceCaptainId === pid;
                  const isWK = wicketkeeperId === pid;
                  return (
                    <div
                      key={pid}
                      className="flex items-center gap-2 p-2 rounded-xl bg-[#080A12] border border-white/10"
                    >
                      <span className="w-5 text-center font-mono-num text-xs font-bold text-[#F5D77A]">
                        {idx + 1}
                      </span>
                      <PlayerAvatar player={c.player} compact className="w-8 h-9 rounded shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-white truncate">{c.player.fullName}</div>
                        <div className="text-[9px] text-[#A5A5B5]">{c.category.replace('_', ' ')}</div>
                      </div>

                      {/* C / VC / WK Toggle Pills */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setCaptainId(pid);
                            if (viceCaptainId === pid) setViceCaptainId('');
                          }}
                          title="Assign Captain"
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold cursor-pointer ${
                            isC ? 'bg-[#D4AF37] text-[#080A12]' : 'bg-white/5 text-[#A5A5B5] hover:text-white'
                          }`}
                        >
                          C
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setViceCaptainId(pid);
                            if (captainId === pid) setCaptainId('');
                          }}
                          title="Assign Vice-Captain"
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold cursor-pointer ${
                            isVC ? 'bg-purple-500 text-white' : 'bg-white/5 text-[#A5A5B5] hover:text-white'
                          }`}
                        >
                          VC
                        </button>
                        <button
                          type="button"
                          onClick={() => setWicketkeeperId(pid)}
                          title="Assign Wicketkeeper"
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold cursor-pointer ${
                            isWK ? 'bg-emerald-500 text-[#080A12]' : 'bg-white/5 text-[#A5A5B5] hover:text-white'
                          }`}
                        >
                          WK
                        </button>
                      </div>

                      <div className="flex flex-col">
                        <button
                          type="button"
                          onClick={() => moveOrder(idx, -1)}
                          disabled={idx === 0}
                          className="text-[#A5A5B5] hover:text-white disabled:opacity-20 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveOrder(idx, 1)}
                          disabled={idx === selectedCards.length - 1}
                          className="text-[#A5A5B5] hover:text-white disabled:opacity-20 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleSelectPlayer(pid)}
                        className="text-red-400/70 hover:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {/* Validation Checklist */}
            <div className="rounded-xl bg-[#080A12] border border-white/10 p-3 space-y-1 text-[11px]">
              {validationIssues.length === 0 ? (
                <div className="text-emerald-300 flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="w-4 h-4" /> Playing XI Validated & Ready for Stadium Presentation!
                </div>
              ) : (
                validationIssues.map((msg) => (
                  <div key={msg} className="text-amber-300 flex items-center gap-1.5">
                    <span>•</span> {msg}
                  </div>
                ))
              )}
            </div>

            <button
              type="button"
              disabled={validationIssues.length > 0 || submitting}
              onClick={handleSubmitXI}
              className="w-full py-3.5 rounded-xl font-display font-bold text-sm uppercase tracking-wider gold-btn flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Crown className="w-4 h-4" />
              {submitting ? 'Submitting Playing XI...' : 'Unveil Final Playing XI'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

