export interface RawEvent {
  readonly lineNumber: number;
  readonly timestamp?: string;
  readonly type?: string;
  readonly payload?: Record<string, unknown>;
  readonly rawText: string;
  readonly parseError?: string;
}

export interface ParseResult {
  readonly events: readonly RawEvent[];
  readonly warnings: readonly string[];
}
