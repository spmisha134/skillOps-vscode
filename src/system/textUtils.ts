export const distinctCaseInsensitive = (values: readonly string[]): string[] =>
  values.filter(
    (value, index) =>
      values.findIndex((candidate) => candidate.toLowerCase() === value.toLowerCase()) === index,
  );
