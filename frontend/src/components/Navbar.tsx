import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Crown, Menu, ShieldCheck, User, Volume2, VolumeX, X } from 'lucide-react';
import { useSession } from '../context/SessionContext';

export function Navbar() {
  const { user, muted, toggleMute, updateProfile } = useSession();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');

  const links = [
    { to: '/', label: 'Arena Home' },
    { to: '/players', label: 'Player Universe' },
    { to: '/room-hub', label: 'Create / Join Room' },
    { to: '/admin', label: 'Admin Console' },
  ];

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nameInput.trim()) {
      await updateProfile(nameInput.trim());
    }
    setEditingName(false);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-[#D4AF37]/20 bg-[#080A12]/85 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <Link to="/" className="flex items-center gap-2.5 group shrink-0">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#F5D77A] via-[#D4AF37] to-[#7A5B10] flex items-center justify-center shadow-[0_0_18px_rgba(212,175,55,0.4)]">
            <Crown className="w-5 h-5 text-[#080A12]" />
          </div>
          <div className="leading-tight">
            <div className="font-display font-bold text-sm sm:text-base tracking-[0.14em] gold-gradient-text">
              ROYAL CRICKET
            </div>
            <div className="text-[9px] tracking-[0.26em] text-[#A5A5B5] uppercase">
              Draft Arena
            </div>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-1">
          {links.map((link) => {
            const active = location.pathname === link.to;
            return (
              <Link
                key={link.to}
                to={link.to}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold tracking-wider uppercase transition-all ${
                  active
                    ? 'bg-[#D4AF37]/15 text-[#F5D77A] border border-[#D4AF37]/40'
                    : 'text-[#A5A5B5] hover:text-white hover:bg-white/5'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMute}
            title={muted ? 'Unmute Arena Sound' : 'Mute Arena Sound'}
            className="p-2 rounded-lg border border-white/10 bg-[#111522] text-[#A5A5B5] hover:text-[#F5D77A] hover:border-[#D4AF37]/40 transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[#D4AF37]" />}
          </button>

          {user && (
            <button
              type="button"
              onClick={() => {
                setNameInput(user.displayName);
                setEditingName(true);
              }}
              className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#111522] border border-[#D4AF37]/25 hover:border-[#D4AF37]/60 transition-colors cursor-pointer"
            >
              <User className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span className="text-xs font-semibold text-white max-w-[130px] truncate">
                {user.displayName}
              </span>
              {user.isAdmin && <ShieldCheck className="w-3.5 h-3.5 text-[#F5D77A]" />}
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            className="md:hidden p-2 rounded-lg border border-white/10 bg-[#111522] text-white"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Nav Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#D4AF37]/20 bg-[#0C0F1A] px-4 py-3 space-y-1.5">
          {links.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2.5 rounded-lg text-sm font-medium text-[#A5A5B5] hover:text-white hover:bg-white/5"
            >
              {link.label}
            </Link>
          ))}
          {user && (
            <button
              type="button"
              onClick={() => {
                setNameInput(user.displayName);
                setEditingName(true);
                setMobileOpen(false);
              }}
              className="w-full text-left px-3 py-2 rounded-lg text-xs text-[#F5D77A] bg-[#D4AF37]/10"
            >
              Profile: {user.displayName} (Tap to rename)
            </button>
          )}
        </div>
      )}

      {/* Name Edit Modal */}
      {editingName && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSaveName} className="royal-glass rounded-xl p-6 w-full max-w-sm space-y-4">
            <h3 className="font-display text-lg font-bold gold-gradient-text">Commander Identity</h3>
            <p className="text-xs text-[#A5A5B5]">
              Set the display name other players will see in multiplayer rooms and final team galleries.
            </p>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              maxLength={28}
              autoFocus
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#080A12] border border-[#D4AF37]/40 text-white text-sm focus:outline-none focus:border-[#F5D77A]"
              placeholder="Enter your arena name"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingName(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-[#A5A5B5] hover:text-white"
              >
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider gold-btn">
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}
    </header>
  );
}

