import type { FileNode} from "../../Pages/study/notesPage/components/NoteBrowser";
const NOTES_API_URL: string = 'http://localhost:3000/api/study/notes';

export type NoteUpdate = {
  type: FileNode['type'];
  name?: string;
  content?: string;
  parentId?: string | null;
};

export type NoteCreate = {
  name: string;
  type: FileNode['type'];
  parentId: string | null;
};

export async function getNotes(userId: string): Promise<FileNode[]> {
  const response = await fetch(`${NOTES_API_URL}?user=${encodeURIComponent(userId)}`);
  if (!response.ok) throw new Error(`Failed to load notes (${response.status})`);
  return await response.json() as Promise<FileNode[]>;
}

export async function updateNote(
  id: string,
  userId: string,
  body: NoteUpdate,
): Promise<FileNode> {
  const response = await fetch(`${NOTES_API_URL}/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, userId }),
  });
  if (!response.ok) throw new Error(`Failed to update note (${response.status})`);
  return await response.json() as Promise<FileNode>;
}

export async function createNote(input: NoteCreate, userId: string): Promise<FileNode> {
  const response = await fetch(NOTES_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...input,
      userId,
      content: input.type === 'note' ? `# ${input.name}\n\nStart writing here...` : undefined,
    }),
  });
  if (!response.ok) throw new Error(`Failed to create ${input.type} (${response.status})`);
  return await response.json() as Promise<FileNode>;
}

export async function deleteNote(node: Pick<FileNode, 'id' | 'type'>, userId: string): Promise<void> {
  const response = await fetch(
    `${NOTES_API_URL}/${encodeURIComponent(node.id)}?user=${encodeURIComponent(userId)}&type=${node.type}`,
    { method: 'DELETE' },
  );
  if (!response.ok) throw new Error(`Failed to delete ${node.type} (${response.status})`);
}
