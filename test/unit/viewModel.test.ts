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
      platform: 'codex',
      platformName: 'Codex',
    });
    expect(model.runs[0]?.skillNames).toEqual(['No skill']);
    expect(model.runs[0]?.command).toBe('<script>alert(1)</script>');
    expect(model.warnings[0]).toContain('<img');
  });

  it.each([
    ['codex' as const, 'codex resume abcdef12-0000-0000-0000-000000000000'],
    ['claude' as const, 'claude --resume abcdef12-0000-0000-0000-000000000000'],
    ['gemini' as const, undefined],
  ])('exposes the session ID and the %s resume command', (platform, resumeCommand) => {
    const sessionId = 'abcdef12-0000-0000-0000-000000000000';
    const model = toViewModel({
      warnings: [],
      insights: [
        {
          path: `/private/${sessionId}.jsonl`,
          fileName: `${sessionId}.jsonl`,
          lastModifiedMs: 0,
          sizeBytes: 1,
          sessionId,
          workingDirectory: '/workspace',
          matchedSkillNames: [],
          recordedSkillNames: [],
          efficiencySummary: { searchCount: 0, warnings: [] },
          warnings: [],
        },
      ],
      platform,
      platformName: platform,
    });
    expect(model.runs[0]?.sessionId).toBe(sessionId);
    expect(model.runs[0]?.shortSessionId).toBe('abcdef12');
    expect(model.runs[0]?.resumeCommand).toBe(resumeCommand);
  });

  it('omits session identity when the transcript records none', () => {
    const model = toViewModel({
      warnings: [],
      insights: [
        {
          path: '/private/session.jsonl',
          fileName: 'session.jsonl',
          lastModifiedMs: 0,
          sizeBytes: 1,
          matchedSkillNames: [],
          recordedSkillNames: [],
          efficiencySummary: { searchCount: 0, warnings: [] },
          warnings: [],
        },
      ],
      platform: 'codex',
      platformName: 'Codex',
    });
    expect(model.runs[0]?.sessionId).toBeUndefined();
    expect(model.runs[0]?.resumeCommand).toBeUndefined();
  });

  it('renders the empty project state', () => {
    expect(
      toViewModel({ warnings: [], insights: [], platform: 'codex', platformName: 'Codex' })
        .emptyMessage,
    ).toBe('No Codex sessions were found for this project.');
  });
});
