export interface SkillPlanTarget {
  createDirectory(relativePath: string): Promise<void>;
  writeFile(relativePath: string, content: string): Promise<void>;
}
