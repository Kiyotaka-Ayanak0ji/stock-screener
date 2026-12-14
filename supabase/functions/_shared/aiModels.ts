// Model choices for AI responses. Shared by the server functions and the preferences screen.
export const MODEL_EFFORTS = ['low', 'medium', 'high'] as const;
export type ModelEffort = typeof MODEL_EFFORTS[number];
export const DEFAULT_MODEL_EFFORT: ModelEffort = 'high';

const ULTRA = 'nvidia/nemotron-3-ultra-550b-a55b';
const SUPER = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
const LIGHTNING = 'nvidia/nemotron-3.5-lightning-30b-a3b';
const GEMMA = 'google/gemma-3-12b-it';

// Each effort level tries the standard models in its own order. Every level keeps all models as fallback.
export const EFFORT_MODEL_ORDER: Record<ModelEffort, readonly string[]> = {
  high: [ULTRA, SUPER, LIGHTNING, GEMMA],
  medium: [SUPER, LIGHTNING, ULTRA, GEMMA],
  low: [LIGHTNING, GEMMA, SUPER, ULTRA],
};

const MODEL_LABELS: Record<string, string> = {
  [ULTRA]: 'Nemotron 3 Ultra 550B',
  [SUPER]: 'Nemotron 3.5 Super 120B',
  [LIGHTNING]: 'Nemotron 3.5 Lightning 30B',
  [GEMMA]: 'Gemma 3 12B',
};
export const modelLabel = (id: string) => MODEL_LABELS[id] ?? id;

const MODEL_ID = /^[a-z0-9][a-z0-9._-]{0,48}\/[a-z0-9][a-z0-9._-]{0,68}$/i;
export const isValidModelId = (value: unknown): value is string => typeof value === 'string' && MODEL_ID.test(value);
export const parseEffort = (value: unknown): ModelEffort =>
  MODEL_EFFORTS.includes(value as ModelEffort) ? (value as ModelEffort) : DEFAULT_MODEL_EFFORT;

/** The order models are tried in: a valid custom model first, then the standard models for the effort level. */
export function modelOrder(effort: unknown, customModel?: unknown): string[] {
  const standard = EFFORT_MODEL_ORDER[parseEffort(effort)];
  return isValidModelId(customModel) ? [customModel, ...standard.filter(id => id !== customModel)] : [...standard];
}

export type ModelState = 'working' | 'busy' | 'unavailable' | 'no_access' | 'timeout';
export function modelStateFromStatus(status?: number): ModelState {
  if (status === undefined) return 'unavailable';
  if (status >= 200 && status < 300) return 'working';
  if (status === 429) return 'busy';
  if (status === 401 || status === 402 || status === 403) return 'no_access';
  if (status === 408 || status === 504) return 'timeout';
  return 'unavailable';
}

/** One plain message for a generation in which no model returned a result. Saved data is never changed by a failure. */
export function generationFailureMessage(attempts: { model: string; status?: number }[]): string {
  const states = attempts.map(a => modelStateFromStatus(a.status));
  if (states.length && states.every(s => s === 'busy')) return 'The AI models are busy right now. Your saved data is unchanged. Please try again in a few minutes.';
  if (states.some(s => s === 'no_access') && attempts.length === 1) return 'The AI service did not accept the request. Your saved data is unchanged. Please try again later.';
  return 'None of the AI models responded. Your saved data is unchanged. Please try again later.';
}
