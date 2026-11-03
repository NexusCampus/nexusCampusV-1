import { useNavigate } from 'react-router-dom';
import type { AuthUser } from '../../../../types/auth/auth';

interface WelcomeProps {
    user: AuthUser;
}

export function MyWelcome({ user }: WelcomeProps) {
    const navigate = useNavigate();

    return (
        <div
            className="relative overflow-hidden rounded-xl bg-surface-container/80 backdrop-blur-md p-space-lg shadow-xl">
            <div
                className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-primary-container/15 blur-3xl">
            </div>
            <div
                className="pointer-events-none absolute -left-20 -bottom-20 h-72 w-72 rounded-full bg-secondary/10 blur-3xl">
            </div>
            <div
                className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-space-lg">
                <div className="flex flex-col gap-space-xs">
                    <div className="flex flex-wrap items-center gap-space-sm">
                        <span
                            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-container-highest text-secondary font-code-sm text-code-sm">
                            <span className="h-1.5 w-1.5 rounded-full bg-secondary"></span>
                            {user.role}
                        </span>
                        <div
                            className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-tertiary-container/15 text-tertiary font-label-sm text-label-sm">
                            <span className="">🔥</span>
                            <span className="font-semibold text-tertiary">{user.email}</span>
                        </div>
                    </div>
                    <h1 className="font-headline-xl text-headline-xl text-text-main tracking-tight mt-1">
                        Welcome back, {user.username}
                    </h1>
                    <div className="flex items-center gap-space-md font-body-md text-body-md text-text-muted">
                        <span className="flex items-center gap-1">
                            <span
                                className="material-symbols-outlined text-label-md text-primary">schedule</span>
                            <span className="font-code-md text-code-md text-primary font-medium tracking-wide">Your personal study planner</span>
                        </span>
                        <span className="">•</span>
                        <span className="text-on-surface-variant">Your schedule and tasks</span>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-space-sm shrink-0">
                    <button
                        onClick={() => navigate('/live-study-rooms')}
                        className="group relative flex items-center gap-space-xs px-space-md py-2.5 rounded-lg bg-surface-container-high text-on-surface hover:bg-surface-bright transition-all shadow-md active:scale-95 cursor-pointer"
                        type="button">
                        <span
                            className="material-symbols-outlined text-headline-sm text-secondary group-hover:rotate-12 transition-transform">meeting_room</span>
                        <span className="font-label-md text-label-md">Study rooms</span>
                    </button>
                    <button
                        onClick={() => navigate('/ai-roadmap')}
                        className="flex items-center gap-space-xs px-space-md py-2.5 rounded-lg bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary transition-all shadow-md active:scale-95 cursor-pointer"
                        type="button">
                        <span className="material-symbols-outlined text-headline-sm">neurology</span>
                        <span className="font-label-md text-label-md font-semibold">New AI Study Sprint</span>
                        <span className="material-symbols-outlined text-label-md">arrow_forward</span>
                    </button>
                </div>
            </div>
        </div>
    );
}
