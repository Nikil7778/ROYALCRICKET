import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { Player } from '../types';
import { apiUrl } from '../lib/api';

interface PlayerAvatarProps {
  player: Player;
  className?: string;
  compact?: boolean;
}

export function PlayerAvatar({ player, className = '', compact = false }: PlayerAvatarProps) {
  const [errored, setErrored] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const hasAvailableImage =
    player.image && player.image.status === 'AVAILABLE' && (player.image.imageUrl || player.image.localAssetPath);

  if (!hasAvailableImage || errored) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center bg-gradient-to-b from-[#161B2E] to-[#0B0E18] text-center select-none ${className}`}
      >
        <div className="w-12 h-12 rounded-full border border-[#D4AF37]/30 bg-[#080A12]/70 flex items-center justify-center mb-1.5">
          <ShieldAlert className="w-5 h-5 text-[#D4AF37]/70" />
        </div>
        {!compact && (
          <>
            <span className="text-[10px] tracking-[0.18em] uppercase text-[#D4AF37]/80 font-semibold px-2">
              Photo Unavailable
            </span>
            <span className="text-[9px] text-[#A5A5B5]/70 mt-0.5 px-2 truncate max-w-full">
              {player.countryFlag} {player.countryCode}
            </span>
          </>
        )}
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#0E121F] ${className}`}>
      {!loaded && (
        <div className="absolute inset-0 animate-pulse bg-gradient-to-b from-[#1A2036] via-[#121628] to-[#0B0E18]" />
      )}
      <img
        src={apiUrl(`/api/players/image/${player.id}`)}
        alt={player.fullName}
        loading="lazy"
        onLoad={() => setLoaded(true)}
        onError={() => setErrored(true)}
        className={`w-full h-full object-cover object-top transition-opacity duration-300 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}

