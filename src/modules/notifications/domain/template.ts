/** Replaces {{placeholders}} with values. Unknown or empty placeholders become an empty string. */
export function renderTemplate(template: string, data: Record<string, any>): string {
  return template
    .replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (_m, path: string) => {
      const value = path
        .split('.')
        .reduce((acc: any, k: string) => (acc != null && typeof acc === 'object' && Object.prototype.hasOwnProperty.call(acc, k) ? acc[k] : undefined), data);
      return value === undefined || value === null ? '' : String(value);
    })
    .replace(/[ \t]+\n/g, '\n')
    .replace(/ {2,}/g, ' ')
    .trim();
}
