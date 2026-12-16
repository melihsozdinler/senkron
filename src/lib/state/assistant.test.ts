import { describe, expect, it, vi } from 'vitest';
import { MemoryPlatform, type AssistantStandIn } from '$lib/platform/memory';
import { Assistant } from './assistant.svelte';

function setup(answer?: AssistantStandIn) {
  const platform = new MemoryPlatform({ '/w/a.md': 'A' }, { assistant: answer });
  return { platform, assistant: new Assistant(platform) };
}

const roles = (assistant: Assistant) => assistant.messages.map((m) => [m.role, m.text]);

describe('detect', () => {
  it('tells whether Claude Code is installed', async () => {
    const { assistant } = setup(() => ({ text: 'x', session: null }));
    expect(assistant.available).toBeNull();
    await assistant.detect();
    expect(assistant.available).toBe(true);
    expect(assistant.program).toBe('/usr/local/bin/claude');

    const none = setup().assistant;
    await none.detect();
    expect(none.available).toBe(false);
  });

  it('counts a failed lookup as not installed', async () => {
    const { platform, assistant } = setup();
    platform.findAssistant = () => Promise.reject(new Error('no'));
    await assistant.detect();
    expect(assistant.available).toBe(false);
    expect(assistant.program).toBeNull();
  });
});

describe('send', () => {
  it('passes the question on with the open document and shows the answer', async () => {
    const answer = vi.fn<AssistantStandIn>(() => ({ text: 'Done', session: 'abc-123' }));
    const { assistant } = setup(answer);
    const sent = assistant.send(' Fix it ', '/w', '/w/a.md');
    expect(assistant.busy).toBe(true);
    expect(await sent).toBe(true);
    expect(assistant.busy).toBe(false);
    expect(roles(assistant)).toEqual([
      ['user', 'Fix it'],
      ['assistant', 'Done']
    ]);
    expect(answer.mock.calls[0][0]).toEqual({
      folder: '/w',
      prompt: 'The document open in the editor is "a.md".\n\nFix it',
      session: null
    });
  });

  it('goes on with the same conversation', async () => {
    const sessions: (string | null)[] = [];
    const { assistant } = setup(({ session }) => {
      sessions.push(session);
      // An answer without a name keeps the one there is.
      return { text: 'ok', session: sessions.length === 1 ? 'abc-123' : null };
    });
    await assistant.send('one', '/w', null);
    await assistant.send('two', '/w', null);
    await assistant.send('three', '/w', null);
    expect(sessions).toEqual([null, 'abc-123', 'abc-123']);
  });

  it('says what went wrong in place of an answer', async () => {
    const { assistant } = setup(() => {
      throw new Error('Not logged in');
    });
    expect(await assistant.send('hi', '/w', null)).toBe(true);
    expect(roles(assistant)).toEqual([
      ['user', 'hi'],
      ['error', 'Not logged in']
    ]);
    expect(assistant.busy).toBe(false);
  });

  it('sends nothing empty, and nothing while an answer is awaited', async () => {
    const answer = vi.fn<AssistantStandIn>(() => ({ text: 'ok', session: null }));
    const { assistant } = setup(answer);
    expect(await assistant.send('   ', '/w', null)).toBe(false);
    const first = assistant.send('one', '/w', null);
    expect(await assistant.send('two', '/w', null)).toBe(false);
    await first;
    expect(answer).toHaveBeenCalledTimes(1);
  });
});

describe('stop and reset', () => {
  const never: AssistantStandIn = () => new Promise(() => {});

  it('stops the answer that is awaited', async () => {
    const { assistant } = setup(never);
    await assistant.stop();
    const sent = assistant.send('long', '/w', null);
    await Promise.resolve();
    await assistant.stop();
    await sent;
    expect(roles(assistant).at(-1)).toEqual(['error', 'Stopped']);
    expect(assistant.busy).toBe(false);
  });

  it('survives a stop that fails', async () => {
    const { platform, assistant } = setup(never);
    platform.stopAssistant = () => Promise.reject(new Error('gone'));
    void assistant.send('long', '/w', null);
    await expect(assistant.stop()).resolves.toBeUndefined();
  });

  it('starts over, dropping an answer still on its way', async () => {
    let release: (text: string) => void = () => {};
    const { platform, assistant } = setup(
      () => new Promise((resolve) => (release = (text) => resolve({ text, session: 'old-12345' })))
    );
    // Stopping is not what ends this one: its answer arrives late.
    platform.stopAssistant = async () => {};
    const sent = assistant.send('one', '/w', null);
    await Promise.resolve();
    assistant.reset();
    expect(assistant.messages).toEqual([]);
    expect(assistant.busy).toBe(false);
    release('late');
    await sent;
    expect(assistant.messages).toEqual([]);

    const sessions: (string | null)[] = [];
    platform.assistant = ({ session }) => {
      sessions.push(session);
      return { text: 'fresh', session: null };
    };
    await assistant.send('two', '/w', null);
    expect(sessions).toEqual([null]);
    expect(roles(assistant)).toEqual([
      ['user', 'two'],
      ['assistant', 'fresh']
    ]);
  });

  it('drops a failure of a conversation that was left', async () => {
    let fail: () => void = () => {};
    const { platform, assistant } = setup(
      () => new Promise((_, reject) => (fail = () => reject(new Error('late'))))
    );
    platform.stopAssistant = async () => {};
    const sent = assistant.send('one', '/w', null);
    await Promise.resolve();
    assistant.reset();
    fail();
    await sent;
    expect(assistant.messages).toEqual([]);
  });
});
