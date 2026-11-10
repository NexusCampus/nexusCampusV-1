import { useState, useRef, useEffect } from 'react';
import { FileText, X, ChevronDown } from 'lucide-react';
import { type CopilotResponse } from '../../../../types/study/copilot';
import { sendCopilotMessage } from '../../../../api/study/AiCopilotApi';

interface CopilotNote {
  id: string;
  name: string;
  content?: string;
}

interface AiCopilotProps {
  activeNoteId?: string;
  noteContent?: string;
  notes: CopilotNote[];
  profileAvatarUrl?: string | null;
  profileName?: string;
  selectedModel?: string;
  tokenUsage?: { used: number; total: number };
}

export function AiCopilot({ 
  activeNoteId, 
  noteContent,
  notes,
  profileAvatarUrl,
  profileName,
  selectedModel = 'Claude 3.5 Sonnet', 
  tokenUsage,
}: AiCopilotProps) {
  const [input, setInput] = useState('');
  const [contextNoteIds, setContextNoteIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  
  const [messages, setMessages] = useState<CopilotResponse[]>([
    {
      id: 'welcome-message',
      sender: 'assistant',
      content: "Hello, I'm Nexus. How can I help you?",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }
  ]);
  
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const contextNotes = notes.filter((note) => contextNoteIds.includes(note.id));
  const availableNotes = notes.filter((note) => !contextNoteIds.includes(note.id));

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  }, [input]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        textareaRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleSendMessage = async () => {
    if (!input.trim() || isLoading) return;

    setInput('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    
    setIsLoading(true);
    setError(null);

    try {
      await sendCopilotMessage({
        input,
        messages,
        noteContent,
        contextNotes,
        onUpdateMessages: setMessages,
        onAssistantMessageCreated: (msg) => setMessages((prev) => [...prev, msg]),
      });
    } catch {
      setError('Failed to connect to Copilot service');
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <aside className="w-full h-full bg-[#0d111d] text-slate-200 border-l border-slate-800/80 flex flex-col justify-between overflow-hidden font-sans select-none">
      <header className="p-4 border-b border-slate-800/80 flex flex-col gap-3 shrink-0 bg-[#0d111d]/90 backdrop-blur-md">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-700/70 bg-slate-900 p-1">
              <img alt="NexusCampus logo" className="h-full w-full object-contain" src="/logoNexus.png" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-100 tracking-tight">Nexus Copilot</h2>
              <p className="text-[11px] text-slate-400">Context: {activeNoteId || 'Global'}</p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between bg-slate-900/60 border border-slate-800/80 rounded-xl px-3 py-1.5 text-[11px]">
          <div className="flex items-center gap-2 text-slate-300">
            <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
            <span className="font-medium text-slate-200">{selectedModel}</span>
          </div>
        </div>
      </header>

      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 space-y-6 min-h-0 scrollbar-none [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        {messages.map((msg) => (
          <div key={msg.id} className="space-y-3">
            {msg.sender === 'user' ? (
              <div className="flex justify-end gap-2.5 items-start">
                <div className="bg-[#24293e] border border-slate-700/50 rounded-2xl p-4 max-w-[85%] space-y-2 shadow-sm">
                  <p className="text-xs text-slate-100 leading-relaxed wrap-break-word whitespace-pre-wrap">
                    {msg.content}
                  </p>
                  {msg.timestamp && (
                    <div className="text-[10px] text-slate-400 text-right font-mono">{msg.timestamp}</div>
                  )}
                </div>
                <div
                  className="relative mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-600 bg-slate-800 text-[11px] font-semibold text-slate-200"
                  title={profileName || 'Your profile'}
                >
                  <span>{profileName?.trim().charAt(0).toUpperCase() || 'Y'}</span>
                  {profileAvatarUrl && (
                    <img
                      alt={profileName ? `${profileName}'s profile` : 'Your profile'}
                      className="absolute inset-0 h-full w-full object-cover"
                      onError={(event) => {
                        event.currentTarget.style.display = 'none';
                      }}
                      src={profileAvatarUrl}
                    />
                  )}
                </div>
              </div>
            ) : (
              <div className="flex gap-3 items-start">
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-slate-700/70 bg-slate-900 p-1">
                  <img alt="NexusCampus logo" className="h-full w-full object-contain" src="/logoNexus.png" />
                </div>

                <div className="flex-1 space-y-3 max-w-[90%]">
                  <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-4 space-y-4">
                    {msg.content ? (
                      <p className="text-xs text-slate-200 leading-relaxed wrap-break-word whitespace-pre-wrap">
                        {msg.content}
                        {isLoading && msg.id === messages[messages.length - 1]?.id && (
                          <span aria-hidden="true" className="ml-0.5 animate-pulse text-emerald-300">▍</span>
                        )}
                      </p>
                    ) : isLoading ? (
                      <div aria-label="Nexus is thinking" className="flex items-center gap-2 text-xs text-slate-300" role="status">
                        <span>Thinking</span>
                        <span className="flex items-center gap-1">
                          <span className="h-1 w-1 animate-bounce rounded-full bg-emerald-400" />
                          <span className="h-1 w-1 animate-bounce rounded-full bg-emerald-400 [animation-delay:120ms]" />
                          <span className="h-1 w-1 animate-bounce rounded-full bg-emerald-400 [animation-delay:240ms]" />
                        </span>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">No response received.</p>
                    )}

                    {msg.partitions?.map((part, idx) => (
                      <div
                        key={idx}
                        className={`p-3.5 rounded-xl border text-xs space-y-1.5 transition-all ${
                          part.type === 'minority'
                            ? 'bg-red-950/20 border-red-500/30 text-red-300'
                            : 'bg-emerald-950/20 border-emerald-500/30 text-emerald-300'
                        }`}
                      >
                        <div className="font-medium text-slate-200">
                          {part.title}
                        </div>
                        {part.description && (
                          <p className="text-slate-400 text-[11px] leading-relaxed wrap-break-word">
                            {part.description}
                          </p>
                        )}
                      </div>
                    ))}

                  </div>
                </div>
              </div>
            )}
          </div>
        ))}

        {isLoading && messages[messages.length - 1]?.sender !== 'assistant' && (
          <div aria-label="Nexus is thinking" className="flex items-center gap-2 text-xs text-slate-300 bg-slate-900/40 p-3 rounded-xl border border-slate-800/60 w-fit" role="status">
            <span>Thinking</span>
            <span className="flex items-center gap-1">
              <span className="h-1 w-1 animate-bounce rounded-full bg-emerald-400" />
              <span className="h-1 w-1 animate-bounce rounded-full bg-emerald-400 [animation-delay:120ms]" />
              <span className="h-1 w-1 animate-bounce rounded-full bg-emerald-400 [animation-delay:240ms]" />
            </span>
          </div>
        )}

        {error && (
          <div className="text-xs text-red-400 bg-red-950/30 p-3 rounded-xl border border-red-900/50">
            Error: {error}
          </div>
        )}
      </div>

      <footer className="p-4 border-t border-slate-800/80 shrink-0 bg-[#0b0e18] space-y-2">
        <div className="space-y-2">
          <div className="relative" ref={dropdownRef}>
            <div className="flex items-center gap-2">
              <FileText size={13} className="text-slate-500 shrink-0" />
              <button
                type="button"
                onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                className="min-w-0 flex-1 flex items-center justify-between rounded-lg border border-slate-800 bg-[#141927] px-3 py-1.5 text-[11px] text-slate-400 hover:border-indigo-500/40 transition-colors outline-none"
              >
                <span className="truncate">Reference a note...</span>
                <ChevronDown size={13} className={`text-slate-500 transition-transform duration-200 ${isDropdownOpen ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {isDropdownOpen && (
              <div className="absolute bottom-full mb-1 left-5 right-0 max-h-48 overflow-y-auto rounded-xl border border-slate-800 bg-[#141927] shadow-xl z-50 p-1 space-y-0.5 scrollbar-none">
                {availableNotes.length === 0 ? (
                  <div className="px-3 py-2 text-[11px] text-slate-500 text-center font-mono">
                    No notes available
                  </div>
                ) : (
                  availableNotes.map((note) => (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => {
                        setContextNoteIds((current) => [...current, note.id]);
                        setIsDropdownOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-[11px] text-slate-300 hover:bg-indigo-600/20 hover:text-indigo-200 transition-colors truncate flex items-center gap-2"
                    >
                      <FileText size={11} className="text-slate-500 shrink-0" />
                      <span className="truncate">{note.name}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {contextNotes.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pl-5">
              {contextNotes.map((note) => (
                <span key={note.id} className="flex items-center gap-1 border border-indigo-500/30 bg-indigo-500/10 px-2 py-1 text-[10px] text-indigo-200 rounded-2xl">
                  {note.name}
                  <button
                    type="button"
                    onClick={() => setContextNoteIds((current) => current.filter((id) => id !== note.id))}
                    className="text-indigo-300 hover:text-white"
                    aria-label={`Remove ${note.name} from context`}
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-end gap-2 bg-[#141927] border border-slate-700/60 rounded-2xl p-2.5 focus-within:border-indigo-500/60 transition-colors">
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask Copilot anything... (⌘J)"
            className="flex-1 bg-transparent text-xs text-slate-100 placeholder:text-slate-500 outline-none px-1 resize-none max-h-40 overflow-y-auto scrollbar-none [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden leading-relaxed"
            disabled={isLoading}
          />
          <button
            type="button"
            onClick={handleSendMessage}
            disabled={isLoading || !input.trim()}
            className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white p-2 rounded-xl transition-all shadow-sm shrink-0 mb-0.5"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 10l7-7m0 0l7 7m-7-7v18" />
            </svg>
          </button>
        </div>

        <div className="flex items-center justify-between text-[10px] text-slate-500 px-1 font-mono">
          <span>Shift + Enter for new line</span>
          {tokenUsage && (
            <span>Token usage: {tokenUsage.used} / {tokenUsage.total}</span>
          )}
        </div>
      </footer>
    </aside>
  );
}