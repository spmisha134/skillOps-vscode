import { GENERATION_MESSAGES } from './constants';

export function normalizeSkillName(input: string): string {
  const normalized = input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (!normalized) {
    throw new Error(GENERATION_MESSAGES.unsupportedName);
  }
  return normalized;
}
