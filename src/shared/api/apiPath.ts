/**
 * Tagged template for API request paths that encodes every interpolated
 * parameter as a URI component, preventing path traversal and query injection.
 */
export const apiPath = (
  strings: TemplateStringsArray,
  ...values: Array<string | number>
): string =>
  strings.reduce((result, segment, index) => {
    const value = values[index];
    return value === undefined
      ? `${result}${segment}`
      : `${result}${segment}${encodeURIComponent(value)}`;
  }, "");
