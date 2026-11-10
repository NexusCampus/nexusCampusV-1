import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { MyNavbar } from '../Pages/platform/navigation/navbar';
import { MySidebare } from '../Pages/platform/navigation/sidebare';
import { AiCopilot } from '../Pages/study/notesPage/components/AiCopilot';
import type { FileNode } from '../Pages/study/notesPage/components/NoteBrowser';
import { getNotes } from '../api/study/NotesApi';
import { useAuth } from '../context/auth/AuthContext';

export function DashboardLayout() {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isCopilotOpen, setIsCopilotOpen] = useState(false);
  const { user } = useAuth();
  const [userNotes, setUserNotes] = useState<FileNode[]>([]);
  const [notesLoading, setNotesLoading] = useState(false);
  const [notesError, setNotesError] = useState<string | null>(null);
  const pathname = useLocation().pathname;
  const isNotesPage = pathname === '/notes';
  const [isNotesCopilotOpen, setIsNotesCopilotOpen] = useState(true);
  const isFixedCanvas = ['/ai-roadmap', '/notes', '/Live-Study-Rooms', '/live-study-rooms'].includes(pathname);

  useEffect(() => {
    if (!user?.userTagId) {
      setUserNotes([]);
      setNotesError(null);
      setNotesLoading(false);
      return;
    }

    let active = true;
    setNotesLoading(true);
    setNotesError(null);
    void getNotes(user.userTagId)
      .then((notes) => {
        if (active) setUserNotes(notes);
      })
      .catch((error: unknown) => {
        if (active) {
          setNotesError(error instanceof Error ? error.message : 'Failed to load notes');
        }
      })
      .finally(() => {
        if (active) setNotesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.userTagId]);

  return (
    <>
      <MyNavbar
        copilotControlsId={isNotesPage ? 'notes-copilot' : 'floating-copilot'}
        isCopilotOpen={isNotesPage ? isNotesCopilotOpen : isCopilotOpen}
        onToggleCopilot={() => {
          if (isNotesPage) {
            setIsNotesCopilotOpen((prev) => !prev);
          } else {
            setIsCopilotOpen((prev) => !prev);
          }
        }}
        onToggleSidebar={() => setIsSidebarCollapsed((prev) => !prev)}
      />
      <MySidebare
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
      />
      <main className={`relative w-full bg-bg-main ${
        isFixedCanvas
          ? 'h-screen overflow-hidden pt-topbar-height'
          : 'min-h-screen px-gutter-desktop pb-space-2xl pt-topbar-height'
      }`}>
        <div className={`flex w-full flex-col ${isFixedCanvas ? 'h-full min-h-0' : ''}`}>
          <div className="flex flex-col gap-space-xl"></div>
          <div
            className={`transition-all duration-300 ease-in-out ${isSidebarCollapsed ? 'pl-[72px]' : 'pl-sidebar-width'
              } ${isFixedCanvas ? 'h-full min-h-0' : ''
              }`}
          >
            <Outlet context={{
              isNotesCopilotOpen,
              onCloseNotesCopilot: () => setIsNotesCopilotOpen(false),
            }} />
          </div>
        </div>
      </main>
      {!isNotesPage && isCopilotOpen && (
        <section
          aria-label="Copilot chat"
          className="fixed bottom-4 right-4 z-50 h-[min(500px,calc(100dvh-6rem))] w-[min(360px,calc(100vw-2rem))] overflow-hidden shadow-2xl"
          id="floating-copilot"
          role="dialog"
        >
          <AiCopilot
            activeNoteId="Global"
            notes={userNotes.filter((note) => note.type === 'note')}
            notesLoading={notesLoading}
            notesError={notesError}
            profileAvatarUrl={user?.avatarUrl}
            profileName={user?.username}
            selectedModel="openrouter/auto"
            onClose={() => setIsCopilotOpen(false)}
          />
        </section>
      )}
    </>
  );
}
