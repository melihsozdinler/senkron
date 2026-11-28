// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPlatform, DEMO_FOLDER, isTauri } from './index';
import { MemoryPlatform } from './memory';

afterEach(() => {
  delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  delete window.__senkronFake;
  vi.restoreAllMocks();
});

describe('createPlatform', () => {
  it('uses the in-memory platform with demo files outside Tauri', async () => {
    expect(isTauri()).toBe(false);
    const platform = createPlatform();
    expect(platform.kind).toBe('memory');
    expect(window.__senkronFake).toBe(platform);
    expect(await platform.pickFolder()).toBe(DEMO_FOLDER);
    expect((await platform.listTree(DEMO_FOLDER)).length).toBeGreaterThan(0);
  });

  it('routes confirmations to the browser dialog in the preview', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const platform = createPlatform() as MemoryPlatform;
    expect(await platform.confirm('Discard?')).toBe(false);
    expect(confirm).toHaveBeenCalledWith('Discard?');
  });

  it('uses the desktop platform inside Tauri', () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    expect(isTauri()).toBe(true);
    expect(createPlatform().kind).toBe('tauri');
    expect(window.__senkronFake).toBeUndefined();
  });
});
