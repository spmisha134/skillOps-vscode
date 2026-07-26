import { CODEX_EVENTS } from '../constants';
import type { RawEvent } from '../models/codexEvent';
import { asObject } from '../parser/jsonlParser';

const RECORDED_SKILL_PATTERNS = [
  /<name>\s*([a-z0-9][a-z0-9._-]*)\s*<\/name>/gi,
  /(?:\.agents|agents)\/skills\/([a-z0-9][a-z0-9._-]*)\/SKILL\.md/gi,
] as const;

const distinctCaseInsensitive = (values: readonly string[]): string[] =>
  values.filter(
    (value, index) =>
      values.findIndex((candidate) => candidate.toLowerCase() === value.toLowerCase()) === index,
  );

const containsSkillEnvelope = (rawText: string): boolean =>
  rawText.includes(`"role":"${CODEX_EVENTS.userRole}"`) &&
  rawText.includes(CODEX_EVENTS.skillStart) &&
  rawText.includes(CODEX_EVENTS.skillEnd);

export const recordedSkillNames = (events: readonly RawEvent[]): string[] => {
  const recordedText = events
    .map(({ rawText }) => rawText)
    .filter(containsSkillEnvelope)
    .join('\n');

  return distinctCaseInsensitive(
    RECORDED_SKILL_PATTERNS.flatMap((pattern) =>
      Array.from(recordedText.matchAll(pattern), (match) => match[1]).filter(
        (name): name is string => name !== undefined,
      ),
    ),
  );
};

const isUserAuthored = (event: RawEvent): boolean => {
  const payload = asObject(event.payload?.payload);
  return payload?.role === CODEX_EVENTS.userRole || payload?.type === CODEX_EVENTS.userMessage;
};

const skillReferences = (name: string): readonly string[] => [
  `.agents/skills/${name}`,
  `agents/skills/${name}`,
  `<name>${name}</name>`,
  `<name> ${name} </name>`,
  `skill: ${name}`,
  `name: ${name}`,
  `"name":"${name}"`,
  `"name": "${name}"`,
  `\`${name}\``,
  `"${name}"`,
];

export const matchSkills = (events: readonly RawEvent[], skills: readonly string[]): string[] => {
  if (!events.length || !skills.length) return [];

  const recorded = recordedSkillNames(events);
  if (recorded.length) {
    return skills.filter((skill) =>
      recorded.some((name) => name.toLowerCase() === skill.toLowerCase()),
    );
  }

  const userText = events
    .filter(isUserAuthored)
    .map(({ rawText }) => rawText.toLowerCase())
    .join('\n');
  return skills.filter((skill) =>
    skillReferences(skill.toLowerCase()).some((reference) => userText.includes(reference)),
  );
};

const userMessage = (event: RawEvent): string | undefined => {
  const payload = asObject(event.payload?.payload);
  const message = payload?.type === CODEX_EVENTS.userMessage ? payload.message : undefined;
  return typeof message === 'string' && message.trim() ? message.trim() : undefined;
};

const lastDefined = <T>(values: readonly T[], mapper: (value: T) => string | undefined) =>
  values.reduceRight<string | undefined>((found, value) => found ?? mapper(value), undefined);

export const invocationCommand = (events: readonly RawEvent[]): string | undefined => {
  const skillEventIndex = events.findIndex(({ rawText }) => containsSkillEnvelope(rawText));
  return skillEventIndex < 0
    ? events.map(userMessage).find((message): message is string => message !== undefined)
    : lastDefined(events.slice(0, skillEventIndex), userMessage);
};
