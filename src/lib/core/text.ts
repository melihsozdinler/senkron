/**
 * Lower-cases text for matching, treating the Turkish dotted and dotless
 * i like a plain "i" so "İstanbul", "ISTANBUL" and "istanbul" all match.
 * The result always has the same length as the input.
 */
export function foldCase(text: string): string {
  let result = '';
  for (const char of text) {
    if (char === 'İ' || char === 'ı' || char === 'I') result += 'i';
    else {
      const lower = char.toLowerCase();
      // A few characters lower-case to more than one; keep the original then.
      result += lower.length === char.length ? lower : char;
    }
  }
  return result;
}
