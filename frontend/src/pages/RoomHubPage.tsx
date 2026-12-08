import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Crown, KeyRound, PlusCircle, Sparkles, Users } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useSession } from '../context/SessionContext';
import { RoomState } from '../types';

export function RoomHubPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, ensureSession } = useSession();

  const [mode, setMode] = useState<'create' | 'join'>(
    searchParams.get('join') || searchParams.get('mode') === 'join' ? 'join' : 'create'
  );
  const [displayName, setDisplayName] = useState('');
  const [roomName, setRoomName] = useState('Royal Champions Draft');
  const [maxUsers, setMaxUsers] = useState(4);
  const [passLimit, setPassLimit] = useState(3);
  const [joinCode, setJoinCode] = useState((searchParams.get('join') || '').toUpperCase());
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user && !displayName) {
      setDisplayName(user.displayName);
    }
  }, [user, displayName]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await ensureSession(displayName.trim() || undefined);
      const res = await apiFetch<{ state: RoomState }>('/api/rooms', {
        method: 'POST',
        body: JSON.stringify({ name: roomName, maxUsers, passLimit }),
      });
      navigate(`/room/${res.state.room.code}`);
    } catch (err: any) {
      setError(err.message || 'Failed to create room.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await ensureSession(displayName.trim() || undefined);
      const res = await apiFetch<{ state: RoomState }>('/api/rooms/join', {
        method: 'POST',
        body: JSON.stringify({ code: joinCode.trim().toUpperCase() }),
      });
      navigate(`/room/${res.state.room.code}`);
    } catch (err: any) {
      setError(err.message || 'Failed to join room.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <div className="text-center space-y-2 mb-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#111522] border border-[#D4AF37]/30 text-[11px] uppercase tracking-[0.22em] text-[#F5D77A]">
          <Crown className="w-3.5 h-3.5" /> Private Multiplayer Arena
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
          Enter the Draft Chambers
        </h1>
        <p className="text-sm text-[#A5A5B5]">
          Host a private room up to 10 players or join an existing arena using its invitation code.
        </p>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-3 max-w-md mx-auto mb-8 p-1.5 rounded-2xl bg-[#111522] border border-[#D4AF37]/20">
        <button
          type="button"
          onClick={() => {
            setMode('create');
            setError('');
          }}
          className={`py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-all ${
            mode === 'create' ? 'gold-btn' : 'text-[#A5A5B5] hover:text-white'
          }`}
        >
          <PlusCircle className="w-4 h-4" /> Create Room
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('join');
            setError('');
          }}
          className={`py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-all ${
            mode === 'join' ? 'gold-btn' : 'text-[#A5A5B5] hover:text-white'
          }`}
        >
          <KeyRound className="w-4 h-4" /> Join Room
        </button>
      </div>

      {error && (
        <div className="max-w-xl mx-auto mb-6 px-4 py-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-200 text-sm text-center">
          {error}
        </div>
      )}

      <div className="royal-glass rounded-2xl p-6 sm:p-8 max-w-xl mx-auto">
        {mode === 'create' ? (
          <form onSubmit={handleCreate} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#F5D77A] mb-1.5">
                Your Commander Name
              </label>
              <input
                type="text"
                required
                maxLength={28}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Captain Aurelius"
                className="w-full px-4 py-3 rounded-xl bg-[#080A12] border border-white/10 focus:border-[#D4AF37] text-white text-sm focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#F5D77A] mb-1.5">
                Arena Room Name
              </label>
              <input
                type="text"
                required
                maxLength={48}
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-[#080A12] border border-white/10 focus:border-[#D4AF37] text-white text-sm focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#A5A5B5] mb-1.5">
                  Max Capacity (2–10)
                </label>
                <select
                  value={maxUsers}
                  onChange={(e) => setMaxUsers(Number(e.target.value))}
                  className="w-full px-3.5 py-3 rounded-xl bg-[#080A12] border border-white/10 text-white text-sm focus:border-[#D4AF37] focus:outline-none"
                >
                  {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                    <option key={n} value={n}>
                      {n} Players
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#A5A5B5] mb-1.5">
                  Pass Limit / Category
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={passLimit}
                  onChange={(e) => setPassLimit(Math.min(50, Math.max(0, Number(e.target.value))))}
                  className="w-full px-3.5 py-3 rounded-xl bg-[#080A12] border border-white/10 text-white text-sm focus:border-[#D4AF37] focus:outline-none font-mono-num"
                />
              </div>
            </div>

            {/* Live Card Stack Calculation Preview */}
            <div className="rounded-xl bg-[#080A12]/80 border border-[#D4AF37]/25 p-4">
              <div className="flex items-center justify-between text-xs text-[#F5D77A] font-semibold mb-2">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" /> Stack Formula for {maxUsers} Players
                </span>
                <span className="font-mono-num">{maxUsers * 41} Total Cards</span>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
                <div className="p-2 rounded bg-[#111522] border border-red-500/25">
                  <div className="font-mono-num font-bold text-white">{maxUsers * 12}</div>
                  <div className="text-[#A5A5B5] text-[10px]">Batters</div>
                </div>
                <div className="p-2 rounded bg-[#111522] border border-purple-500/25">
                  <div className="font-mono-num font-bold text-white">{maxUsers * 12}</div>
                  <div className="text-[#A5A5B5] text-[10px]">All-Round</div>
                </div>
                <div className="p-2 rounded bg-[#111522] border border-blue-500/25">
                  <div className="font-mono-num font-bold text-white">{maxUsers * 12}</div>
                  <div className="text-[#A5A5B5] text-[10px]">Bowlers</div>
                </div>
                <div className="p-2 rounded bg-[#111522] border border-emerald-500/25">
                  <div className="font-mono-num font-bold text-white">{maxUsers * 5}</div>
                  <div className="text-[#A5A5B5] text-[10px]">Keepers</div>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-xl font-display font-bold text-sm tracking-wider uppercase gold-btn cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Forging Arena...' : 'Create Private Room'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleJoin} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#F5D77A] mb-1.5">
                Your Commander Name
              </label>
              <input
                type="text"
                required
                maxLength={28}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Sovereign XI"
                className="w-full px-4 py-3 rounded-xl bg-[#080A12] border border-white/10 focus:border-[#D4AF37] text-white text-sm focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#F5D77A] mb-1.5">
                Private Room Code
              </label>
              <input
                type="text"
                required
                maxLength={10}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ENTER 6-CHARACTER CODE"
                className="w-full px-4 py-3.5 rounded-xl bg-[#080A12] border border-[#D4AF37]/40 focus:border-[#F5D77A] text-white text-lg font-mono-num tracking-[0.28em] text-center uppercase focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-xl font-display font-bold text-sm tracking-wider uppercase gold-btn flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Users className="w-4 h-4" />
              {submitting ? 'Entering Room...' : 'Join Private Room'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

