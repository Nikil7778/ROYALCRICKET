import { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Database,
  FileUp,
  Key,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { apiFetch, getAdminKey, setAdminKey } from '../lib/api';
import { DraftCategory, Player } from '../types';
import { PlayerAvatar } from '../components/PlayerAvatar';

export function AdminDashboardPage() {
  const [adminKeyInput, setAdminKeyInput] = useState(getAdminKey());
  const [authorized, setAuthorized] = useState(false);
  const [tab, setTab] = useState<'players' | 'import' | 'rooms'>('players');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Players state
  const [players, setPlayers] = useState<Player[]>([]);
  const [search, setSearch] = useState('');
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [photoTargetId, setPhotoTargetId] = useState<string | null>(null);
  const [photoUrlInput, setPhotoUrlInput] = useState('');

  // Add player form
  const [newName, setNewName] = useState('');
  const [newCountry, setNewCountry] = useState('India');
  const [newCategory, setNewCategory] = useState<DraftCategory>('BATTER');
  const [newStatus, setNewStatus] = useState<'ACTIVE' | 'RETIRED' | 'UNKNOWN'>('ACTIVE');
  const [newEra, setNewEra] = useState<'CLASSIC' | 'GOLDEN' | 'MODERN' | 'CONTEMPORARY'>('CONTEMPORARY');
  const [newOverall, setNewOverall] = useState(84);
  const [newImageUrl, setNewImageUrl] = useState('');

  // Import state
  const [importFormat, setImportFormat] = useState<'json' | 'csv'>('json');
  const [importText, setImportText] = useState('');
  const [importReport, setImportReport] = useState<{ imported: number; duplicates: string[]; errors: string[] } | null>(null);

  // Rooms state
  const [rooms, setRooms] = useState<any[]>([]);

  const verifyAndLoad = async () => {
    setError('');
    try {
      const rRes = await apiFetch<{ rooms: any[] }>('/api/admin/rooms');
      setRooms(rRes.rooms);
      setAuthorized(true);
      loadPlayers();
    } catch (err: any) {
      setAuthorized(false);
      if (getAdminKey()) {
        setError(err.message || 'Invalid Administrator Key');
      }
    }
  };

  const loadPlayers = async (q = search) => {
    const params = new URLSearchParams({ limit: '40', includeInactive: 'true' });
    if (q.trim()) params.set('search', q.trim());
    const res = await apiFetch<{ players: Player[] }>(`/api/players?${params.toString()}`);
    setPlayers(res.players);
  };

  useEffect(() => {
    if (getAdminKey()) {
      verifyAndLoad();
    }
  }, []);

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAdminKey(adminKeyInput.trim());
    verifyAndLoad();
  };

  const handleCreatePlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/admin/players', {
        method: 'POST',
        body: JSON.stringify({
          fullName: newName,
          country: newCountry,
          primaryCategory: newCategory,
          activeStatus: newStatus,
          cricketEra: newEra,
          overallRating: newOverall,
          imageUrl: newImageUrl || null,
        }),
      });
      setShowAddModal(false);
      setNewName('');
      setNewImageUrl('');
      setNotice(`Added ${newName} to the international pool.`);
      loadPlayers();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCategoryChange = async (player: Player, category: DraftCategory) => {
    await apiFetch(`/api/admin/players/${player.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ primaryCategory: category }),
    });
    loadPlayers();
  };

  const handleToggleActivePool = async (player: Player) => {
    await apiFetch(`/api/admin/players/${player.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActiveInPool: !player.isActiveInPool }),
    });
    loadPlayers();
  };

  const handlePhotoUploadFile = async (playerId: string, file: File) => {
    const fd = new FormData();
    fd.append('photo', file);
    await apiFetch(`/api/admin/players/${playerId}/photo`, { method: 'POST', body: fd });
    setPhotoTargetId(null);
    setNotice('Player photograph updated.');
    loadPlayers();
  };

  const handlePhotoUrlUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoTargetId) return;
    await apiFetch(`/api/admin/players/${photoTargetId}/photo`, {
      method: 'POST',
      body: JSON.stringify({ imageUrl: photoUrlInput }),
    });
    setPhotoTargetId(null);
    setPhotoUrlInput('');
    setNotice('Player photograph URL updated.');
    loadPlayers();
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setImportReport(null);
    try {
      const res = await apiFetch<{ imported: number; duplicates: string[]; errors: string[] }>(
        '/api/admin/players/import',
        {
          method: 'POST',
          body: JSON.stringify({ format: importFormat, data: importText }),
        }
      );
      setImportReport(res);
      loadPlayers();
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (!authorized) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <form onSubmit={handleAuthSubmit} className="royal-glass rounded-2xl p-7 space-y-5">
          <div className="w-12 h-12 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-6 h-6 text-[#F5D77A]" />
          </div>
          <div className="text-center">
            <h1 className="font-display text-2xl font-bold gold-gradient-text">Admin Console</h1>
            <p className="text-xs text-[#A5A5B5] mt-1">
              Enter your Platform Administrator Key to manage the international player vault and active rooms.
            </p>
          </div>
          {error && <div className="text-xs text-red-300 text-center">{error}</div>}
          <div className="relative">
            <Key className="w-4 h-4 text-[#D4AF37] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="password"
              required
              value={adminKeyInput}
              onChange={(e) => setAdminKeyInput(e.target.value)}
              placeholder="Enter Administrator Key"
              className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#080A12] border border-[#D4AF37]/35 text-sm text-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-xl gold-btn font-display font-bold text-xs uppercase tracking-wider cursor-pointer"
          >
            Unlock Console
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="royal-glass rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.22em] text-[#D4AF37]">
            Platform Administration
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Royal Arena Management Console
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'players', label: 'Player Vault', icon: <Database className="w-3.5 h-3.5" /> },
            { id: 'import', label: 'CSV / JSON Import', icon: <FileUp className="w-3.5 h-3.5" /> },
            { id: 'rooms', label: `Active Rooms (${rooms.length})`, icon: <Users className="w-3.5 h-3.5" /> },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer ${
                tab === t.id ? 'gold-btn' : 'bg-[#111522] text-[#A5A5B5] border border-white/10'
              }`}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <div className="px-4 py-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {notice}
        </div>
      )}
      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-200 text-xs">
          {error}
        </div>
      )}

      {/* TAB 1: PLAYER VAULT */}
      {tab === 'players' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-[#D4AF37] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadPlayers(search)}
                  placeholder="Search player..."
                  className="pl-9 pr-4 py-2 rounded-xl bg-[#111522] border border-white/10 text-xs text-white focus:outline-none w-64"
                />
              </div>
              <button
                type="button"
                onClick={() => loadPlayers(search)}
                className="px-3.5 py-2 rounded-xl bg-[#111522] border border-[#D4AF37]/35 text-xs font-semibold text-[#F5D77A] cursor-pointer"
              >
                Search
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="px-4 py-2.5 rounded-xl gold-btn text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Player
            </button>
          </div>

          <div className="royal-panel rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#080A12] text-[#D4AF37] uppercase tracking-wider border-b border-white/10">
                  <tr>
                    <th className="p-3.5">Player</th>
                    <th className="p-3.5">Country</th>
                    <th className="p-3.5">Category</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5">OVR</th>
                    <th className="p-3.5">Photo</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {players.map((p) => (
                    <tr key={p.id} className={!p.isActiveInPool ? 'opacity-45' : ''}>
                      <td className="p-3.5 flex items-center gap-2.5">
                        <PlayerAvatar player={p} compact className="w-9 h-10 rounded" />
                        <div>
                          <div className="font-semibold text-white">{p.fullName}</div>
                          <div className="text-[10px] text-[#A5A5B5]">{p.cricketEra}</div>
                        </div>
                      </td>
                      <td className="p-3.5 text-white">
                        {p.countryFlag} {p.country}
                      </td>
                      <td className="p-3.5">
                        <select
                          value={p.primaryCategory}
                          onChange={(e) => handleCategoryChange(p, e.target.value as DraftCategory)}
                          className="px-2 py-1 rounded bg-[#080A12] border border-white/10 text-xs text-white"
                        >
                          <option value="BATTER">BATTER</option>
                          <option value="ALL_ROUNDER">ALL_ROUNDER</option>
                          <option value="BOWLER">BOWLER</option>
                          <option value="WICKETKEEPER">WICKETKEEPER</option>
                        </select>
                      </td>
                      <td className="p-3.5 text-[#A5A5B5]">{p.activeStatus}</td>
                      <td className="p-3.5 font-mono-num font-bold text-[#F5D77A]">
                        {p.stats?.overallRating}
                      </td>
                      <td className="p-3.5">
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoTargetId(p.id);
                            setPhotoUrlInput(p.image?.imageUrl || '');
                          }}
                          className="px-2.5 py-1 rounded bg-[#080A12] border border-white/10 hover:border-[#D4AF37] text-[11px] text-[#F5D77A] flex items-center gap-1 cursor-pointer"
                        >
                          <Camera className="w-3 h-3" /> {p.image?.status === 'AVAILABLE' ? 'Update' : 'Upload'}
                        </button>
                      </td>
                      <td className="p-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleActivePool(p)}
                          className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                            p.isActiveInPool
                              ? 'bg-red-500/15 text-red-300 border border-red-500/30'
                              : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          }`}
                        >
                          {p.isActiveInPool ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: IMPORT */}
      {tab === 'import' && (
        <form onSubmit={handleImport} className="royal-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-white">Bulk Player Import</h2>
            <select
              value={importFormat}
              onChange={(e) => setImportFormat(e.target.value as any)}
              className="px-3 py-1.5 rounded-xl bg-[#080A12] border border-white/10 text-xs text-white"
            >
              <option value="json">JSON Array</option>
              <option value="csv">CSV</option>
            </select>
          </div>
          <p className="text-xs text-[#A5A5B5]">
            Paste {importFormat.toUpperCase()} records containing <code>fullName</code>, <code>country</code>,{' '}
            <code>primaryCategory</code> (BATTER / ALL_ROUNDER / BOWLER / WICKETKEEPER), optional stats & verified{' '}
            <code>imageUrl</code>. Duplicate records are validated and skipped automatically.
          </p>
          <textarea
            rows={10}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder={
              importFormat === 'json'
                ? '[{"fullName":"Brian Lara","country":"West Indies","countryCode":"WI","primaryCategory":"BATTER","overallRating":95}]'
                : 'fullName,country,countryCode,primaryCategory,overallRating\nBrian Lara,West Indies,WI,BATTER,95'
            }
            className="w-full p-4 rounded-xl bg-[#080A12] border border-white/10 font-mono text-xs text-white focus:border-[#D4AF37] focus:outline-none"
          />
          <button type="submit" className="px-6 py-2.5 rounded-xl gold-btn text-xs font-bold uppercase cursor-pointer">
            Validate & Import Records
          </button>

          {importReport && (
            <div className="p-4 rounded-xl bg-[#080A12] border border-[#D4AF37]/30 text-xs space-y-1">
              <div className="text-emerald-300 font-bold">Imported: {importReport.imported}</div>
              <div className="text-amber-300">Duplicates Skipped: {importReport.duplicates.length}</div>
              <div className="text-red-300">Errors: {importReport.errors.length}</div>
            </div>
          )}
        </form>
      )}

      {/* TAB 3: ROOMS */}
      {tab === 'rooms' && (
        <div className="grid md:grid-cols-2 gap-4">
          {rooms.map((r) => (
            <div key={r.id} className="royal-panel rounded-2xl p-5 flex items-center justify-between">
              <div>
                <div className="font-display font-bold text-base text-white">{r.name}</div>
                <div className="text-xs text-[#A5A5B5] font-mono-num">
                  Code: <strong className="text-[#F5D77A]">{r.code}</strong> • Status: {r.status}
                </div>
                <div className="text-[11px] text-[#A5A5B5] mt-1">
                  Participants: {r.participants.length}/{r.settings?.maxUsers} • Submitted XIs: {r.playingXIs.length}
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await apiFetch(`/api/admin/rooms/${r.id}`, { method: 'DELETE' });
                  verifyAndLoad();
                }}
                className="p-2 rounded-lg bg-red-500/10 text-red-300 hover:bg-red-500/20 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* ADD PLAYER MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleCreatePlayer} className="royal-glass rounded-2xl p-6 max-w-md w-full space-y-4">
            <h3 className="font-display text-lg font-bold gold-gradient-text">Add Verified Cricketer</h3>
            <input
              type="text"
              required
              placeholder="Full Name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A12] border border-white/10 text-sm text-white"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Country"
                value={newCountry}
                onChange={(e) => setNewCountry(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A12] border border-white/10 text-sm text-white"
              />
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as DraftCategory)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#080A12] border border-white/10 text-sm text-white"
              >
                <option value="BATTER">Batter</option>
                <option value="ALL_ROUNDER">All-Rounder</option>
                <option value="BOWLER">Bowler</option>
                <option value="WICKETKEEPER">Wicketkeeper</option>
              </select>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as any)}
                className="w-full px-2.5 py-2 rounded-xl bg-[#080A12] border border-white/10 text-xs text-white"
              >
                <option value="ACTIVE">Active</option>
                <option value="RETIRED">Retired</option>
                <option value="UNKNOWN">Unknown</option>
              </select>
              <select
                value={newEra}
                onChange={(e) => setNewEra(e.target.value as any)}
                className="w-full px-2.5 py-2 rounded-xl bg-[#080A12] border border-white/10 text-xs text-white"
              >
                <option value="CLASSIC">Classic</option>
                <option value="GOLDEN">Golden</option>
                <option value="MODERN">Modern</option>
                <option value="CONTEMPORARY">Contemporary</option>
              </select>
              <input
                type="number"
                min={50}
                max={99}
                value={newOverall}
                onChange={(e) => setNewOverall(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-xl bg-[#080A12] border border-white/10 text-xs text-white font-mono-num"
              />
            </div>
            <input
              type="url"
              placeholder="Verified Wikimedia/Licensed Image URL (optional)"
              value={newImageUrl}
              onChange={(e) => setNewImageUrl(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A12] border border-white/10 text-xs text-white"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 text-xs text-[#A5A5B5]">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl gold-btn text-xs font-bold uppercase cursor-pointer">
                Add Player
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PHOTO UPDATE MODAL */}
      {photoTargetId && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="royal-glass rounded-2xl p-6 max-w-md w-full space-y-4">
            <h3 className="font-display text-lg font-bold gold-gradient-text">Update Player Photograph</h3>
            <form onSubmit={handlePhotoUrlUpdate} className="space-y-3">
              <input
                type="url"
                value={photoUrlInput}
                onChange={(e) => setPhotoUrlInput(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A12] border border-white/10 text-xs text-white"
              />
              <button type="submit" className="w-full py-2.5 rounded-xl gold-btn text-xs font-bold uppercase cursor-pointer">
                Save Image URL
              </button>
            </form>
            <div className="border-t border-white/10 pt-3">
              <label className="block text-xs text-[#A5A5B5] mb-2">Or Upload Local Image File:</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handlePhotoUploadFile(photoTargetId, file);
                }}
                className="text-xs text-[#A5A5B5]"
              />
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setPhotoTargetId(null)} className="text-xs text-[#A5A5B5]">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

