import { useState } from "react";

interface ScheduleWelcomeProps {
  activeTag: string;
  onSelectTag: (tag: string) => void;
  viewMode: "month" | "week" | "day";
  onChangeViewMode: (mode: "month" | "week" | "day") => void;
  currentRangeText: string;
  onPrev: () => void;
  onNext: () => void;
  onOpenNewTaskModal: () => void;
}

export function ScheduleWelcome({
  activeTag,
  onSelectTag,
  viewMode,
  onChangeViewMode,
  currentRangeText,
  onPrev,
  onNext,
  onOpenNewTaskModal,
}: ScheduleWelcomeProps) {
  const [filterDropdownOpen, setFilterDropdownOpen] = useState(false);

  const tags = [
    { id: "all", label: "#all" },
    { id: "rust", label: "#rust" },
    { id: "distributed-systems", label: "#distributed-systems" },
    { id: "algorithms", label: "#algorithms" },
    { id: "soc-security", label: "#soc-security" },
  ];

  return (
    <div className="relative overflow-hidden rounded-xl bg-surface-container-low p-space-lg shadow-xl">
      <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-primary-container/15 blur-3xl pointer-events-none"></div>
      <div className="absolute -left-16 -bottom-20 h-52 w-52 rounded-full bg-secondary/10 blur-2xl pointer-events-none"></div>
      
      <div className="relative flex flex-col md:flex-row md:items-center md:justify-between gap-space-md">
        <div className="space-y-1">
          <h1 className="font-headline-lg text-headline-lg text-text-main tracking-tight">
            Schedule Planner
          </h1>
          <p className="font-body-md text-body-md text-text-muted">
            Organize and track your study tasks, lab blocks, and milestones
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-space-xs sm:gap-space-sm">
          {/* Tag filter dropdown for mobile */}
          <div className="relative">
            <button
              onClick={() => setFilterDropdownOpen(!filterDropdownOpen)}
              className="flex items-center gap-space-xs rounded-lg bg-surface-container px-space-sm py-2 font-body-md text-body-md text-text-main hover:bg-surface-container-high transition-all shadow-sm"
              type="button"
            >
              <span className="material-symbols-outlined text-headline-sm text-text-muted">tune</span>
              <span>Filter:</span>
              <span className="rounded bg-primary-container/20 px-1.5 py-0.5 font-code-sm text-code-sm text-primary font-semibold uppercase">
                {activeTag}
              </span>
            </button>

            {filterDropdownOpen && (
              <div className="absolute right-0 top-full mt-2 w-48 rounded-lg bg-surface-container-high border border-white/10 shadow-xl z-50 py-1">
                {tags.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => {
                      onSelectTag(t.id);
                      setFilterDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 font-code-sm text-code-sm flex items-center justify-between hover:bg-surface-bright transition-colors ${
                      activeTag === t.id ? "text-primary font-bold bg-primary/10" : "text-text-muted"
                    }`}
                  >
                    <span>{t.label}</span>
                    {activeTag === t.id && (
                      <span className="material-symbols-outlined text-sm">check</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* New Event / Task Button */}
          <button
            onClick={onOpenNewTaskModal}
            className="flex items-center gap-space-xs rounded-lg bg-primary-container px-space-md py-2 font-headline-sm text-headline-sm text-on-primary-container hover:bg-primary hover:text-on-primary transition-all shadow-md active:scale-95"
            type="button"
          >
            <span className="material-symbols-outlined text-headline-sm">add_circle</span>
            <span>+ New Task</span>
          </button>
        </div>
      </div>

      {/* Navigation bar with View switcher and Tag chips */}
      <div className="mt-space-lg flex flex-col md:flex-row md:items-center justify-between gap-space-sm pt-space-sm bg-surface-container-lowest/50 rounded-lg p-space-sm">
        <div className="flex items-center gap-space-sm">
          <div className="flex items-center rounded-lg bg-surface-container-high p-0.5">
            <button
              onClick={() => onChangeViewMode("month")}
              className={`rounded-md px-3 py-1 font-label-md text-label-md transition-colors ${
                viewMode === "month"
                  ? "bg-primary-container text-on-primary-container font-semibold shadow-sm"
                  : "text-text-muted hover:text-text-main"
              }`}
              type="button"
            >
              Month
            </button>
            <button
              onClick={() => onChangeViewMode("week")}
              className={`rounded-md px-3 py-1 font-label-md text-label-md transition-colors ${
                viewMode === "week"
                  ? "bg-primary-container text-on-primary-container font-semibold shadow-sm"
                  : "text-text-muted hover:text-text-main"
              }`}
              type="button"
            >
              Week
            </button>
            <button
              onClick={() => onChangeViewMode("day")}
              className={`rounded-md px-3 py-1 font-label-md text-label-md transition-colors ${
                viewMode === "day"
                  ? "bg-primary-container text-on-primary-container font-semibold shadow-sm"
                  : "text-text-muted hover:text-text-main"
              }`}
              type="button"
            >
              Day
            </button>
          </div>
          <div className="h-4 w-px bg-surface-variant"></div>
          <div className="flex items-center gap-1 text-text-main font-headline-sm text-headline-sm">
            <button
              onClick={onPrev}
              title="Previous"
              className="rounded p-1 hover:bg-surface-container-high text-text-muted hover:text-text-main transition-colors"
              type="button"
            >
              <span className="material-symbols-outlined text-body-lg">chevron_left</span>
            </button>
            <span className="px-2 font-headline-sm text-headline-sm select-none">{currentRangeText}</span>
            <button
              onClick={onNext}
              title="Next"
              className="rounded p-1 hover:bg-surface-container-high text-text-muted hover:text-text-main transition-colors"
              type="button"
            >
              <span className="material-symbols-outlined text-body-lg">chevron_right</span>
            </button>
          </div>
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap items-center gap-2">
          {tags.map((t) => (
            <button
              key={t.id}
              onClick={() => onSelectTag(t.id)}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-code-sm text-code-sm cursor-pointer transition-all ${
                activeTag === t.id
                  ? "bg-primary/20 text-primary font-semibold ring-1 ring-primary/40"
                  : "bg-surface-container text-text-muted hover:text-on-surface"
              }`}
              type="button"
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
