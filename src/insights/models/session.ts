export interface SessionFile {
  readonly path: string;
  readonly fileName: string;
  readonly lastModifiedMs: number;
  readonly sizeBytes: number;
}
