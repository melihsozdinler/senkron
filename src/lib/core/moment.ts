/** A date and time the way the reader's language writes it, such as "14 Dec 2026, 22:41". */
export function formatMoment(time: number, language: string): string {
  const options: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' };
  try {
    return new Intl.DateTimeFormat(language, options).format(time);
  } catch {
    return new Intl.DateTimeFormat('en', options).format(time);
  }
}
