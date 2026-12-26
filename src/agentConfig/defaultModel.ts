import path from 'node:path';
import { setJsonModel, setTomlModel } from './configEdits';
import { fingerprintOf, readBytes } from './fingerprint';
import type { AgentHomes, AgentKind, ConfigScope } from './models';
import type { SafeConfigurationWriter } from './safeConfigurationWriter';
import { applyPlannedChanges } from './safetyPolicy';
import { promises as fs } from 'node:fs';

export interface DefaultModelPlan {
  readonly agent: AgentKind;
  readonly target: string;
  readonly setting: string;
  readonly value: string;
  readonly before: string;
  readonly after: string;
  readonly fingerprint: string;
}

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/;

const modelTarget = (
  agent: AgentKind,
  scope: ConfigScope,
  homes: AgentHomes,
  projectRoot: string | undefined,
): string => {
  if (scope === 'project' && !projectRoot) throw new Error('Open a project or choose user scope.');
  const project = scope === 'project' ? (projectRoot as string) : undefined;
  switch (agent) {
    case 'codex':
      return project
        ? path.join(project, '.codex', 'config.toml')
        : path.join(homes.codexHome, 'config.toml');
    case 'claude':
      return project
        ? path.join(project, '.claude', 'settings.local.json')
        : path.join(homes.claudeHome, 'settings.json');
    case 'gemini':
      return project
        ? path.join(project, '.gemini', 'settings.json')
        : path.join(homes.geminiHome, 'settings.json');
  }
};

/** Plans a static default model in each agent's own settings file. */
export const planDefaultModel = async (input: {
  readonly agents: readonly AgentKind[];
  readonly value: string;
  readonly projectRoot?: string;
  readonly scope: ConfigScope;
  readonly homes: AgentHomes;
}): Promise<readonly DefaultModelPlan[]> => {
  const value = input.value.trim();
  if (!value) throw new Error('Enter a default model identifier.');
  if (value.length > 120 || CONTROL.test(value)) {
    throw new Error('The model identifier contains unsupported characters.');
  }
  return Promise.all(
    input.agents.map(async (agent) => {
      const target = modelTarget(agent, input.scope, input.homes, input.projectRoot);
      if ((await fs.lstat(target).catch(() => undefined))?.isSymbolicLink()) {
        throw new Error('SkillOps will not manage a symbolic-link configuration file.');
      }
      const original = await readBytes(target);
      const before = original?.toString('utf8') ?? '';
      const after =
        agent === 'codex'
          ? setTomlModel(before, value)
          : setJsonModel(before, value, agent === 'gemini');
      return {
        agent,
        target,
        setting: agent === 'gemini' ? 'model.name' : 'model',
        value,
        before,
        after,
        fingerprint: fingerprintOf(original),
      };
    }),
  );
};

export const applyDefaultModel = (
  writer: SafeConfigurationWriter,
  plans: readonly DefaultModelPlan[],
): Promise<void> =>
  applyPlannedChanges(
    writer,
    plans.map((plan) => ({
      target: plan.target,
      fingerprint: plan.fingerprint,
      update: () => plan.after,
    })),
  );
