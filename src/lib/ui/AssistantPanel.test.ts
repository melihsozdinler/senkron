// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ChatMessage } from '$lib/core/assistant';
import AssistantPanel from './AssistantPanel.svelte';

const MESSAGES: ChatMessage[] = [
  { id: 1, role: 'user', text: 'Shorten the intro' },
  { id: 2, role: 'assistant', text: 'Done: two sentences now.' },
  { id: 3, role: 'error', text: 'Not logged in' }
];

function setup(props: Partial<Parameters<typeof render<typeof AssistantPanel>>[1]> = {}) {
  const handlers = { onenable: vi.fn(), onsend: vi.fn(), onstop: vi.fn(), onreset: vi.fn() };
  render(AssistantPanel, {
    enabled: true,
    available: true,
    folder: true,
    messages: [],
    busy: false,
    ...handlers,
    ...props
  });
  return handlers;
}

const box = () => screen.getByRole('textbox', { name: 'Message the assistant…' });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('AssistantPanel', () => {
  it('says what turning it on means, and waits for that', async () => {
    const { onenable } = setup({ enabled: false });
    expect(screen.getByText(/are sent to Anthropic by Claude Code/)).toBeInTheDocument();
    expect(screen.getByText(/no shell and no access to the web/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).toBeNull();
    await click('Turn on the assistant');
    expect(onenable).toHaveBeenCalledWith(true);
  });

  it('waits while Claude Code is looked for, and says when it is missing', async () => {
    setup({ available: null });
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says when Claude Code is not installed', async () => {
    const { onenable } = setup({ available: false });
    expect(screen.getByRole('alert')).toHaveTextContent('Claude Code was not found');
    await click('Turn off the assistant');
    expect(onenable).toHaveBeenCalledWith(false);
  });

  it('asks for a folder', () => {
    setup({ folder: false });
    expect(screen.getByText('Open a folder for the assistant to work in.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('sends a message with Enter and keeps Shift+Enter for a new line', async () => {
    const { onsend } = setup();
    expect(screen.getByText(/Ask about your documents/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    await fireEvent.input(box(), { target: { value: 'Fix the title' } });
    await fireEvent.keyDown(box(), { key: 'Enter', shiftKey: true });
    await fireEvent.keyDown(box(), { key: 'a' });
    expect(onsend).not.toHaveBeenCalled();
    await fireEvent.keyDown(box(), { key: 'Enter' });
    expect(onsend).toHaveBeenCalledWith('Fix the title');
    expect(box()).toHaveValue('');
    // Nothing empty is sent.
    await fireEvent.keyDown(box(), { key: 'Enter' });
    expect(onsend).toHaveBeenCalledTimes(1);
  });

  it('shows the conversation, with failures as alerts', () => {
    setup({ messages: MESSAGES });
    const log = screen.getByRole('log', { name: 'Conversation' });
    expect([...log.querySelectorAll('p')].map((p) => p.className.split(' ')[0])).toEqual([
      'user',
      'assistant',
      'error'
    ]);
    expect(screen.getByRole('alert')).toHaveTextContent('Not logged in');
  });

  it('offers to stop while an answer is awaited, and sends nothing meanwhile', async () => {
    const { onstop, onsend } = setup({ messages: MESSAGES.slice(0, 1), busy: true });
    expect(screen.getByText('Thinking…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
    await fireEvent.input(box(), { target: { value: 'more' } });
    await fireEvent.keyDown(box(), { key: 'Enter' });
    expect(onsend).not.toHaveBeenCalled();
    await click('Stop');
    expect(onstop).toHaveBeenCalled();
  });

  it('shows what it is connected to and where it works', () => {
    setup({ program: '/usr/local/bin/claude', where: 'notes' });
    const card = screen.getByRole('group', { name: 'Connection' });
    expect(card).toHaveTextContent('Claude Code');
    expect(card).toHaveTextContent('/usr/local/bin/claude');
    expect(card).toHaveTextContent('Connected');
    expect(card).toHaveTextContent('Works in notes');
    expect(card).toHaveTextContent('Files only, no shell, no web');
    expect(card).not.toHaveClass('busy');
  });

  it('shows the connection without a path or a folder name too', () => {
    setup({ busy: true });
    const card = screen.getByRole('group', { name: 'Connection' });
    expect(card).toHaveClass('busy');
    expect(card).not.toHaveTextContent('Works in');
  });

  it('says so while Claude Code is looked for, and shows no connection yet', () => {
    setup({ available: null });
    expect(screen.getByText('Looking for Claude Code…')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Connection' })).toBeNull();
  });

  describe('waiting', () => {
    afterEach(() => vi.useRealTimers());

    it('counts the seconds an answer takes, starting over for the next one', async () => {
      vi.useFakeTimers();
      const handlers = { onenable: vi.fn(), onsend: vi.fn(), onstop: vi.fn(), onreset: vi.fn() };
      const props = { enabled: true, available: true, folder: true, messages: [], ...handlers };
      const { rerender } = render(AssistantPanel, { ...props, busy: true });
      const waiting = () => screen.getByText('Thinking…').parentElement;
      expect(waiting()).not.toHaveTextContent(/\d/);
      await vi.advanceTimersByTimeAsync(3000);
      expect(waiting()).toHaveTextContent('3s');

      await rerender({ ...props, busy: false });
      expect(screen.queryByText('Thinking…')).toBeNull();
      await rerender({ ...props, busy: true });
      expect(waiting()).not.toHaveTextContent(/\d/);
    });
  });

  it('lets the field grow with what is written', async () => {
    setup();
    Object.defineProperty(box(), 'scrollHeight', { configurable: true, value: 96 });
    await fireEvent.input(box(), { target: { value: 'one\ntwo\nthree' } });
    expect(box().style.height).toBe('96px');
  });

  it('starts a new conversation and can be turned off', async () => {
    const { onreset, onenable } = setup({ messages: MESSAGES });
    await click('New conversation');
    expect(onreset).toHaveBeenCalled();
    await click('Turn off the assistant');
    expect(onenable).toHaveBeenCalledWith(false);
  });

  it('has nothing to start over without messages', () => {
    setup();
    expect(screen.getByRole('button', { name: 'New conversation' })).toBeDisabled();
  });
});
