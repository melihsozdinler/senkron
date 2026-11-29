export function isMacPlatform(platform: string): boolean {
  return /Mac|iPhone|iPad/i.test(platform);
}

/** Formats a shortcut such as "Mod+Shift+O" for the current platform. */
export function shortcutLabel(shortcut: string, mac: boolean): string {
  // `Plus` stands for the + key, which is also what separates the keys.
  const keys = shortcut.split('+').map((key) => (key === 'Plus' ? '+' : key));
  if (!mac) return keys.map((key) => (key === 'Mod' ? 'Ctrl' : key)).join('+');
  const symbols: Record<string, string> = { Mod: '⌘', Shift: '⇧', Alt: '⌥' };
  return keys.map((key) => symbols[key] ?? key).join('');
}

/** True when the platform's main modifier (Cmd on macOS, Ctrl elsewhere) is held alone. */
export function hasModifier(
  event: { metaKey: boolean; ctrlKey: boolean; altKey: boolean },
  mac: boolean
): boolean {
  if (event.altKey) return false;
  return mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
}
