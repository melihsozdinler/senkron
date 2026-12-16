import { composePrompt, type ChatMessage } from '$lib/core/assistant';
import type { Platform } from '$lib/platform/port';

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The conversation with the assistant about the open folder. */
export class Assistant {
  messages = $state<ChatMessage[]>([]);
  /** An answer is being waited for. */
  busy = $state(false);
  /** Whether Claude Code is installed; null until that was looked up. */
  available = $state<boolean | null>(null);
  /** Where the Claude Code that was found is installed. */
  program = $state<string | null>(null);

  private readonly platform: Platform;
  /** Names the conversation on the side of Claude Code. */
  private session: string | null = null;
  /** Counts the conversations; an answer to an earlier one is dropped. */
  private talks = 0;
  private ids = 0;

  constructor(platform: Platform) {
    this.platform = platform;
  }

  /** Looks for Claude Code on this computer. */
  async detect(): Promise<void> {
    try {
      this.program = await this.platform.findAssistant();
      this.available = this.program !== null;
    } catch {
      this.program = null;
      this.available = false;
    }
  }

  private say(role: ChatMessage['role'], text: string): void {
    this.messages = [...this.messages, { id: ++this.ids, role, text }];
  }

  /**
   * Asks about the folder, with `docPath` as the document that is open.
   * Resolves to true when an answer came, so that files may have changed.
   */
  async send(text: string, folder: string, docPath: string | null): Promise<boolean> {
    if (this.busy || text.trim() === '') return false;
    const talk = this.talks;
    this.say('user', text.trim());
    this.busy = true;
    try {
      const reply = await this.platform.askAssistant(
        folder,
        composePrompt(text, folder, docPath),
        this.session
      );
      if (talk !== this.talks) return true;
      this.session = reply.session ?? this.session;
      this.say('assistant', reply.text);
      return true;
    } catch (error) {
      // Files may have been changed before it went wrong, or before it was stopped.
      if (talk === this.talks) this.say('error', messageOf(error));
      return true;
    } finally {
      if (talk === this.talks) this.busy = false;
    }
  }

  /** Stops the answer that is being waited for. */
  async stop(): Promise<void> {
    if (!this.busy) return;
    try {
      await this.platform.stopAssistant();
    } catch {
      // The answer ends one way or the other.
    }
  }

  /** Starts a new conversation; an answer still on its way is dropped. */
  reset(): void {
    if (this.busy) void this.stop();
    this.talks++;
    this.session = null;
    this.messages = [];
    this.busy = false;
  }
}
