import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import { AiCopilot } from './components/AiCopilot';
import NoteEditorPanel from './components/NoteEditorPanel';
import { NoteBrowser, type FileNode } from './components/NoteBrowser';
import { NoteGraph } from './components/NoteGraph';
import { createNote, deleteNote, getNotes, updateNote } from '../../../api/study/NotesApi';
import { useAuth } from '../../../context/auth/AuthContext';

interface NotesCopilotContext {
  isNotesCopilotOpen: boolean;
  onCloseNotesCopilot: () => void;
}

export function NoteTakerPage() {
  const { isNotesCopilotOpen, onCloseNotesCopilot } = useOutletContext<NotesCopilotContext>();
  const { user, loading } = useAuth();
  const [debugUserTagId, setDebugUserTagId] = useState('');
  const [activeUserTagId, setActiveUserTagId] = useState<string | null>(null);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [nodes, setNodes] = useState<FileNode[]>([]);
  const [error, setError] = useState<string | null>(null);
  const saveTimers = useRef<Record<string, number>>({});
  const activeNote = nodes.find(n => n.id === activeNoteId);
  const userTagId = user?.userTagId ?? activeUserTagId;

  useEffect(() => {
    if (!userTagId) return;

    setNodes([]);
    setActiveNoteId(null);
    void getNotes(userTagId)
      .then((loadedNodes) => {
        setNodes(loadedNodes);
        setActiveNoteId(loadedNodes.find(node => node.type === 'note')?.id ?? null);
      })
      .catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : 'Failed to load notes');
      });
  }, [userTagId]);

  const handleUpdateContent = (newContent: string) => {
    if (!activeNoteId || !userTagId) return;
    setNodes(prev => prev.map(n => n.id === activeNoteId ? { ...n, content: newContent } : n));
    window.clearTimeout(saveTimers.current[activeNoteId]);
    saveTimers.current[activeNoteId] = window.setTimeout(() => {
      void updateNote(activeNoteId, userTagId, { type: 'note', content: newContent });
    }, 400);
  };

  const createNode = async (input: {
    name: string;
    type: FileNode['type'];
    parentId: string | null;
  }) => {
    if (!userTagId) throw new Error('You must be signed in to create notes');

    const createdNode = await createNote(input, userTagId);
    setActiveNoteId(createdNode.type === 'note' ? createdNode.id : activeNoteId);
    return createdNode;
  };

  const deleteNode = async (node: FileNode) => {
    if (!userTagId) throw new Error('You must be signed in to delete notes');

    const deletedIds = new Set([node.id]);
    if (node.type === 'folder') {
      let changed = true;
      while (changed) {
        changed = false;
        nodes.forEach((candidate) => {
          if (candidate.parentId && deletedIds.has(candidate.parentId) && !deletedIds.has(candidate.id)) {
            deletedIds.add(candidate.id);
            changed = true;
          }
        });
      }
    }

    await deleteNote(node, userTagId);
    if (activeNoteId && deletedIds.has(activeNoteId)) {
      setActiveNoteId(null);
    }
  };

  const handleDebugUserSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const tag = debugUserTagId.trim();
    if (!tag) return;
    setActiveUserTagId(tag);
    setError(null);
  };

  if (loading) return null;
  if (!userTagId) {
    return (
      <main className="flex h-full min-h-0 items-center justify-center bg-[#0b0f19] px-4 text-slate-200">
        <form
          onSubmit={handleDebugUserSubmit}
          className="w-full max-w-md rounded-xl border border-slate-800 bg-[#111625] p-6 shadow-2xl"
        >
          <h1 className="text-lg font-semibold text-white">Study notes test user</h1>
          <p className="mt-2 text-sm text-slate-400">
            Enter a user tag that has been synchronized into the study database.
          </p>
          <label className="mt-5 block text-xs font-medium uppercase tracking-wide text-slate-400" htmlFor="debug-user-tag">
            User tag
          </label>
          <input
            id="debug-user-tag"
            value={debugUserTagId}
            onChange={(event) => setDebugUserTagId(event.target.value)}
            className="mt-2 w-full rounded-lg border border-slate-700 bg-[#0b0f19] px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
            placeholder="local-debug-user"
            autoFocus
          />
          <button
            type="submit"
            className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-500"
          >
            Load notes
          </button>
        </form>
      </main>
    );
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#0b0f19] font-sans text-slate-200">
      {/* <header className="h-12 border-b border-slate-800/80 px-4 flex items-center justify-between shrink-0 bg-[#0e1320]">
      </header> */}
      <div className="flex flex-1 min-h-0 overflow-hidden p-5 gap-4">
        <aside className="w-80 shrink-0 flex flex-col gap-7 min-h-0">
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            <NoteBrowser 
              activeNoteId={activeNoteId}
              onSelectNote={setActiveNoteId}
              nodes={nodes}
              setNodes={setNodes}
              onCreateItem={createNode}
              onDeleteItem={deleteNode}
              onError={setError}
            />
          </div>
          <div className="h-80 shrink-0">
            <NoteGraph
              nodes={nodes}
              activeNoteId={activeNoteId}
              onSelectNote={setActiveNoteId}
            />
          </div>
        </aside>
        <main className="flex-1 bg-[#111625] border border-slate-800/80 rounded-xl p-5 min-w-0 flex flex-col overflow-hidden shadow-2xl">
          <NoteEditorPanel 
            activeNote={activeNote}
            onUpdateContent={handleUpdateContent}
          />
        </main>
        <aside
          className={isNotesCopilotOpen
            ? 'w-100 shrink-0 flex flex-col min-h-0 bg-[#111625] border border-slate-800/80 rounded-xl overflow-hidden shadow-xl'
            : 'hidden'}
          id="notes-copilot"
        >
          <AiCopilot
            activeNoteId={activeNoteId || 'none'}
            noteContent={activeNote?.content}
            notes={nodes.filter((node) => node.type === 'note')}
            profileAvatarUrl={user?.avatarUrl}
            profileName={user?.username}
            selectedModel='openrouter/auto'
            onClose={onCloseNotesCopilot}
          />
        </aside>
      </div>
      {error && (
        <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-red-500/40 bg-red-950/90 px-4 py-2 text-sm text-red-200 shadow-xl">
          {error}
          <button className="ml-3 text-red-300 underline" onClick={() => setError(null)}>Dismiss</button>
        </div>
      )}
    </div>
  );
}