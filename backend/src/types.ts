export const DRAFT_CATEGORIES = ['BATTER', 'ALL_ROUNDER', 'BOWLER', 'WICKETKEEPER'] as const;
export type DraftCategory = (typeof DRAFT_CATEGORIES)[number];

export const CATEGORY_MULTIPLIERS: Record<DraftCategory, number> = {
  BATTER: 12,
  ALL_ROUNDER: 12,
  BOWLER: 12,
  WICKETKEEPER: 5,
};

export interface CompositionRules {
  minBatters: number;
  minAllRounders: number;
  minBowlers: number;
  minWicketkeepers: number;
}

export const DEFAULT_COMPOSITION_RULES: CompositionRules = {
  minBatters: 3,
  minAllRounders: 1,
  minBowlers: 3,
  minWicketkeepers: 1,
};

export function calculateRequiredStacks(userCount: number): Record<DraftCategory, number> {
  const u = Math.max(1, userCount);
  return {
    BATTER: u * CATEGORY_MULTIPLIERS.BATTER,
    ALL_ROUNDER: u * CATEGORY_MULTIPLIERS.ALL_ROUNDER,
    BOWLER: u * CATEGORY_MULTIPLIERS.BOWLER,
    WICKETKEEPER: u * CATEGORY_MULTIPLIERS.WICKETKEEPER,
  };
}

export function getNextCategory(current: DraftCategory): DraftCategory | null {
  const idx = DRAFT_CATEGORIES.indexOf(current);
  if (idx === -1 || idx === DRAFT_CATEGORIES.length - 1) return null;
  return DRAFT_CATEGORIES[idx + 1];
}

