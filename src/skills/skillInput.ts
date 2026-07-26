import * as vscode from 'vscode';
import { SKILL_PATHS } from './generation/constants';
import { normalizeSkillName } from './generation/skillGenerator';
import type { SkillDefinition } from './models/skill';
import { INPUT_MESSAGES, SKILL_INPUT } from './inputConstants';

interface FolderOption extends vscode.QuickPickItem {
  readonly key: typeof SKILL_INPUT.scriptsKey | typeof SKILL_INPUT.assetsKey;
}

const OPTIONAL_FOLDERS: readonly FolderOption[] = [
  {
    label: `$(check) ${SKILL_PATHS.scriptsDirectory}`,
    description: 'Create the scripts folder',
    picked: true,
    key: SKILL_INPUT.scriptsKey,
  },
  {
    label: `$(check) ${SKILL_PATHS.assetsDirectory}`,
    description: 'Create the assets folder',
    picked: true,
    key: SKILL_INPUT.assetsKey,
  },
];

function validateName(value: string): string | undefined {
  if (!value.trim()) return INPUT_MESSAGES.nameRequired;
  try {
    normalizeSkillName(value);
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : INPUT_MESSAGES.invalidName;
  }
}

export async function collectSkillDefinition(): Promise<SkillDefinition | undefined> {
  const name = await vscode.window.showInputBox({
    title: SKILL_INPUT.title,
    prompt: SKILL_INPUT.namePrompt,
    validateInput: validateName,
  });
  if (name === undefined) return undefined;

  const description = await vscode.window.showInputBox({
    title: SKILL_INPUT.title,
    prompt: SKILL_INPUT.descriptionPrompt,
    validateInput: (value) => (value.trim() ? undefined : INPUT_MESSAGES.descriptionRequired),
  });
  if (description === undefined) return undefined;

  const folders = await vscode.window.showQuickPick<FolderOption>([...OPTIONAL_FOLDERS], {
    title: SKILL_INPUT.optionalFoldersTitle,
    canPickMany: true,
  });
  if (folders === undefined) return undefined;

  return {
    name: name.trim(),
    description: description.trim(),
    createScriptsDirectory: folders.some((item) => item.key === SKILL_INPUT.scriptsKey),
    createAssetsDirectory: folders.some((item) => item.key === SKILL_INPUT.assetsKey),
  };
}
