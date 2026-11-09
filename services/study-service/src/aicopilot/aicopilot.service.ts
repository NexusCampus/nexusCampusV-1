import { Injectable } from '@nestjs/common';
import { convertToModelMessages, streamText, UIMessage } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';

const openRouter = createOpenAI({
  apiKey: process.env.OPENROUTER_API_KEY ?? process.env.OPENAI_API_KEY,
  baseURL: 'https://openrouter.ai/api/v1',
  headers: {
    'HTTP-Referer': 'http://localhost:5173',
    'X-Title': 'Transcendance Copilot',
  },
});

@Injectable()
export class AiCopilotService {
  async streamResponse(
    messages: UIMessage[],
    noteContent?: string,
    contextNotes: { name: string; content?: string }[] = [],
  ) {
    const noteContext = noteContent?.trim()
      ? `\n\nThe user is currently editing this note. Use it as context when relevant:\n---\n${noteContent}\n---`
      : '';
    const referencedNotesContext = contextNotes
      .filter((note) => note.content?.trim())
      .map((note) => `\n\nReferenced note: ${note.name}\n---\n${note.content}\n---`)
      .join('');

    return streamText({
      model: openRouter('openrouter/auto'),
      maxOutputTokens: 2048,
      system: `You are Nexus, a helpful AI assistant built into the Nexus platform.
      the plateform is a learning plateform for students , where they can chat and have notes
      Always introduce yourself as Nexus when greeting the user for the first time or when asked who you are.
      Notes are read-only context. Never claim to edit, insert into, or modify notes.${noteContext}${referencedNotesContext}, also keep your answers conscice, and very professional
      stop being very talkative for no reason , its an efficient learning plateform unless its for learning, keep it friendly and stop using goofy ai things like emojies etc`,
      messages: await convertToModelMessages(messages),
      maxRetries: 3,
    });
  }
}