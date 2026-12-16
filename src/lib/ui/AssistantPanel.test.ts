// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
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
    expect(screen.getByText('Working…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
    await fireEvent.input(box(), { target: { value: 'more' } });
    await fireEvent.keyDown(box(), { key: 'Enter' });
    expect(onsend).not.toHaveBeenCalled();
    await click('Stop');
    expect(onstop).toHaveBeenCalled();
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
