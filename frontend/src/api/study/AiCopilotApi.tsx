import { type CopilotResponse } from '../../types/study/copilot';

const AI_API_URL: string = "http://localhost:3000/api/study/aicopilot";

interface SendMessageOptions {
  input: string;
  messages: CopilotResponse[];
  noteContent?: string;
  contextNotes: { name: string; content?: string }[];
  onUpdateMessages: (updater: (prev: CopilotResponse[]) => CopilotResponse[]) => void;
  onAssistantMessageCreated: (message: CopilotResponse) => void;
}

export async function sendCopilotMessage({
  input,
  messages,
  noteContent,
  contextNotes,
  onUpdateMessages,
  onAssistantMessageCreated,
}: SendMessageOptions) {
  const userMessage: CopilotResponse = {
    id: crypto.randomUUID(),
    sender: 'user',
    content: input.trim(),
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };

  onUpdateMessages((prev) => [...prev, userMessage]);

  const response = await fetch(`${AI_API_URL}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: [...messages, userMessage].map((message) => ({
        id: message.id,
        role: message.sender,
        parts: [{ type: 'text', text: message.content }],
      })),
      noteContent,
      contextNotes: contextNotes.map(({ name, content }) => ({ name, content })),
    }),
  });

  if (!response.ok) throw new Error(`Server returned ${response.status}`);
  if (!response.body) throw new Error('Server returned an empty stream');

  const assistantMessage: CopilotResponse = {
    id: crypto.randomUUID(),
    sender: 'assistant',
    content: '',
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
  
  onAssistantMessageCreated(assistantMessage);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const appendStreamText = (chunk: string) => {
    const lines = chunk.split('\n');
    const data = lines
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .join('');

    if (!data || data === '[DONE]') return;

    const event = JSON.parse(data) as { type?: string; delta?: string };
    if (event.type === 'text-delta' && event.delta) {
      onUpdateMessages((prev) => prev.map((message) => (
        message.id === assistantMessage.id
          ? { ...message, content: message.content + event.delta }
          : message
      )));
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';
    events.forEach(appendStreamText);
    if (done) break;
  }
  if (buffer) appendStreamText(buffer);
}