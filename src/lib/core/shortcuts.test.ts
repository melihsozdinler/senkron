import { describe, expect, it } from 'vitest';
import { hasModifier, isMacPlatform, shortcutLabel } from './shortcuts';

describe('isMacPlatform', () => {
  it.each(['MacIntel', 'macOS', 'iPhone'])('accepts %s', (p) => expect(isMacPlatform(p)).toBe(true));
  it.each(['Win32', 'Linux x86_64', ''])('rejects %s', (p) => expect(isMacPlatform(p)).toBe(false));
});

describe('shortcutLabel', () => {
  it('uses symbols on macOS and words elsewhere', () => {
    expect(shortcutLabel('Mod+Shift+O', true)).toBe('⌘⇧O');
    expect(shortcutLabel('Mod+Alt+\\', true)).toBe('⌘⌥\\');
    expect(shortcutLabel('Mod+Shift+O', false)).toBe('Ctrl+Shift+O');
  });
});

describe('hasModifier', () => {
  const event = (keys: Partial<{ metaKey: boolean; ctrlKey: boolean; altKey: boolean }>) => ({
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    ...keys
  });

  it('wants Cmd on macOS and Ctrl elsewhere', () => {
    expect(hasModifier(event({ metaKey: true }), true)).toBe(true);
    expect(hasModifier(event({ ctrlKey: true }), true)).toBe(false);
    expect(hasModifier(event({ ctrlKey: true }), false)).toBe(true);
    expect(hasModifier(event({ metaKey: true }), false)).toBe(false);
  });

  it('rejects no modifier, both modifiers, or Alt', () => {
    expect(hasModifier(event({}), true)).toBe(false);
    expect(hasModifier(event({ metaKey: true, ctrlKey: true }), true)).toBe(false);
    expect(hasModifier(event({ metaKey: true, altKey: true }), true)).toBe(false);
  });
});

describe('the plus key', () => {
  it('is written as a plus sign', () => {
    expect(shortcutLabel('Mod+Plus', true)).toBe('⌘+');
    expect(shortcutLabel('Mod+Plus', false)).toBe('Ctrl++');
  });
});
