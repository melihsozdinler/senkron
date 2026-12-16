/**
 * The assistant: Claude Code, installed by the user, run in the open folder.
 * Here is what a conversation is made of and how a question is worded.
 */
import { isInside, relativePath } from './paths';

export interface ChatMessage {
  id: number;
  /** `error` is something that went wrong, said in place of an answer. */
  role: 'user' | 'assistant' | 'error';
  text: string;
}

/**
 * The question as the assistant gets it: the user's words, led by which
 * document they have open, so that "this document" means something to it.
 */
export function composePrompt(text: string, folder: string, docPath: string | null): string {
  const question = text.trim();
  if (docPath === null || !isInside(folder, docPath)) return question;
  const name = relativePath(folder, docPath).replace(/\\/g, '/');
  return `The document open in the editor is "${name}".\n\n${question}`;
}
