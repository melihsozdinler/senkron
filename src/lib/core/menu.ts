/** One thing the app menu can do. */
export interface MenuItem {
  id: string;
  label: string;
  /** The keys that do the same, such as "Mod+Shift+S". */
  keys?: string;
  /** Those keys, already formatted for the system. */
  shortcut?: string;
  /** A detail such as the folder of a recent document. */
  hint?: string;
  disabled?: boolean;
  run: () => unknown;
}

export interface MenuSection {
  id: string;
  /** A heading above the items; a plain separator without one. */
  title?: string;
  items: MenuItem[];
}

/**
 * An entry of a menu in the system's menu bar: an item, a separator (no id),
 * or a submenu (with items of its own).
 */
export interface NativeEntry {
  id: string;
  label: string;
  /** The keys that choose it, as the system's menus name them. */
  keys: string | null;
  enabled: boolean;
  items: NativeEntry[];
}

/** One menu of the system's menu bar. */
export interface NativeMenu {
  id: NativeMenuId;
  title: string;
  items: NativeEntry[];
}

export const NATIVE_MENUS = ['file', 'edit', 'view', 'help'] as const;
export type NativeMenuId = (typeof NATIVE_MENUS)[number];

/** Which menu of the menu bar each section of the app menu goes to. */
const HOME: Record<string, NativeMenuId> = { copy: 'edit', view: 'view', help: 'help' };

const SEPARATOR: NativeEntry = { id: '', label: '', keys: null, enabled: false, items: [] };

/** A shortcut such as "Mod+Plus" the way a system menu wants it: "CmdOrCtrl+=". */
export function accelerator(shortcut: string): string {
  const names: Record<string, string> = { Mod: 'CmdOrCtrl', Plus: '=' };
  return shortcut
    .split('+')
    .map((key) => names[key] ?? key)
    .join('+');
}

function entry(item: MenuItem): NativeEntry {
  return {
    id: item.id,
    label: item.label,
    keys: item.keys ? accelerator(item.keys) : null,
    enabled: !item.disabled,
    items: []
  };
}

/**
 * The app menu laid out for the system's menu bar. Sections become runs of
 * items with separators between them; a section with a title becomes a
 * submenu. Every menu is there, even when the app has nothing to put in it:
 * the system adds its own items to some.
 */
export function nativeMenus(
  sections: MenuSection[],
  titles: Record<NativeMenuId, string>
): NativeMenu[] {
  const menus = NATIVE_MENUS.map((id): NativeMenu => ({ id, title: titles[id], items: [] }));
  for (const section of sections) {
    if (section.items.length === 0) continue;
    const { items } = menus.find((menu) => menu.id === (HOME[section.id] ?? 'file'))!;
    if (items.length > 0) items.push(SEPARATOR);
    if (section.title === undefined) items.push(...section.items.map(entry));
    else items.push({ ...SEPARATOR, label: section.title, items: section.items.map(entry) });
  }
  return menus;
}

/** The item with that id, wherever it is. */
export function findMenuItem(sections: MenuSection[], id: string): MenuItem | undefined {
  return sections.flatMap((section) => section.items).find((item) => item.id === id);
}

/**
 * How long after a shortcut was handled in the window a menu item with keys is
 * taken to be the same key press, arriving a second time through the menu bar.
 */
export const MENU_ECHO_MS = 300;

/** Whether a choice from the menu bar should run, given when a shortcut last ran. */
export function runsFromMenuBar(item: MenuItem, now: number, lastShortcut: number): boolean {
  if (item.disabled) return false;
  return item.keys === undefined || now - lastShortcut > MENU_ECHO_MS;
}
