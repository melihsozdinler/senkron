import { describe, expect, it } from 'vitest';
import {
  accelerator,
  findMenuItem,
  MENU_ECHO_MS,
  nativeMenus,
  runsFromMenuBar,
  type MenuSection
} from './menu';

const run = () => undefined;
const titles = { file: 'File', edit: 'Edit', view: 'View', help: 'Help' };

const sections: MenuSection[] = [
  { id: 'file', items: [{ id: 'new', label: 'New', keys: 'Mod+N', shortcut: '⌘N', run }] },
  { id: 'recent', title: 'Recent', items: [{ id: 'recent:/a.md', label: 'a.md', hint: '/', run }] },
  { id: 'empty', items: [] },
  { id: 'save', items: [{ id: 'save', label: 'Save', keys: 'Mod+S', disabled: true, run }] },
  { id: 'copy', items: [{ id: 'copy-source', label: 'Copy source', run }] },
  { id: 'view', items: [{ id: 'zoom-in', label: 'Zoom in', keys: 'Mod+Plus', run }] }
];

describe('accelerator', () => {
  it('names the keys the way a system menu does', () => {
    expect(accelerator('Mod+N')).toBe('CmdOrCtrl+N');
    expect(accelerator('Mod+Shift+S')).toBe('CmdOrCtrl+Shift+S');
    expect(accelerator('Mod+Plus')).toBe('CmdOrCtrl+=');
    expect(accelerator('Mod+-')).toBe('CmdOrCtrl+-');
    expect(accelerator('Mod+\\')).toBe('CmdOrCtrl+\\');
  });
});

describe('nativeMenus', () => {
  const menus = nativeMenus(sections, titles);
  const separator = { id: '', label: '', keys: null, enabled: false, items: [] };

  it('always has the four menus, titled, in order', () => {
    expect(menus.map((menu) => [menu.id, menu.title])).toEqual([
      ['file', 'File'],
      ['edit', 'Edit'],
      ['view', 'View'],
      ['help', 'Help']
    ]);
    expect(menus[3].items).toEqual([]);
    expect(nativeMenus([], titles).every((menu) => menu.items.length === 0)).toBe(true);
  });

  it('separates sections, skips empty ones and makes a submenu of a titled one', () => {
    expect(menus[0].items).toEqual([
      { id: 'new', label: 'New', keys: 'CmdOrCtrl+N', enabled: true, items: [] },
      separator,
      {
        ...separator,
        label: 'Recent',
        items: [{ id: 'recent:/a.md', label: 'a.md', keys: null, enabled: true, items: [] }]
      },
      separator,
      { id: 'save', label: 'Save', keys: 'CmdOrCtrl+S', enabled: false, items: [] }
    ]);
  });

  it('puts copying under Edit and zooming under View', () => {
    expect(menus[1].items.map((item) => item.id)).toEqual(['copy-source']);
    expect(menus[2].items).toEqual([
      { id: 'zoom-in', label: 'Zoom in', keys: 'CmdOrCtrl+=', enabled: true, items: [] }
    ]);
  });
});

describe('findMenuItem', () => {
  it('finds an item in any section', () => {
    expect(findMenuItem(sections, 'recent:/a.md')?.label).toBe('a.md');
    expect(findMenuItem(sections, 'nothing')).toBeUndefined();
  });
});

describe('runsFromMenuBar', () => {
  const [plain, keyed, off] = [sections[4].items[0], sections[0].items[0], sections[3].items[0]];

  it('runs an item without keys whenever it is chosen', () => {
    expect(runsFromMenuBar(plain, 1000, 1000)).toBe(true);
  });

  it('does not run a shortcut a second time', () => {
    expect(runsFromMenuBar(keyed, 1000 + MENU_ECHO_MS, 1000)).toBe(false);
    expect(runsFromMenuBar(keyed, 1001 + MENU_ECHO_MS, 1000)).toBe(true);
  });

  it('never runs a disabled item', () => {
    expect(runsFromMenuBar(off, 99999, 0)).toBe(false);
  });
});
