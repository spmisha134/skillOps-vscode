import { SKILL_PLATFORMS, type SkillPlatform } from '../models/skill';
import type { SkillCopyItemResult, SkillCopyResult, SkillCopyStatus } from './models';

const STATUS_LABELS: Readonly<Record<SkillCopyStatus, string>> = {
  copied: 'copied',
  replaced: 'replaced',
  renamed: 'renamed',
  skipped: 'skipped',
  failed: 'failed',
};

const STATUS_ORDER: readonly SkillCopyStatus[] = [
  'copied',
  'replaced',
  'renamed',
  'skipped',
  'failed',
];

const counts = (result: SkillCopyResult): readonly string[] =>
  STATUS_ORDER.map((status) => ({
    status,
    total: result.items.filter((item) => item.status === status).length,
  }))
    .filter(({ total }) => total > 0)
    .map(({ status, total }) => `${total} ${STATUS_LABELS[status]}`);

/** Human-readable row for one selected skill. */
export const describeCopyItem = (item: SkillCopyItemResult): string => {
  const detail =
    item.status === 'renamed'
      ? `Renamed to ${item.targetName}`
      : item.status === 'failed'
        ? `Failed: ${item.issue ?? 'unknown error'}`
        : STATUS_LABELS[item.status].replace(/^./, (first) => first.toUpperCase());
  return `${item.sourceName}: ${detail}${item.targetPath && item.status !== 'failed' ? ` → ${item.targetPath}` : ''}`;
};

/**
 * Aggregate wording that never claims a skill was copied when its target failed
 * validation or was skipped.
 */
export const summarizeCopyResult = (
  result: SkillCopyResult,
  targetPlatform: SkillPlatform,
): string => {
  const platform = SKILL_PLATFORMS[targetPlatform].displayName;
  const breakdown = counts(result).join(', ');
  const written = result.items.filter(
    (item) => item.status === 'copied' || item.status === 'replaced' || item.status === 'renamed',
  ).length;
  const failed = result.items.some((item) => item.status === 'failed');
  return failed
    ? `Finished with errors: ${breakdown}. No incomplete target was written.`
    : `Copied ${written} skill(s) to ${platform}: ${breakdown || 'nothing to do'}.`;
};
