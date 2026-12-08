import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Compass, Filter, Search, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Player } from '../types';
import { CricketCard } from '../components/CricketCard';

interface PlayerMeta {
  total: number;
  categories: Array<{ category: string; count: number }>;
  countries: Array<{ country: string; code: string; flag: string; count: number }>;
  eras: Array<{ era: string; count: number }>;
  statuses: Array<{ status: string; count: number }>;
}

export function PlayerUniversePage() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [meta, setMeta] = useState<PlayerMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('ALL');
  const [category, setCategory] = useState('ALL');
  const [activeStatus, setActiveStatus] = useState('ALL');
  const [era, setEra] = useState('ALL');
  const [format, setFormat] = useState('ALL');
  const [sortBy, setSortBy] = useState('rating');

  useEffect(() => {
    apiFetch<PlayerMeta>('/api/players/meta').then(setMeta).catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      limit: '24',
      sortBy,
    });
    if (search.trim()) params.set('search', search.trim());
    if (country !== 'ALL') params.set('country', country);
    if (category !== 'ALL') params.set('category', category);
    if (activeStatus !== 'ALL') params.set('activeStatus', activeStatus);
    if (era !== 'ALL') params.set('era', era);
    if (format !== 'ALL') params.set('format', format);

    apiFetch<{ players: Player[]; pagination: { total: number; totalPages: number } }>(
      `/api/players?${params.toString()}`
    )
      .then((res) => {
        if (!cancelled) {
          setPlayers(res.players);
          setTotal(res.pagination.total);
          setTotalPages(res.pagination.totalPages);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [page, search, country, category, activeStatus, era, format, sortBy]);

  const resetFilters = () => {
    setSearch('');
    setCountry('ALL');
    setCategory('ALL');
    setActiveStatus('ALL');
    setEra('ALL');
    setFormat('ALL');
    setPage(1);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-7">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#D4AF37]/20 pb-6">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.22em] uppercase text-[#D4AF37] mb-1">
            <Compass className="w-4 h-4" /> International Player Universe
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
            Legends & Active Stars
          </h1>
          <p className="text-sm text-[#A5A5B5] mt-1">
            Click any shield card to flip and inspect verified career Test, ODI, and T20I records.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="royal-panel px-4 py-2.5 rounded-xl">
            <span className="text-[#A5A5B5]">Pool Size: </span>
            <span className="font-mono-num font-bold text-[#F5D77A]">{meta?.total ?? total} Players</span>
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="royal-glass rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Search */}
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-[#D4AF37] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search cricketer by name..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#080A12] border border-white/10 focus:border-[#D4AF37]/60 text-sm text-white focus:outline-none"
            />
          </div>

          {/* Country */}
          <div className="md:col-span-2">
            <select
              value={country}
              onChange={(e) => {
                setCountry(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2.5 rounded-xl bg-[#080A12] border border-white/10 text-sm text-white focus:border-[#D4AF37]/60 focus:outline-none"
            >
              <option value="ALL">All Countries</option>
              {meta?.countries.map((c) => (
                <option key={c.country} value={c.country}>
                  {c.flag} {c.country} ({c.count})
                </option>
              ))}
            </select>
          </div>

          {/* Category */}
          <div className="md:col-span-2">
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2.5 rounded-xl bg-[#080A12] border border-white/10 text-sm text-white focus:border-[#D4AF37]/60 focus:outline-none"
            >
              <option value="ALL">All Categories</option>
              <option value="BATTER">Batters</option>
              <option value="ALL_ROUNDER">All-Rounders</option>
              <option value="BOWLER">Bowlers</option>
              <option value="WICKETKEEPER">Wicketkeepers</option>
            </select>
          </div>

          {/* Active / Retired */}
          <div className="md:col-span-2">
            <select
              value={activeStatus}
              onChange={(e) => {
                setActiveStatus(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2.5 rounded-xl bg-[#080A12] border border-white/10 text-sm text-white focus:border-[#D4AF37]/60 focus:outline-none"
            >
              <option value="ALL">Active & Retired</option>
              <option value="ACTIVE">Active International</option>
              <option value="RETIRED">Retired Legends</option>
            </select>
          </div>

          {/* Format / Era */}
          <div className="md:col-span-2">
            <select
              value={era}
              onChange={(e) => {
                setEra(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2.5 rounded-xl bg-[#080A12] border border-white/10 text-sm text-white focus:border-[#D4AF37]/60 focus:outline-none"
            >
              <option value="ALL">All Generations</option>
              <option value="CLASSIC">Classic Era (&lt;1980)</option>
              <option value="GOLDEN">Golden Era (1980–2004)</option>
              <option value="MODERN">Modern Era (2005–2016)</option>
              <option value="CONTEMPORARY">Contemporary (2017+)</option>
            </select>
          </div>
        </div>

        {/* Format Pills + Sort */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#A5A5B5] flex items-center gap-1 mr-1">
              <Filter className="w-3.5 h-3.5 text-[#D4AF37]" /> Format:
            </span>
            {['ALL', 'TEST', 'ODI', 'T20I'].map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => {
                  setFormat(fmt);
                  setPage(1);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  format === fmt
                    ? 'bg-[#D4AF37] text-[#080A12]'
                    : 'bg-[#080A12] text-[#A5A5B5] border border-white/10 hover:text-white'
                }`}
              >
                {fmt === 'ALL' ? 'All Formats' : fmt}
              </button>
            ))}

            {(search || country !== 'ALL' || category !== 'ALL' || activeStatus !== 'ALL' || era !== 'ALL' || format !== 'ALL') && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-2.5 py-1 rounded-lg text-xs text-red-300 hover:bg-red-500/10 flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3 h-3" /> Reset
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#A5A5B5]">Sort:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-[#080A12] border border-white/10 text-white focus:outline-none"
            >
              <option value="rating">Overall Rating</option>
              <option value="name">Player Name (A–Z)</option>
              <option value="debut">Debut Year</option>
            </select>
            <span className="text-[#A5A5B5] ml-2 font-mono-num">
              {total} matches
            </span>
          </div>
        </div>
      </div>

      {/* Player Card Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-8 justify-items-center py-8">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="w-[228px] h-[366px] rounded-2xl bg-[#111522] animate-pulse border border-white/5" />
          ))}
        </div>
      ) : players.length === 0 ? (
        <div className="royal-panel rounded-2xl p-12 text-center">
          <p className="font-display text-xl text-[#F5D77A]">No Cricketers Match Your Filters</p>
          <p className="text-sm text-[#A5A5B5] mt-2">
            Try clearing a country, era, or format filter to explore more international stars.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-5 px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider gold-btn cursor-pointer"
          >
            Show All Players
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-y-10 gap-x-6 justify-items-center py-2">
          {players.map((p) => (
            <CricketCard key={p.id} player={p} size="md" />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-4">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-4 py-2 rounded-xl bg-[#111522] border border-white/10 text-xs font-semibold text-white disabled:opacity-40 hover:border-[#D4AF37]/40 flex items-center gap-1 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" /> Prev
          </button>
          <span className="text-xs font-mono-num text-[#A5A5B5]">
            Page <strong className="text-[#F5D77A]">{page}</strong> of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-4 py-2 rounded-xl bg-[#111522] border border-white/10 text-xs font-semibold text-white disabled:opacity-40 hover:border-[#D4AF37]/40 flex items-center gap-1 cursor-pointer"
          >
            Next <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

