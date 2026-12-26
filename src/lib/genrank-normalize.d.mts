export interface SiteRanking {
  genrankRank: number | null;
  previousRank: number | null;
  /** 양수 = 지난주보다 순위가 올랐다 */
  rankDelta: number | null;
  genrankScore: number | null;
  genrankSlug: string | null;
  genrankId: string | null;
  genrankName: string | null;
  /** 전국 질문 답변 중 이 캠핑장이 등장한 답변 수 */
  answerMentions: number;
}

export interface MentionCounts {
  star: number;
  lightPollution: number;
  moon: number;
  weather: number;
}

export interface StarQuote {
  modelId: string;
  modelName: string;
  questionSlug: string;
  questionText: string;
  excerpt: string;
  campsiteSlug: string | null;
  campsiteName: string | null;
  subjectGenrankSlug: string | null;
  hasLightPollutionMention: boolean;
  hasMoonMention: boolean;
}

export interface QuestionResponse {
  modelId: string;
  modelName: string;
  measuredAt: string | null;
  excerpt: string;
  length: number;
  entityCount: number;
  tags: { star: boolean; lightPollution: boolean; moon: boolean; weather: boolean };
}

export interface QuestionSummary {
  slug: string;
  text: string;
  weekStart: string;
  modelCount: number;
  responseCount: number;
  mentions: MentionCounts;
  topEntities: { name: string; genrankSlug: string; count: number; campsiteSlug: string | null }[];
  responses: QuestionResponse[];
}

export interface GenRankSnapshot {
  generatedAt: string;
  weekStart: string;
  previousWeek: string | null;
  categoryKey: string;
  totalRanked: number;
  rankingLimit: number;
  sites: Record<string, SiteRanking>;
  totals: MentionCounts & { questions: number; responses: number; models: number };
  /** 상호 속 단어라서 언급에서 뺀 답변 수 */
  brandOnly: MentionCounts;
  quotes: StarQuote[];
  questions: QuestionSummary[];
}

export const CATEGORY_KEY: string;
export const API_BASE: string;
export const RANKING_LIMIT: number;
export const MENTION_PATTERNS: Record<keyof MentionCounts, RegExp>;
export const BRAND_PATTERN: RegExp;
export function normalizeName(s: string): string;
export function cleanApiKey(raw: string | undefined | null): string | null;
export function latestWeek(runs: unknown): string;
export function assertRankings(r: unknown): void;
export function assertResults(r: unknown): void;
export function buildSnapshot(input: {
  campsites: { slug: string; name: string; aliases: string[] }[];
  rankings: unknown;
  results: unknown;
  generatedAt: string;
}): GenRankSnapshot;
