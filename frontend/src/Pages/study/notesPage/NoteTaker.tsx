import { useEffect, useRef, useState } from 'react';
import { AiCopilot } from './components/AiCopilot';
import NoteEditorPanel from './components/NoteEditorPanel';
import { NoteBrowser, type FileNode } from './components/NoteBrowser';
import { NoteGraph } from './components/NoteGraph';
import { createNote, deleteNote, getNotes, updateNote } from '../../../api/study/NotesApi';

export function NoteTakerPage() {
  const userId = import.meta.env.VITE_USER_ID || 'demo-user';
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [nodes, setNodes] = useState<FileNode[]>([]);
  const [error, setError] = useState<string | null>(null);
  const saveTimers = useRef<Record<string, number>>({});
  const activeNote = nodes.find(n => n.id === activeNoteId);

  useEffect(() => {
    void getNotes(userId)
      .then((loadedNodes) => {
        setNodes(loadedNodes);
        setActiveNoteId(loadedNodes.find(node => node.type === 'note')?.id ?? null);
      })
      .catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : 'Failed to load notes');
      });
  }, [userId]);

  const handleUpdateContent = (newContent: string) => {
    if (!activeNoteId) return;
    setNodes(prev => prev.map(n => n.id === activeNoteId ? { ...n, content: newContent } : n));
    window.clearTimeout(saveTimers.current[activeNoteId]);
    saveTimers.current[activeNoteId] = window.setTimeout(() => {
      void updateNote(activeNoteId, userId, { type: 'note', content: newContent });
    }, 400);
  };

  const createNode = async (input: {
    name: string;
    type: FileNode['type'];
    parentId: string | null;
  }) => {
    const createdNode = await createNote(input, userId);
    setActiveNoteId(createdNode.type === 'note' ? createdNode.id : activeNoteId);
    return createdNode;
  };

  const deleteNode = async (node: FileNode) => {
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

    await deleteNote(node, userId);
    if (activeNoteId && deletedIds.has(activeNoteId)) {
      setActiveNoteId(null);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-64px)] w-full bg-[#0b0f19] text-slate-200 overflow-hidden font-sans">
      <header className="h-12 border-b border-slate-800/80 px-4 flex items-center justify-between shrink-0 bg-[#0e1320]">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></div>
            <span className="text-xs text-slate-400 font-mono tracking-wider">STUDIO WORKSPACE</span>
          </div>
          <span className="text-slate-700">|</span>
          <h1 className="text-sm font-bold text-white ml-2">AI NoteTaker Studio</h1>
        </div>
      </header>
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
        <aside className="w-100 shrink-0 flex flex-col min-h-0 bg-[#111625] border border-slate-800/80 rounded-xl overflow-hidden shadow-xl">
          <AiCopilot 
            activeNoteId={activeNoteId || 'none'}
            noteContent={activeNote?.content}
            notes={nodes.filter((node) => node.type === 'note')}
            selectedModel='Gemini flash 2.0'
            tokenUsage={{ used: 0, total: 0}}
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