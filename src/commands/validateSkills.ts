import path from 'node:path';
import type { DiagnosticCollection, Disposable, QuickPickItem, Uri } from 'vscode';
import {
  Diagnostic,
  DiagnosticSeverity,
  Range,
  Uri as VscodeUri,
  commands,
  languages,
  window,
} from 'vscode';
import type { Command } from '../constants.commands';
import { platformSkillsRoot } from '../skills/copy/skillPaths';
import { SKILL_PLATFORMS, type SkillPlatform } from '../skills/models/skill';
import { VALIDATION_PATHS } from '../skills/validation/constants';
import type { SkillValidationResult } from '../skills/validation/models';
import {
  enclosingSkill,
  skillDirectories,
  validateSkill,
} from '../skills/validation/skillValidator';
import {
  type ValidationSummary,
  noSkillsMessage,
  summarizeValidation,
} from '../skills/validation/validationSummary';
import { selectWorkspaceFolder } from '../system/selectWorkspaceFolder';

interface SkillItem extends QuickPickItem {
  readonly directory: string;
}

const SHOW_PROBLEMS = 'Show Problems';

/** Validates skills and reports them in a summary and the Problems panel. */
export class SkillValidationReporter implements Disposable {
  private readonly diagnostics: DiagnosticCollection =
    languages.createDiagnosticCollection('skillops');

  /** Validates and updates the Problems panel; the caller decides how to show the summary. */
  async check(
    projectRoot: string,
    platform: SkillPlatform,
    directories: readonly string[],
    afterCreate = false,
  ): Promise<ValidationSummary> {
    const results = await Promise.all(
      directories.map((skillDirectory) => validateSkill({ projectRoot, skillDirectory, platform })),
    );
    this.publishDiagnostics(results);
    return summarizeValidation(platform, results, afterCreate);
  }

  async validate(
    projectRoot: string,
    platform: SkillPlatform,
    directories: readonly string[],
  ): Promise<void> {
    const summary = await this.check(projectRoot, platform, directories);
    const show =
      summary.severity === 'error'
        ? window.showErrorMessage
        : summary.severity === 'warning'
          ? window.showWarningMessage
          : window.showInformationMessage;
    if (summary.detail === undefined) {
      void show(summary.message);
    } else {
      void show(summary.message, { modal: true, detail: summary.detail }, SHOW_PROBLEMS).then(
        (action) => {
          if (action === SHOW_PROBLEMS)
            void commands.executeCommand('workbench.actions.view.problems');
        },
      );
    }
  }

  dispose(): void {
    this.diagnostics.dispose();
  }

  /** Folder-level issues are shown on the skill's SKILL.md, the file a person opens. */
  private publishDiagnostics(results: readonly SkillValidationResult[]): void {
    results.forEach((result) => {
      const byFile = new Map<string, Diagnostic[]>();
      result.issues.forEach((issue) => {
        const file =
          issue.filePath && path.extname(issue.filePath)
            ? issue.filePath
            : path.join(result.skillDirectory, VALIDATION_PATHS.skillMd);
        const diagnostic = new Diagnostic(
          new Range(0, 0, 0, 0),
          issue.message,
          issue.severity === 'error' ? DiagnosticSeverity.Error : DiagnosticSeverity.Warning,
        );
        diagnostic.source = 'SkillOps';
        byFile.set(file, [...(byFile.get(file) ?? []), diagnostic]);
      });
      // Clear earlier results for this skill before adding the new ones.
      this.diagnostics.forEach((uri) => {
        if (uri.fsPath.startsWith(result.skillDirectory + path.sep)) this.diagnostics.delete(uri);
      });
      byFile.forEach((diagnostics, file) =>
        this.diagnostics.set(VscodeUri.file(file), diagnostics),
      );
    });
  }
}

export class ValidateSkillsCommand {
  constructor(
    private readonly command: Command,
    private readonly platform: SkillPlatform,
    private readonly reporter: SkillValidationReporter,
  ) {}

  register(): Disposable {
    return commands.registerCommand(this.command, (resource?: Uri) => this.execute(resource));
  }

  async execute(resource?: Uri): Promise<void> {
    const workspace = await selectWorkspaceFolder(resource);
    if (workspace == null) return;
    const projectRoot = workspace.uri.fsPath;
    const name = SKILL_PLATFORMS[this.platform].displayName;

    const directories = await skillDirectories(projectRoot, this.platform);
    if (!directories.length) {
      void window.showInformationMessage(
        noSkillsMessage(this.platform, platformSkillsRoot(projectRoot, this.platform), projectRoot),
      );
      return;
    }

    const preselected =
      resource == null ? undefined : enclosingSkill(projectRoot, this.platform, resource.fsPath);
    const items: SkillItem[] = directories.map((directory) => ({
      label: path.basename(directory),
      description: path.relative(projectRoot, directory).split(path.sep).join('/'),
      directory,
      picked: directory === preselected,
    }));
    const selected = await window.showQuickPick(items, {
      title: `Validate ${name} Skills`,
      placeHolder: 'Choose the skills to validate; tick the box at the top to select all',
      canPickMany: true,
    });
    if (!selected?.length) return;

    await this.reporter.validate(
      projectRoot,
      this.platform,
      selected.map((item) => item.directory),
    );
  }
}
