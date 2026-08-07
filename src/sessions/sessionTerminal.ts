import { promises as fs } from 'node:fs';
import path from 'node:path';
import * as vscode from 'vscode';
import type { SessionResumeTarget } from './models';

/**
 * The recorded directory is used only when it still exists; otherwise the
 * workspace root is a safe fallback.
 */
export const resolveWorkingDirectory = async (
  target: SessionResumeTarget | undefined,
  projectRoot: string,
): Promise<string> => {
  const recorded = target?.workingDirectory;
  if (!recorded) return path.resolve(projectRoot);
  const stat = await fs.stat(recorded).catch(() => undefined);
  return stat?.isDirectory() ? path.resolve(recorded) : path.resolve(projectRoot);
};

/** Opens a new terminal in the resolved directory and submits the command. */
export const launchSessionTerminal = (name: string, cwd: string, command: string): void => {
  const terminal = vscode.window.createTerminal({ name, cwd });
  terminal.show(false);
  terminal.sendText(command, true);
};
