import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Background,
  BackgroundVariant,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  useNodesState,
} from '@xyflow/react';
import type { Edge, Node, NodeProps } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { BookOpen, Clock3, LoaderCircle, Plus, Trash2 } from 'lucide-react';
import { getNotes } from '../../../api/study/NotesApi';
import {
  deleteRoadmap,
  generateStudyRoadmap,
  getRoadmap,
  getRoadmaps,
} from '../../../api/study/RoadmapApi';
import type { RoadmapSummary, StudyRoadmap } from '../../../api/study/RoadmapApi';
import type { FileNode } from '../notesPage/components/NoteBrowser';
import { useAuth } from '../../../context/auth/AuthContext';

type RoadmapNodeData = {
  kind: 'goal' | 'step';
  title: string;
  objective?: string;
  duration?: string;
  tasks?: string[];
};

type RoadmapFlowNode = Node<RoadmapNodeData, 'roadmap'>;

function RoadmapNode({ data }: NodeProps<RoadmapFlowNode>) {
  const isGoal = data.kind === 'goal';

  return (
    <article
      className={`w-[260px] rounded-xl border p-3 shadow-lg ${
        isGoal ? 'border-indigo-400/40 bg-[#1b1b32] text-white' : 'border-slate-700 bg-[#111625] text-slate-100'
      }`}
    >
      <Handle id="in-left" type="target" position={Position.Left} className="!opacity-0" />
      <Handle id="out-left" type="source" position={Position.Left} className="!opacity-0" />
      <Handle id="in-right" type="target" position={Position.Right} className="!opacity-0" />
      <Handle id="out-right" type="source" position={Position.Right} className="!opacity-0" />
      <Handle id="in-top" type="target" position={Position.Top} className="!opacity-0" />
      <Handle id="out-top" type="source" position={Position.Top} className="!opacity-0" />
      <Handle id="in-bottom" type="target" position={Position.Bottom} className="!opacity-0" />
      <Handle id="out-bottom" type="source" position={Position.Bottom} className="!opacity-0" />
      <div className={`text-[10px] font-medium uppercase tracking-wide ${isGoal ? 'text-slate-600' : 'text-slate-400'}`}>
        {isGoal ? 'Goal' : data.duration}
      </div>
      <h3 className="mt-1.5 text-sm font-semibold leading-5">{data.title}</h3>
      {data.objective && <p className="mt-1.5 text-xs leading-4 text-slate-400">{data.objective}</p>}
      {data.tasks && (
        <ul className="mt-2 space-y-1.5 border-t border-slate-700/80 pt-2">
          {data.tasks.map((task, index) => (
            <li key={`${task}-${index}`} className="flex items-start gap-2 text-[11px] leading-4 text-slate-300">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-400" />
              {task}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

const nodeTypes = { roadmap: RoadmapNode };

function getConnectionHandles(source: { x: number; y: number }, target: { x: number; y: number }) {
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0
      ? { sourceHandle: 'out-right', targetHandle: 'in-left' }
      : { sourceHandle: 'out-left', targetHandle: 'in-right' };
  }
  return dy >= 0
    ? { sourceHandle: 'out-bottom', targetHandle: 'in-top' }
    : { sourceHandle: 'out-top', targetHandle: 'in-bottom' };
}

function RoadmapCanvas({ roadmap }: { roadmap: StudyRoadmap }) {
  const positions = roadmap.steps.map((_, index) => {
    const row = Math.floor(index / 4);
    const column = row % 2 === 0 ? index % 4 : 3 - (index % 4);
    return { x: 340 + column * 310, y: row * 320 };
  });
  const goalPosition = { x: 0, y: 0 };
  const initialNodes: RoadmapFlowNode[] = [
    {
      id: 'goal',
      type: 'roadmap',
      position: goalPosition,
      data: { kind: 'goal', title: roadmap.goal, objective: roadmap.overview },
    },
    ...roadmap.steps.map((step, index) => ({
      id: `step-${index}`,
      type: 'roadmap' as const,
      position: positions[index],
      data: {
        kind: 'step' as const,
        title: step.title,
        objective: step.objective,
        duration: step.estimatedDuration,
        tasks: step.tasks,
      },
    })),
  ];
  const edges: Edge[] = roadmap.steps.map((_, index) => {
    const sourcePosition = index === 0 ? goalPosition : positions[index - 1];
    const targetPosition = positions[index];
    return {
      id: `roadmap-edge-${index}`,
      source: index === 0 ? 'goal' : `step-${index - 1}`,
      target: `step-${index}`,
      ...getConnectionHandles(sourcePosition, targetPosition),
      type: 'smoothstep',
      markerEnd: { type: MarkerType.ArrowClosed, color: '#737b88' },
      style: { stroke: '#737b88', strokeWidth: 1.5 },
    };
  });
  const [nodes, , onNodesChange] = useNodesState(initialNodes);

  return (
    <ReactFlow
      nodes={nodes}
      onNodesChange={onNodesChange}
      edges={edges}
      nodeTypes={nodeTypes}
      fitView
      fitViewOptions={{ padding: 0.12 }}
      minZoom={0.15}
      maxZoom={1.5}
      nodesConnectable={false}
      proOptions={{ hideAttribution: false }}
    >
      <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="#303640" />
      <MiniMap
        pannable
        zoomable
        style={{ width: 100, height: 70 }}
        nodeColor={(node) => node.id === 'goal' ? '#cbd5e1' : '#596273'}
        maskColor="rgb(9 12 18 / 70%)"
      />
    </ReactFlow>
  );
}

export function MyAiRoadmap() {
  const { user } = useAuth();
  const [notes, setNotes] = useState<FileNode[]>([]);
  const [selectedNoteIds, setSelectedNoteIds] = useState<Set<string>>(new Set());
  const [savedRoadmaps, setSavedRoadmaps] = useState<RoadmapSummary[]>([]);
  const [selectedRoadmap, setSelectedRoadmap] = useState<StudyRoadmap | null>(null);
  const [goal, setGoal] = useState('');
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.userTagId) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    Promise.all([getNotes(user.userTagId), getRoadmaps()])
      .then(async ([loadedNotes, roadmaps]) => {
        if (cancelled) return;
        const noteNodes = loadedNotes.filter((note) => note.type === 'note');
        setNotes(noteNodes);
        setSelectedNoteIds(new Set(noteNodes.slice(0, 10).map((note) => note.id)));
        setSavedRoadmaps(roadmaps);
        if (roadmaps[0]) {
          const roadmap = await getRoadmap(roadmaps[0].id);
          if (!cancelled) {
            setSelectedRoadmap(roadmap);
            setGoal(roadmap.goal);
          }
        }
      })
      .catch((loadError: unknown) => {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : 'Failed to load study data');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.userTagId]);

  const openRoadmap = useCallback(async (roadmap: RoadmapSummary) => {
    setError(null);
    setLoading(true);
    try {
      const selected = await getRoadmap(roadmap.id);
      setSelectedRoadmap(selected);
      setGoal(selected.goal);
    } catch (loadError: unknown) {
      setError(loadError instanceof Error ? loadError.message : 'Failed to open roadmap');
    } finally {
      setLoading(false);
    }
  }, []);

  const startNewRoadmap = () => {
    setSelectedRoadmap(null);
    setGoal('');
    setError(null);
  };

  const toggleNote = (id: string) => {
    const next = new Set(selectedNoteIds);
    if (next.has(id)) next.delete(id);
    else if (next.size < 10) next.add(id);
    else {
      setError('Choose up to 10 notes.');
      return;
    }
    setSelectedNoteIds(next);
  };

  const handleGenerate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (goal.trim().length < 3) {
      setError('Enter what you want to learn.');
      return;
    }

    setGenerating(true);
    setError(null);
    try {
      const selectedNotes = notes
        .filter((note) => selectedNoteIds.has(note.id))
        .map((note) => ({ name: note.name, content: note.content ?? '' }));
      const roadmap = await generateStudyRoadmap(goal.trim(), selectedNotes);
      setSelectedRoadmap(roadmap);
      setSavedRoadmaps((current) => [roadmap, ...current]);
    } catch (generationError: unknown) {
      setError(generationError instanceof Error ? generationError.message : 'Failed to generate roadmap');
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedRoadmap) return;
    try {
      await deleteRoadmap(selectedRoadmap.id);
      const remaining = savedRoadmaps.filter((roadmap) => roadmap.id !== selectedRoadmap.id);
      setSavedRoadmaps(remaining);
      setSelectedRoadmap(null);
      if (remaining[0]) await openRoadmap(remaining[0]);
    } catch (deleteError: unknown) {
      setError(deleteError instanceof Error ? deleteError.message : 'Failed to delete roadmap');
    }
  };

  return (
    <main className="flex h-full min-h-0 w-full gap-4 overflow-hidden bg-[#0b0f19] p-5 text-slate-200">
      <aside className="flex w-56 shrink-0 flex-col overflow-hidden rounded-xl border border-slate-800/80 bg-[#111625] shadow-xl">
        <div className="flex h-12 items-center justify-between border-b border-slate-800/80 px-3">
          <h1 className="text-sm font-semibold text-white">Roadmaps</h1>
          <button
            type="button"
            onClick={startNewRoadmap}
            aria-label="New roadmap"
            title="New roadmap"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <Plus size={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {savedRoadmaps.map((roadmap) => (
            <div key={roadmap.id} className="mb-1">
              <button
                type="button"
                onClick={() => void openRoadmap(roadmap)}
                className={`w-full rounded-lg px-2.5 py-2 text-left transition-colors ${
                  selectedRoadmap?.id === roadmap.id
                    ? 'border border-indigo-500/30 bg-indigo-500/15 text-white'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
              >
                <span className="block truncate text-xs font-medium">{roadmap.title}</span>
                <span className="mt-1 block truncate text-[10px] text-slate-500">{roadmap.goal}</span>
              </button>
            </div>
          ))}
          {!loading && savedRoadmaps.length === 0 && (
            <p className="px-2 py-3 text-xs text-slate-500">No saved roadmaps.</p>
          )}
        </div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-800/80 bg-[#111625] shadow-xl">
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-slate-800/80 px-4">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm font-medium text-slate-200">
              {selectedRoadmap?.title ?? 'New roadmap'}
            </span>
            {selectedRoadmap && (
              <span className="hidden shrink-0 items-center gap-1 text-xs text-slate-500 sm:flex">
                <Clock3 size={13} />
                {selectedRoadmap.estimatedDuration}
              </span>
            )}
          </div>
          {selectedRoadmap && (
            <button
              type="button"
              onClick={() => void handleDelete()}
              aria-label="Delete roadmap"
              title="Delete roadmap"
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-800 hover:text-white"
            >
              <Trash2 size={15} />
            </button>
          )}
        </header>
        <div className="relative min-h-0 flex-1">
          {selectedRoadmap ? (
            <RoadmapCanvas key={selectedRoadmap.id} roadmap={selectedRoadmap} />
          ) : loading ? (
            <div className="flex h-full items-center justify-center text-slate-500">
              <LoaderCircle size={18} className="animate-spin" />
            </div>
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-slate-500">
              Create a roadmap or choose a saved one.
            </div>
          )}
        </div>
      </section>

      <aside className="flex w-[300px] shrink-0 flex-col overflow-hidden rounded-xl border border-slate-800/80 bg-[#111625] shadow-xl">
        <form onSubmit={handleGenerate} className="flex min-h-0 flex-1 flex-col">
          <div className="border-b border-slate-800/80 p-3">
            <label htmlFor="roadmap-goal" className="text-xs font-medium text-slate-300">
              What do you want to learn?
            </label>
            <textarea
              id="roadmap-goal"
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              maxLength={2000}
              rows={4}
              placeholder="Enter a topic, target or deadline."
              className="mt-2 w-full resize-none rounded-lg border border-slate-700 bg-[#0b0f19] px-3 py-2 text-xs leading-5 text-white outline-none placeholder:text-slate-600 focus:border-indigo-400"
            />
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex h-10 shrink-0 items-center justify-between px-3">
              <span className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                <BookOpen size={14} />
                Notes
              </span>
              <span className="text-[10px] text-slate-500">{selectedNoteIds.size}/10</span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
              {notes.map((note) => (
                <label key={note.id} className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-2 hover:bg-slate-800/50">
                  <input
                    type="checkbox"
                    checked={selectedNoteIds.has(note.id)}
                    onChange={() => toggleNote(note.id)}
                    className="mt-0.5 accent-indigo-400"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-xs text-slate-300">{note.name}</span>
                    <span className="mt-0.5 block line-clamp-2 text-[10px] leading-4 text-slate-600">
                      {note.content?.trim() || 'Empty note'}
                    </span>
                  </span>
                </label>
              ))}
              {!loading && notes.length === 0 && (
                <p className="px-2 py-2 text-xs text-slate-500">No notes.</p>
              )}
            </div>
          </div>

          {error && <p role="alert" className="px-3 py-2 text-xs text-red-300">{error}</p>}
          <div className="border-t border-slate-800/80 p-3">
            <button
              type="submit"
              disabled={generating || loading || goal.trim().length < 3}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-500 px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {generating && <LoaderCircle size={14} className="animate-spin" />}
              {generating ? 'Generating…' : 'Generate roadmap'}
            </button>
          </div>
        </form>
      </aside>
    </main>
  );
}
