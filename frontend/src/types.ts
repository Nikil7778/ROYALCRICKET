export type DraftCategory = 'BATTER' | 'ALL_ROUNDER' | 'BOWLER' | 'WICKETKEEPER';

export const DRAFT_CATEGORIES: DraftCategory[] = ['BATTER', 'ALL_ROUNDER', 'BOWLER', 'WICKETKEEPER'];

export interface PlayerImage {
  id: string;
  playerId: string;
  imageUrl: string | null;
  localAssetPath: string | null;
  imageSource: string | null;
  imageAttribution: string | null;
  status: 'AVAILABLE' | 'UNAVAILABLE';
}

export interface PlayerStats {
  overallRating: number;
  battingRating: number;
  bowlingRating: number;
  fieldingRating: number;
  strikeRate: number | null;
  economyRate: number | null;
  testMatches: number | null;
  testRuns: number | null;
  testBatAvg: number | null;
  testWickets: number | null;
  testBowlAvg: number | null;
  odiMatches: number | null;
  odiRuns: number | null;
  odiBatAvg: number | null;
  odiWickets: number | null;
  odiBowlAvg: number | null;
  t20iMatches: number | null;
  t20iRuns: number | null;
  t20iBatAvg: number | null;
  t20iWickets: number | null;
  t20iBowlAvg: number | null;
  statsSource: string | null;
}

export interface Player {
  id: string;
  slug: string;
  fullName: string;
  country: string;
  countryCode: string;
  countryFlag: string;
  primaryCategory: DraftCategory;
  secondaryRole: string | null;
  battingStyle: string | null;
  bowlingStyle: string | null;
  activeStatus: 'ACTIVE' | 'RETIRED' | 'UNKNOWN';
  cricketEra: 'CLASSIC' | 'GOLDEN' | 'MODERN' | 'CONTEMPORARY';
  dateOfBirth: string | null;
  internationalDebut: string | null;
  rarity: 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY' | 'ICONIC';
  specialTag: string | null;
  isActiveInPool: boolean;
  image: PlayerImage | null;
  stats: PlayerStats | null;
}

export interface UserSession {
  id: string;
  displayName: string;
  avatarSeed: string;
  sessionToken: string;
  isAdmin: boolean;
}

export interface CompositionRules {
  minBatters: number;
  minAllRounders: number;
  minBowlers: number;
  minWicketkeepers: number;
}

export interface RoomSettings {
  id: string;
  roomId: string;
  maxUsers: number;
  passLimit: number;
  draftTimerSeconds: number;
  timerTimeoutPolicy: 'AUTO_PASS' | 'AUTO_PICK';
  squadSize: number;
  allowDuplicateOwnership: boolean;
  playerPoolCountries: string[] | 'ALL';
  playerPoolEras: string[] | 'ALL';
  playerPoolActiveStatus: 'ALL' | 'ACTIVE' | 'RETIRED';
  compositionRules: CompositionRules;
}

export interface ParticipantSummary {
  id: string;
  userId: string;
  displayName: string;
  avatarSeed: string;
  isAdmin: boolean;
  isReady: boolean;
  isConnected: boolean;
  draftOrder: number;
  pickedCount: number;
  categoryCounts: Record<DraftCategory, number>;
  passesRemaining: number;
  passesUsed: number;
  passLimit: number;
  isNextSetReady: boolean;
  hasSubmittedXI: boolean;
}

export interface DraftStackCard {
  id: string;
  roomId: string;
  category: DraftCategory;
  playerId: string;
  stackOrder: number;
  isPicked: boolean;
  player: Player;
}

export interface OwnedCard {
  ownershipId: string;
  cardId: string;
  category: DraftCategory;
  pickNumber: number;
  player: Player;
}

export interface PlayingXISlot {
  id: string;
  playerId: string;
  battingOrder: number;
  fieldZone: string;
  posX: number;
  posY: number;
  player: Player;
}

export interface GalleryTeam {
  id: string;
  participantId: string;
  ownerName: string;
  ownerAvatar: string;
  teamName: string;
  captainPlayerId: string;
  viceCaptainPlayerId: string;
  wicketkeeperPlayerId: string;
  submittedAt: string;
  slots: PlayingXISlot[];
}

export interface RoomState {
  room: {
    id: string;
    code: string;
    name: string;
    adminUserId: string;
    status: 'LOBBY' | 'DRAFTING' | 'SQUAD_BUILDER' | 'COMPLETED';
    currentCategory: DraftCategory | null;
    currentTurnIndex: number;
    turnStartedAt: string | null;
    currentRevealedCardId: string | null;
    currentRevealedParticipantId: string | null;
    configLocked: boolean;
  };
  settings: RoomSettings | null;
  participants: ParticipantSummary[];
  me: ParticipantSummary | null;
  activeTurnParticipantId: string | null;
  activeTurnUserId: string | null;
  categoryStates: Array<{
    id: string;
    category: DraftCategory;
    stageOrder: number;
    status: 'LOCKED' | 'ACTIVE' | 'COMPLETED';
    totalCards: number;
  }>;
  currentRevealedCard: DraftStackCard | null;
  isCardRevealed: boolean;
  emptyPool: boolean;
  totalRemainingInCategory: number;
  approvalCount: number;
  myDraftedCards: OwnedCard[];
  galleryTeams: GalleryTeam[];
}

export interface PoolDiagnostics {
  available: Record<DraftCategory, number>;
  required: Record<DraftCategory, number>;
  deficits: Array<{ category: DraftCategory; required: number; available: number }>;
  sufficient: boolean;
  userCount: number;
}
