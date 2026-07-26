export type SkillGenerationEntry =
  | { readonly kind: 'directory'; readonly relativePath: string }
  | { readonly kind: 'file'; readonly relativePath: string; readonly content: string };

export interface SkillGenerationPlan {
  readonly normalizedName: string;
  readonly skillRelativePath: string;
  readonly entries: readonly SkillGenerationEntry[];
}
