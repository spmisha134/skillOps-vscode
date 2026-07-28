import { describe, expect, it } from 'vitest';
import { toViewModel } from '../../src/webviews/runInsights/viewModelMapper';

describe('Run Insights view model', () => {
  it('groups ordinary sessions as No skill and preserves untrusted text as data', () => {
    const model = toViewModel({
      warnings: ['<img src=x onerror=alert(1)>'],
      insights: [
        {
          path: '/private/session.jsonl',
          fileName: 'session.jsonl',
          lastModifiedMs: 0,
          sizeBytes: 1,
          matchedSkillNames: [],
          recordedSkillNames: [],
          invocationCommand: '<script>alert(1)</script>',
          efficiencySummary: { searchCount: 0, warnings: [] },
          warnings: [],
        },
      ],
      platformName: 'Codex',
    });
    expect(model.runs[0]?.skillNames).toEqual(['No skill']);
    expect(model.runs[0]?.command).toBe('<script>alert(1)</script>');
    expect(model.warnings[0]).toContain('<img');
  });

  it('renders the empty project state', () => {
    expect(toViewModel({ warnings: [], insights: [], platformName: 'Codex' }).emptyMessage).toBe(
      'No Codex sessions were found for this project.',
    );
  });
});
