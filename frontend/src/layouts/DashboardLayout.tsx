import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { MyNavbar } from '../Pages/platform/navigation/navbar';
import { MySidebare } from '../Pages/platform/navigation/sidebare';

export function DashboardLayout() {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const isAiRoadmap = useLocation().pathname === '/ai-roadmap';

  return (
    <>
      <MyNavbar onToggleSidebar={() => setIsSidebarCollapsed((prev) => !prev)} />
      <MySidebare
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
      />
      <main className={`relative w-full bg-bg-main ${
        isAiRoadmap
          ? 'h-screen overflow-hidden pt-topbar-height'
          : 'min-h-screen px-gutter-desktop pb-space-2xl pt-topbar-height'
      }`}>
        <div className={`flex w-full flex-col ${isAiRoadmap ? 'h-full min-h-0' : ''}`}>
          <div className="flex flex-col gap-space-xl"></div>
          <div
            className={`transition-all duration-300 ease-in-out ${isSidebarCollapsed ? 'pl-[72px]' : 'pl-sidebar-width'
              } ${isAiRoadmap ? 'h-full min-h-0' : ''
              }`}
          >
            <Outlet />
          </div>
        </div>
      </main>
    </>
  );
}
