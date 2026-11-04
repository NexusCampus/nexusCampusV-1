import { useState } from "react";
import { NavLink } from "react-router-dom";

interface NavItemProps {
    icon: string;
    label: string;
    path?: string;
    end?: boolean;
    isCollapsed?: boolean;
}

const NavItem = ({ icon, label, path = '/', end = false, isCollapsed = false }: NavItemProps) => {
    const baseClasses = isCollapsed
        ? "flex items-center justify-center p-2 rounded-lg transition-colors group relative"
        : "flex items-center gap-space-sm px-space-sm py-2 rounded-lg transition-colors";

    return (
        <NavLink
            className={({ isActive }) => `${baseClasses} 
            ${isActive
                    ? "bg-primary-container text-on-primary-container font-semibold"
                    : "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"}`}
            data-path={path}
            to={path}
            end={end}
            title={label}
        >
            <span className="material-symbols-outlined text-headline-sm shrink-0">{icon}</span>
            {!isCollapsed && <span className="font-body-md text-body-md truncate">{label}</span>}
        </NavLink>
    );
};

interface MySidebareProps {
    isCollapsed?: boolean;
    onToggleCollapse?: () => void;
}

export function MySidebare({ isCollapsed: controlledCollapsed, onToggleCollapse }: MySidebareProps = {}) {
    const [internalCollapsed, setInternalCollapsed] = useState(false);
    const isCollapsed = controlledCollapsed !== undefined ? controlledCollapsed : internalCollapsed;

    const handleToggle = () => {
        if (onToggleCollapse) {
            onToggleCollapse();
        } else {
            setInternalCollapsed((prev) => !prev);
        }
    };

    return (
        <aside
            className={`fixed left-0 top-topbar-height bottom-0 bg-bg-surface/90 backdrop-blur-md z-30 flex flex-col justify-between py-space-md overflow-y-auto transition-all duration-300 ease-in-out ${isCollapsed ? "w-[72px] px-2" : "w-sidebar-width px-space-sm"
                }`}
        >
            <div className="space-y-space-md">
                <div className={`flex items-center ${isCollapsed ? "justify-center" : "justify-between px-space-sm"}`}>
                    {!isCollapsed && (
                        <span className="font-label-sm text-label-sm text-text-muted uppercase tracking-wider truncate">
                            Navigation
                        </span>
                    )}
                    <button
                        aria-label={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
                        className="p-1 rounded text-text-muted hover:text-text-main hover:bg-surface-container-high transition-colors cursor-pointer flex items-center justify-center"
                        title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                        type="button"
                        onClick={handleToggle}
                    >
                        <span className="material-symbols-outlined text-label-md">
                            {isCollapsed ? "dock_to_left" : "dock_to_right"}
                        </span>
                    </button>
                </div>

                <nav className="flex flex-col gap-1" data-active-classes="bg-primary-container text-on-primary-container font-semibold rounded-lg">
                    <NavItem icon="grid_view" label="Dashboard" path="/" end isCollapsed={isCollapsed} />
                    <NavItem icon="route" label="AI Roadmap & Tracks" path="/ai-roadmap" isCollapsed={isCollapsed} />
                    <NavItem icon="edit_note" label="Notes & AI Studio" path="/notes" isCollapsed={isCollapsed} />
                    <NavItem icon="groups" label="Live Study Rooms" path="/Live-Study-Rooms" isCollapsed={isCollapsed} />
                    <NavItem icon="calendar_today" label="Schedule" path="/schedule" isCollapsed={isCollapsed} />
                    <NavItem icon="shield" label="SOC & Fail2ban" path="/SOC-Fail2ban" isCollapsed={isCollapsed} />
                    <NavItem icon="block" label="IP Blacklist & Access" path="/Access" isCollapsed={isCollapsed} />
                    <NavItem icon="person" label="Profile & Friends" path="/Profile-Friends" isCollapsed={isCollapsed} />
                </nav>
            </div>

            <div className="space-y-space-xs pt-space-md">
                <div className="flex flex-col gap-1">
                    <NavItem icon="settings" label="Settings" path="/settings" isCollapsed={isCollapsed} />
                    <NavItem icon="help" label="Help & Docs" path="/help-and-documentation" isCollapsed={isCollapsed} />
                </div>
            </div>
        </aside>
    );
}
