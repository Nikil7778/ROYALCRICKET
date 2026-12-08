import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Lock,
  LogOut,
  Play,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useSession } from '../context/SessionContext';
import { PoolDiagnostics, RoomState } from '../types';
import { soundEngine } from '../lib/sound';

const ALL_COUNTRIES = [
  'India',
  'Australia',
  'England',
  'South Africa',
  'New Zealand',
  'Pakistan',
  'Afghanistan',
  'Sri Lanka',
  'West Indies',
  'Bangladesh',
];

export function RoomLobbyPage() {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const { user, socket } = useSession();

  const [state, setState] = useState<RoomState | null>(null);
  const [poolDiag, setPoolDiag] = useState<PoolDiagnostics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [starting, setStarting] = useState(false);

  // Admin settings draft state
  const [roomName, setRoomName] = useState('');
  const [maxUsers, setMaxUsers] = useState(4);
  const [passLimit, setPassLimit] = useState(3);
  const [draftTimerSeconds, setDraftTimerSeconds] = useState(30);
  const [timerTimeoutPolicy, setTimerTimeoutPolicy] = useState<'AUTO_PASS' | 'AUTO_PICK'>('AUTO_PASS');
  const [selectedCountries, setSelectedCountries] = useState<string[] | 'ALL'>('ALL');
  const [activePoolStatus, setActivePoolStatus] = useState<'ALL' | 'ACTIVE' | 'RETIRED'>('ALL');
  const [minBatters, setMinBatters] = useState(3);
  const [minAllRounders, setMinAllRounders] = useState(1);
  const [minBowlers, setMinBowlers] = useState(3);
  const [minWicketkeepers, setMinWicketkeepers] = useState(1);

  const syncFormFromState = (s: RoomState) => {
    setRoomName(s.room.name);
    if (s.settings) {
      setMaxUsers(s.settings.maxUsers);
      setPassLimit(s.settings.passLimit);
      setDraftTimerSeconds(s.settings.draftTimerSeconds);
      setTimerTimeoutPolicy(s.settings.timerTimeoutPolicy);
      setSelectedCountries(s.settings.playerPoolCountries);
      setActivePoolStatus(s.settings.playerPoolActiveStatus);
      setMinBatters(s.settings.compositionRules.minBatters);
      setMinAllRounders(s.settings.compositionRules.minAllRounders);
      setMinBowlers(s.settings.compositionRules.minBowlers);
      setMinWicketkeepers(s.settings.compositionRules.minWicketkeepers);
    }
  };

  const redirectByStatus = (s: RoomState) => {
    if (s.room.status === 'DRAFTING') {
      navigate(`/room/${s.room.code}/draft`, { replace: true });
    } else if (s.room.status === 'SQUAD_BUILDER') {
      navigate(`/room/${s.room.code}/squad`, { replace: true });
    } else if (s.room.status === 'COMPLETED') {
      navigate(`/room/${s.room.code}/gallery`, { replace: true });
    }
  };

  const loadRoom = async () => {
    if (!code) return;
    try {
      const res = await apiFetch<{ state: RoomState; poolDiagnostics: PoolDiagnostics | null }>(`/api/rooms/${code}`);
      setState(res.state);
      setPoolDiag(res.poolDiagnostics);
      syncFormFromState(res.state);
      redirectByStatus(res.state);
    } catch (err: any) {
      setError(err.message || 'Unable to load room.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRoom();
  }, [code]);

  useEffect(() => {
    if (!socket || !code) return;
    socket.emit('room:subscribe', { code }, (resp: any) => {
      if (resp?.state) {
        setState(resp.state);
        syncFormFromState(resp.state);
        redirectByStatus(resp.state);
      }
    });

    const onRoomState = ({ state: nextState, eventMeta }: { state: RoomState; eventMeta?: any }) => {
      setState(nextState);
      syncFormFromState(nextState);
      if (eventMeta?.type === 'DRAFT_STARTED') {
        soundEngine.playCategoryTransition();
      }
      redirectByStatus(nextState);
    };

    socket.on('room:state', onRoomState);
    return () => {
      socket.off('room:state', onRoomState);
    };
  }, [socket, code]);

  const isAdmin = Boolean(state && user && state.room.adminUserId === user.id);

  const handleCopyCode = () => {
    if (!state) return;
    navigator.clipboard.writeText(state.room.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyInvite = () => {
    if (!state) return;
    const url = `${window.location.origin}/room-hub?join=${state.room.code}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleToggleReady = async () => {
    if (!state) return;
    try {
      const res = await apiFetch<{ state: RoomState }>(`/api/rooms/${state.room.code}/ready`, {
        method: 'POST',
        body: JSON.stringify({ isReady: !state.me?.isReady }),
      });
      setState(res.state);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!state) return;
    setSavingSettings(true);
    setError('');
    try {
      const res = await apiFetch<{ state: RoomState; poolDiagnostics: PoolDiagnostics }>(
        `/api/rooms/${state.room.code}/settings`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: roomName,
            maxUsers,
            passLimit,
            draftTimerSeconds,
            timerTimeoutPolicy,
            playerPoolCountries: selectedCountries,
            playerPoolActiveStatus: activePoolStatus,
            compositionRules: {
              minBatters,
              minAllRounders,
              minBowlers,
              minWicketkeepers,
            },
          }),
        }
      );
      setState(res.state);
      setPoolDiag(res.poolDiagnostics);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleStartDraft = async () => {
    if (!state) return;
    setStarting(true);
    setError('');
    try {
      const res = await apiFetch<{ state: RoomState }>(`/api/rooms/${state.room.code}/start`, {
        method: 'POST',
      });
      soundEngine.playCategoryTransition();
      setState(res.state);
      redirectByStatus(res.state);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setStarting(false);
    }
  };

  const handleLeave = async () => {
    if (!state) return;
    await apiFetch(`/api/rooms/${state.room.code}/leave`, { method: 'POST' });
    navigate('/room-hub');
  };

  const toggleCountryPool = (cName: string) => {
    if (selectedCountries === 'ALL') {
      setSelectedCountries([cName]);
      return;
    }
    if (selectedCountries.includes(cName)) {
      const next = selectedCountries.filter((x) => x !== cName);
      setSelectedCountries(next.length === 0 ? 'ALL' : next);
    } else {
      const next = [...selectedCountries, cName];
      setSelectedCountries(next.length === ALL_COUNTRIES.length ? 'ALL' : next);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16 text-center text-[#A5A5B5]">
        Entering Royal Lobby...
      </div>
    );
  }

  if (!state) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-red-300">{error || 'Room unavailable.'}</p>
        <button
          type="button"
          onClick={() => navigate('/room-hub')}
          className="px-6 py-2.5 rounded-xl gold-btn text-xs font-bold uppercase"
        >
          Back to Room Hub
        </button>
      </div>
    );
  }

  const joinedCount = state.participants.length;
  const effectiveUsers = Math.max(2, joinedCount);
  const liveCalc = {
    batters: effectiveUsers * 12,
    allRounders: effectiveUsers * 12,
    bowlers: effectiveUsers * 12,
    wicketkeepers: effectiveUsers * 5,
    total: effectiveUsers * 41,
  };
  const maxCalc = {
    batters: maxUsers * 12,
    allRounders: maxUsers * 12,
    bowlers: maxUsers * 12,
    wicketkeepers: maxUsers * 5,
    total: maxUsers * 41,
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Top Room Banner */}
      <div className="royal-glass rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[10px] font-bold uppercase tracking-widest text-[#F5D77A]">
              Room Lobby
            </span>
            {state.room.configLocked && (
              <span className="px-2.5 py-0.5 rounded bg-red-500/20 border border-red-500/40 text-[10px] font-bold uppercase tracking-widest text-red-200 flex items-center gap-1">
                <Lock className="w-3 h-3" /> Config Locked
              </span>
            )}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">{state.room.name}</h1>
          <p className="text-xs text-[#A5A5B5]">
            Hosted by{' '}
            <span className="text-[#F5D77A] font-semibold">
              {state.participants.find((p) => p.isAdmin)?.displayName}
            </span>{' '}
            • Capacity {joinedCount} / {state.settings?.maxUsers} Players
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Room Code Pill */}
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#080A12] border border-[#D4AF37]/40">
            <div>
              <div className="text-[9px] uppercase tracking-[0.2em] text-[#A5A5B5]">Room Code</div>
              <div className="font-mono-num text-lg font-bold tracking-[0.22em] text-[#F5D77A]">
                {state.room.code}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              title="Copy Room Code"
              className="p-2 rounded-lg bg-[#111522] hover:bg-[#D4AF37]/20 text-[#F5D77A] cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopyInvite}
            className="px-4 py-3 rounded-xl bg-[#111522] border border-white/10 hover:border-[#D4AF37]/40 text-xs font-semibold text-white cursor-pointer"
          >
            Copy Invite Link
          </button>

          <button
            type="button"
            onClick={handleLeave}
            className="px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 text-xs font-semibold text-red-200 flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Leave
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-200 text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {poolDiag && !poolDiag.sufficient && (
        <div className="px-4 py-3.5 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-200 text-sm flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold">Insufficient Unique Players in Selected Pool</div>
            <p className="text-xs mt-0.5 text-amber-100/80">
              {poolDiag.deficits.map((d) => `${d.category}: need ${d.required}, available ${d.available}`).join(' • ')}.
              Expand your country/era pool filters below or add players in the Admin Console.
            </p>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Participants Roster + Ready + Start */}
        <div className="lg:col-span-5 space-y-5">
          <div className="royal-panel rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-[#D4AF37]" /> Joined Strategists ({joinedCount}/{state.settings?.maxUsers})
              </h2>
              <button
                type="button"
                onClick={handleToggleReady}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                  state.me?.isReady
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-[#D4AF37]/20 text-[#F5D77A] border border-[#D4AF37]/40'
                }`}
              >
                {state.me?.isReady ? '✓ Ready' : 'Mark Ready'}
              </button>
            </div>

            <div className="space-y-2.5">
              {state.participants.map((p, idx) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-[#080A12] border border-white/10"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#D4AF37]/30 to-[#111522] border border-[#D4AF37]/40 flex items-center justify-center font-display font-bold text-sm text-[#F5D77A] shrink-0">
                      {p.displayName.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-white truncate">{p.displayName}</span>
                        {p.isAdmin && (
                          <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/20 text-[#F5D77A] text-[9px] font-bold uppercase flex items-center gap-0.5">
                            <Crown className="w-2.5 h-2.5" /> Admin
                          </span>
                        )}
                        {p.userId === user?.id && (
                          <span className="text-[10px] text-[#A5A5B5]">(You)</span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#A5A5B5] flex items-center gap-2">
                        <span>Pick Order #{idx + 1}</span>
                        {p.isConnected ? (
                          <span className="text-emerald-400 flex items-center gap-0.5">
                            <Wifi className="w-3 h-3" /> Live
                          </span>
                        ) : (
                          <span className="text-amber-400 flex items-center gap-0.5">
                            <WifiOff className="w-3 h-3" /> Reconnecting
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${
                      p.isReady
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-white/5 text-[#A5A5B5]'
                    }`}
                  >
                    {p.isReady ? 'Ready' : 'Waiting'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Configuration Summary & Start Button */}
          <div className="royal-glass rounded-2xl p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-[#F5D77A] flex items-center gap-2">
              <Sparkles className="w-4 h-4" /> Active Match Rules Summary
            </h3>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-2.5 rounded-lg bg-[#080A12] border border-white/5">
                <div className="text-[#A5A5B5]">Pass Limit / Stage</div>
                <div className="font-mono-num font-bold text-white text-sm">{state.settings?.passLimit} Passes</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#080A12] border border-white/5">
                <div className="text-[#A5A5B5]">Turn Timer</div>
                <div className="font-mono-num font-bold text-white text-sm">
                  {state.settings?.draftTimerSeconds ? `${state.settings.draftTimerSeconds}s (${state.settings.timerTimeoutPolicy})` : 'Untimed'}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#080A12] border border-white/5">
                <div className="text-[#A5A5B5]">Current Stack ({effectiveUsers} Users)</div>
                <div className="font-mono-num font-bold text-[#F5D77A] text-sm">{liveCalc.total} Unique Cards</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#080A12] border border-white/5">
                <div className="text-[#A5A5B5]">Final XI Rules</div>
                <div className="font-mono-num font-bold text-white text-sm">
                  ≥{state.settings?.compositionRules.minBatters}B / {state.settings?.compositionRules.minAllRounders}AR / {state.settings?.compositionRules.minBowlers}BW / {state.settings?.compositionRules.minWicketkeepers}WK
                </div>
              </div>
            </div>

            {isAdmin ? (
              <button
                type="button"
                disabled={starting || joinedCount < 2 || Boolean(poolDiag && !poolDiag.sufficient)}
                onClick={handleStartDraft}
                className="w-full py-3.5 rounded-xl font-display font-bold text-sm uppercase tracking-wider gold-btn flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Play className="w-4 h-4" />
                {starting
                  ? 'Shuffling Stacks & Launching...'
                  : joinedCount < 2
                    ? 'Need At Least 2 Players to Start'
                    : 'Start Royal Draft'}
              </button>
            ) : (
              <div className="p-3 rounded-xl bg-[#080A12] border border-[#D4AF37]/20 text-center text-xs text-[#A5A5B5]">
                Only the room administrator can start the draft once all participants are ready.
              </div>
            )}
          </div>
        </div>

        {/* Right: Room Admin Settings (Page 4) */}
        <div className="lg:col-span-7">
          <form onSubmit={handleSaveSettings} className="royal-panel rounded-2xl p-5 sm:p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-4">
              <div>
                <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
                  <Settings className="w-5 h-5 text-[#D4AF37]" /> Room Admin Settings
                </h2>
                <p className="text-xs text-[#A5A5B5] mt-0.5">
                  {isAdmin
                    ? 'Configure room capacity, dynamic stack formulas, pass limits, and squad rules before starting.'
                    : 'Viewing administrator configuration (read-only for participants).'}
                </p>
              </div>
              {!isAdmin && <Lock className="w-4 h-4 text-[#A5A5B5]" />}
            </div>

            {/* A. Room Settings */}
            <div className="space-y-3">
              <div className="text-xs font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
                A. Room Settings
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#A5A5B5] mb-1">Room Name</label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A12] border border-white/10 text-sm text-white disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A5A5B5] mb-1">Maximum Users (2–10)</label>
                  <input
                    type="range"
                    min={2}
                    max={10}
                    disabled={!isAdmin}
                    value={maxUsers}
                    onChange={(e) => setMaxUsers(Number(e.target.value))}
                    className="w-full accent-[#D4AF37]"
                  />
                  <div className="flex justify-between text-xs font-mono-num text-[#F5D77A]">
                    <span>2</span>
                    <span>Selected Max: {maxUsers} Users</span>
                    <span>10</span>
                  </div>
                </div>
              </div>
            </div>

            {/* B. Fixed Card Generation Formulas */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
                  B. Card Stack Quantities (At Max {maxUsers} Users)
                </span>
                <span className="font-mono-num text-xs font-bold text-[#F5D77A]">
                  Total: {maxCalc.total} Cards
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="p-3 rounded-xl bg-[#080A12] border border-red-500/30">
                  <div className="text-[10px] text-red-300 uppercase">Batters (U × 12)</div>
                  <div className="font-mono-num text-xl font-bold text-white mt-0.5">{maxCalc.batters}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#080A12] border border-purple-500/30">
                  <div className="text-[10px] text-purple-300 uppercase">All-Rounders (U × 12)</div>
                  <div className="font-mono-num text-xl font-bold text-white mt-0.5">{maxCalc.allRounders}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#080A12] border border-blue-500/30">
                  <div className="text-[10px] text-blue-300 uppercase">Bowlers (U × 12)</div>
                  <div className="font-mono-num text-xl font-bold text-white mt-0.5">{maxCalc.bowlers}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#080A12] border border-emerald-500/30">
                  <div className="text-[10px] text-emerald-300 uppercase">Keepers (U × 5)</div>
                  <div className="font-mono-num text-xl font-bold text-white mt-0.5">{maxCalc.wicketkeepers}</div>
                </div>
              </div>
            </div>

            {/* C. Pass Settings & Timer */}
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#D4AF37] mb-1">
                  C. Pass Limit (0–50)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  disabled={!isAdmin}
                  value={passLimit}
                  onChange={(e) => setPassLimit(Math.min(50, Math.max(0, Number(e.target.value))))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A12] border border-white/10 text-sm text-white font-mono-num disabled:opacity-60"
                />
                <span className="text-[10px] text-[#A5A5B5]">Resets every category</span>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#D4AF37] mb-1">
                  Draft Timer (Sec)
                </label>
                <input
                  type="number"
                  min={0}
                  max={180}
                  disabled={!isAdmin}
                  value={draftTimerSeconds}
                  onChange={(e) => setDraftTimerSeconds(Math.min(180, Math.max(0, Number(e.target.value))))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A12] border border-white/10 text-sm text-white font-mono-num disabled:opacity-60"
                />
                <span className="text-[10px] text-[#A5A5B5]">0 = No timeout</span>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#D4AF37] mb-1">
                  Timeout Policy
                </label>
                <select
                  disabled={!isAdmin}
                  value={timerTimeoutPolicy}
                  onChange={(e) => setTimerTimeoutPolicy(e.target.value as any)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#080A12] border border-white/10 text-sm text-white disabled:opacity-60"
                >
                  <option value="AUTO_PASS">Auto Pass</option>
                  <option value="AUTO_PICK">Auto Pick Top Card</option>
                </select>
              </div>
            </div>

            {/* D. Player Pool & Composition Rules */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#D4AF37] flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5" /> D. Player Pool & XI Composition Rules
                </span>
                <select
                  disabled={!isAdmin}
                  value={activePoolStatus}
                  onChange={(e) => setActivePoolStatus(e.target.value as any)}
                  className="px-2.5 py-1 rounded-lg bg-[#080A12] border border-white/10 text-xs text-white"
                >
                  <option value="ALL">Active + Retired</option>
                  <option value="ACTIVE">Active Only</option>
                  <option value="RETIRED">Retired Only</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => setSelectedCountries('ALL')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    selectedCountries === 'ALL'
                      ? 'bg-[#D4AF37] text-[#080A12]'
                      : 'bg-[#080A12] text-[#A5A5B5] border border-white/10'
                  }`}
                >
                  All Nations
                </button>
                {ALL_COUNTRIES.map((c) => {
                  const active = selectedCountries === 'ALL' || selectedCountries.includes(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      disabled={!isAdmin}
                      onClick={() => toggleCountryPool(c)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] cursor-pointer transition-colors ${
                        active && selectedCountries !== 'ALL'
                          ? 'bg-[#D4AF37]/25 text-[#F5D77A] border border-[#D4AF37]/50'
                          : 'bg-[#080A12] text-[#A5A5B5] border border-white/10'
                      }`}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                {[
                  { label: 'Min Batters', val: minBatters, set: setMinBatters },
                  { label: 'Min All-Rounders', val: minAllRounders, set: setMinAllRounders },
                  { label: 'Min Bowlers', val: minBowlers, set: setMinBowlers },
                  { label: 'Min Keepers', val: minWicketkeepers, set: setMinWicketkeepers },
                ].map((item) => (
                  <div key={item.label} className="p-2.5 rounded-xl bg-[#080A12] border border-white/10">
                    <label className="block text-[10px] text-[#A5A5B5] mb-1">{item.label}</label>
                    <input
                      type="number"
                      min={0}
                      max={8}
                      disabled={!isAdmin}
                      value={item.val}
                      onChange={(e) => item.set(Math.max(0, Math.min(8, Number(e.target.value))))}
                      className="w-full bg-transparent text-sm font-mono-num font-bold text-white focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>

            {isAdmin && (
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-6 py-2.5 rounded-xl bg-[#D4AF37]/20 hover:bg-[#D4AF37]/30 border border-[#D4AF37]/60 text-[#F5D77A] text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {savingSettings ? 'Saving Rules...' : 'Save Configuration'}
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}

