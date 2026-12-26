import os from 'node:os';
import path from 'node:path';
import type { QuickPickItem } from 'vscode';
import { Uri, window } from 'vscode';
import { applyDefaultModel, planDefaultModel } from './defaultModel';
import { AGENTS, SCOPE_LABELS, type AgentHomes, type AgentKind, type ConfigScope } from './models';
import {
  applyPromptReductions,
  planPromptReduction,
  validateRoutineCommand,
} from './promptReduction';
import type { SafeConfigurationWriter } from './safeConfigurationWriter';
import {
  SAFETY_POLICIES,
  applySafetyPolicies,
  compileSafetyPolicy,
  supportedScopes,
  type SafetyPolicy,
} from './safetyPolicy';

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const displayPath = (value: string) => {
  const home = os.homedir();
  return value === home || value.startsWith(home + path.sep)
    ? `~${value.slice(home.length)}`
    : value;
};
const ALL_AGENTS = Object.keys(AGENTS) as AgentKind[];

const pickScope = async (
  scopes: readonly ConfigScope[],
  title: string,
): Promise<ConfigScope | undefined> => {
  if (scopes.length <= 1) return scopes[0];
  const picked = await window.showQuickPick(
    scopes.map((scope) => ({ label: SCOPE_LABELS[scope], scope })),
    { title, placeHolder: 'Scope' },
  );
  return picked?.scope;
};

const pickAgents = async (title: string): Promise<AgentKind[] | undefined> => {
  const picked = await window.showQuickPick(
    ALL_AGENTS.map((agent) => ({ label: AGENTS[agent].displayName, picked: true, agent })),
    { title, canPickMany: true, placeHolder: 'Apply to' },
  );
  if (picked === undefined) return undefined;
  if (!picked.length) {
    void window.showInformationMessage('Select at least one agent.');
    return undefined;
  }
  return picked.map((item) => item.agent);
};

/** Safety Rules…: choose a rule, review the exact native change, then apply it. */
export const runSafetyRuleWorkflow = async (
  agent: AgentKind,
  projectRoot: string | undefined,
  homes: AgentHomes,
  writer: SafeConfigurationWriter,
): Promise<boolean> => {
  const name = AGENTS[agent].displayName;
  const title = `${name} Safety Rules`;
  const hasProject = projectRoot !== undefined;
  const rules = (Object.keys(SAFETY_POLICIES) as SafetyPolicy[]).filter(
    (policy) => supportedScopes(agent, policy, hasProject).length > 0,
  );
  const rule = await window.showQuickPick<QuickPickItem & { policy: SafetyPolicy }>(
    rules.map((policy) => ({
      label: SAFETY_POLICIES[policy].title,
      detail: SAFETY_POLICIES[policy].explanation,
      policy,
    })),
    { title, placeHolder: 'Rule' },
  );
  if (!rule) return false;
  const definition = SAFETY_POLICIES[rule.policy];
  const scope = await pickScope(supportedScopes(agent, rule.policy, hasProject), title);
  if (!scope) return false;

  let values: string[] = [];
  if (definition.needsPath) {
    const directories = rule.policy === 'protectedDirectories';
    const chosen = await window.showOpenDialog({
      title: definition.title,
      defaultUri: projectRoot ? Uri.file(projectRoot) : undefined,
      canSelectMany: true,
      canSelectFiles: !directories,
      canSelectFolders: directories,
      openLabel: 'Protect',
    });
    if (!chosen?.length) return false;
    values = chosen.map((uri) => uri.fsPath);
  }
  if (definition.needsCommand) {
    const command = await window.showInputBox({
      title,
      prompt: 'Command prefix',
      placeHolder: 'npm publish',
      validateInput: (value) => (value.trim() ? undefined : 'Enter the command prefix to block.'),
    });
    if (command === undefined) return false;
    values = [command.trim()];
  }

  let plan;
  try {
    plan = await compileSafetyPolicy({
      agent,
      policy: rule.policy,
      projectRoot,
      scope,
      values,
      homes,
    });
  } catch (error) {
    void window.showErrorMessage(errorText(error));
    return false;
  }
  if (!plan.enforced || !plan.target) {
    void window.showWarningMessage(plan.boundary);
    return false;
  }
  const summary = [
    `Rule: ${definition.title}`,
    `Scope: ${SCOPE_LABELS[plan.scope]}`,
    ...(plan.paths.length ? [`Paths: ${plan.paths.join(', ')}`] : []),
    ...(plan.commandPrefixes.length
      ? [`Command prefixes: ${plan.commandPrefixes.join(', ')}`]
      : []),
    `Coverage: ${plan.boundary}`,
    `Activation: ${plan.requiresNewSession ? 'Next session' : 'Permission settings reload automatically'}`,
  ].join('\n');
  const native = `${displayPath(plan.target)}\n\n${plan.nativeEntries.join('\n\n')}`;
  let choice = await window.showInformationMessage(
    `Review ${name} Safety Rule`,
    { modal: true, detail: summary },
    'Apply Rule',
    'Show Native Details',
  );
  if (choice === 'Show Native Details') {
    choice = await window.showInformationMessage(
      `Review ${name} Safety Rule`,
      { modal: true, detail: `${summary}\n\n${native}` },
      'Apply Rule',
    );
  }
  if (choice !== 'Apply Rule') return false;
  try {
    await applySafetyPolicies(writer, [plan]);
    const activation = plan.requiresNewSession
      ? 'Start a new session to load it.'
      : 'Claude Code reloads its permission settings.';
    void window.showInformationMessage(`${name} safety rule saved. ${activation}`);
    return true;
  } catch (error) {
    void window.showErrorMessage(`Could not save the safety rule: ${errorText(error)}`);
    return false;
  }
};

/** Reduce Approval Prompts Safely: allow one routine read-only or build command. */
export const runPromptReductionWorkflow = async (
  projectRoot: string | undefined,
  homes: AgentHomes,
  writer: SafeConfigurationWriter,
): Promise<boolean> => {
  const title = 'Reduce Approval Prompts Safely';
  const command = await window.showInputBox({
    title,
    prompt:
      'Exact routine command. Push, destructive Git, shell operators, network tools, and wildcards are refused.',
    value: 'git status',
    validateInput: (value) => {
      try {
        validateRoutineCommand(value);
        return undefined;
      } catch (error) {
        return errorText(error);
      }
    },
  });
  if (command === undefined) return false;
  const agents = await pickAgents(title);
  if (!agents) return false;
  const scope = await pickScope(projectRoot ? ['project', 'user'] : ['user'], title);
  if (!scope) return false;
  let plans;
  try {
    plans = await Promise.all(
      agents.map((agent) => planPromptReduction({ agent, command, projectRoot, scope, homes })),
    );
  } catch (error) {
    void window.showErrorMessage(errorText(error));
    return false;
  }
  if (!plans.some((plan) => plan.enforced)) {
    void window.showInformationMessage('No Safe Mapping Available', {
      modal: true,
      detail: plans
        .map((plan) => `${AGENTS[plan.agent].displayName}: ${plan.limitation}`)
        .join('\n'),
    });
    return false;
  }
  const review = [
    ...plans.flatMap((plan) => [
      `${AGENTS[plan.agent].displayName}: ${plan.enforced ? 'Enforced' : 'Unsupported'}`,
      `Target: ${plan.target ? displayPath(plan.target) : 'No safe target'}`,
      ...(plan.nativeEntry ? [`Add: ${plan.nativeEntry}`] : []),
      `Matches: '${plan.command}' and provider-matched arguments after that prefix.`,
      'Does not match: a different command or sibling subcommand.',
      plan.limitation,
      '',
    ]),
    'Only the reviewed command prefix is allowed. Push, destructive Git, sensitive files, external writes, and network access are unchanged.',
  ].join('\n');
  const choice = await window.showInformationMessage(
    'Confirm Native Configuration Change',
    { modal: true, detail: review },
    'Apply',
  );
  if (choice !== 'Apply') return false;
  try {
    await applyPromptReductions(writer, plans);
    void window.showInformationMessage(
      plans.some((plan) => plan.enforced && plan.requiresNewSession)
        ? 'Codex/Gemini changes need a new session or restart; Claude permission settings reload automatically.'
        : 'Claude permission settings reload automatically.',
    );
    return true;
  } catch (error) {
    void window.showErrorMessage(`No further changes were applied: ${errorText(error)}`);
    return false;
  }
};

const settingLine = (source: string, key: string) =>
  source.split('\n').find((line) => line.includes(key));

/** Change Default Model: set a static default in each agent's native settings. */
export const runDefaultModelWorkflow = async (
  projectRoot: string | undefined,
  homes: AgentHomes,
  writer: SafeConfigurationWriter,
): Promise<boolean> => {
  const title = 'Change Default Model';
  const value = await window.showInputBox({
    title,
    prompt: 'Default model identifier',
    validateInput: (input) => (input.trim() ? undefined : 'Enter a default model identifier.'),
  });
  if (value === undefined) return false;
  const agents = await pickAgents(title);
  if (!agents) return false;
  const scope = await pickScope(projectRoot ? ['project', 'user'] : ['user'], title);
  if (!scope) return false;
  let plans;
  try {
    plans = await planDefaultModel({ agents, value, projectRoot, scope, homes });
  } catch (error) {
    void window.showErrorMessage(`Setting could not be planned: ${errorText(error)}`);
    return false;
  }
  const review = [
    ...plans.flatMap((plan) => {
      const key = plan.setting.split('.').pop() ?? plan.setting;
      return [
        `${AGENTS[plan.agent].displayName}: ${plan.setting} = '${plan.value}'`,
        `Target: ${displayPath(plan.target)}`,
        `Before: ${settingLine(plan.before, key)?.trim() ?? '(unset)'}`,
        `After: ${settingLine(plan.after, key)?.trim() ?? 'updated native setting'}`,
        'Static default only; CLI flags, environment variables, or managed policy can override it.',
        '',
      ];
    }),
    'Changes are saved after confirmation and apply to newly opened sessions.',
  ].join('\n');
  const choice = await window.showInformationMessage(
    'Review Default Model',
    { modal: true, detail: review },
    'Apply',
  );
  if (choice !== 'Apply') return false;
  try {
    await applyDefaultModel(writer, plans);
    void window.showInformationMessage(
      'Default model values were saved. They apply to new sessions unless an environment variable or CLI option overrides them.',
    );
    return true;
  } catch (error) {
    void window.showErrorMessage(`No setting changes were applied: ${errorText(error)}`);
    return false;
  }
};

/** Revert Last SkillOps Change, only while every file still has the bytes SkillOps wrote. */
export const runRevertWorkflow = async (writer: SafeConfigurationWriter): Promise<boolean> => {
  const [change] = await writer.revertibleOperations();
  if (!change) {
    void window.showInformationMessage(
      'There are no SkillOps-managed configuration changes available to revert.',
    );
    return false;
  }
  const choice = await window.showWarningMessage(
    'Revert SkillOps Change',
    {
      modal: true,
      detail: `Restore the previous bytes for:\n${change.targets.map(displayPath).join('\n')}\n\nSkillOps will stop if any file changed after its managed update.`,
    },
    'Revert',
  );
  if (choice !== 'Revert') return false;
  try {
    await writer.revert(change);
    void window.showInformationMessage(
      'Restored the previous configuration. Start a new agent session if the setting was already loaded.',
    );
    return true;
  } catch (error) {
    void window.showErrorMessage(`Could not revert the configuration: ${errorText(error)}`);
    return false;
  }
};
