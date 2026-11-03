import { useState } from "react";
import type { ScheduleItem } from "../../../../api/platform/api";

interface ScheduleTaskListProps {
  items: ScheduleItem[];
  onToggleStatus: (item: ScheduleItem) => void;
  onDeleteItem: (id: string | number) => void;
  onEditItem?: (item: ScheduleItem) => void;
  onShowDetail?: (item: ScheduleItem) => void;
  onOpenNewTaskModal: () => void;
}

export function ScheduleTaskList({
  items,
  onToggleStatus,
  onDeleteItem,
  onEditItem,
  onShowDetail,
  onOpenNewTaskModal,
}: ScheduleTaskListProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const completedCount = items.filter((i) => i.status === "finished").length;
  const inProgressCount = items.filter((i) => i.status === "now").length;
  const upcomingCount = items.filter((i) => i.status === "upcoming").length;

  const filteredItems = items.filter((item) => {
    const matchesSearch =
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.description && item.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (item.tag && item.tag.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "active" && item.status === "now") ||
      (statusFilter === "finished" && item.status === "finished") ||
      (statusFilter === "upcoming" && item.status === "upcoming");

    return matchesSearch && matchesStatus;
  });

  return (
    <div className="rounded-xl bg-surface-container/80 backdrop-blur-md p-space-lg shadow-xl space-y-5">
      {/* Summary stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-xl bg-surface-container-high/60 border border-white/5 flex items-center justify-between">
          <div>
            <span className="font-label-sm text-label-sm text-text-muted block">Active Now</span>
            <span className="font-headline-lg text-headline-lg text-primary font-bold">
              {inProgressCount}
            </span>
          </div>
          <span className="p-2 rounded-lg bg-primary/10 text-primary material-symbols-outlined">
            play_circle
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-surface-container-high/60 border border-white/5 flex items-center justify-between">
          <div>
            <span className="font-label-sm text-label-sm text-text-muted block">Completed</span>
            <span className="font-headline-lg text-headline-lg text-secondary font-bold">
              {completedCount}
            </span>
          </div>
          <span className="p-2 rounded-lg bg-secondary/10 text-secondary material-symbols-outlined">
            check_circle
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-surface-container-high/60 border border-white/5 flex items-center justify-between">
          <div>
            <span className="font-label-sm text-label-sm text-text-muted block">Upcoming</span>
            <span className="font-headline-lg text-headline-lg text-text-main font-bold">
              {upcomingCount}
            </span>
          </div>
          <span className="p-2 rounded-lg bg-surface-container-highest text-text-muted material-symbols-outlined">
            schedule
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <span className="material-symbols-outlined absolute left-3 top-2.5 text-text-muted text-sm">
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search schedule tasks or tags..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-bg-input text-on-surface border border-white/10 font-body-sm text-body-sm outline-none focus:border-primary"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-surface-container-high text-on-surface border border-white/10 font-label-md text-label-md outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Now</option>
            <option value="upcoming">Upcoming</option>
            <option value="finished">Completed</option>
          </select>
          <button
            onClick={onOpenNewTaskModal}
            className="px-3 py-2 rounded-lg bg-primary-container text-on-primary-container font-label-md text-label-md font-semibold hover:bg-primary hover:text-on-primary transition-all flex items-center gap-1 shadow-sm"
          >
            <span className="material-symbols-outlined text-sm">add</span>
            <span>Add Task</span>
          </button>
        </div>
      </div>

      {/* Task List */}
      <div className="space-y-3">
        {filteredItems.length === 0 ? (
          <div className="text-center py-10 rounded-xl bg-surface-container-lowest/40 text-text-muted font-body-md text-body-md">
            No schedule tasks found matching your filter.
          </div>
        ) : (
          filteredItems.map((item) => {
            const isFinished = item.status === "finished";
            const isNow = item.status === "now";
            return (
              <div
                key={item.id}
                className={`flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 rounded-xl border transition-all gap-3 ${isNow
                    ? "bg-primary-container/10 border-primary/40 shadow-md ring-1 ring-primary/20"
                    : isFinished
                      ? "bg-surface-container-high/30 border-white/5 opacity-80"
                      : "bg-surface-container-high/50 border-white/5 hover:bg-surface-container-high"
                  }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    onClick={() => onToggleStatus(item)}
                    className={`mt-0.5 p-1 rounded-full border transition-all shrink-0 ${isFinished
                        ? "bg-secondary text-on-secondary border-secondary"
                        : isNow
                          ? "bg-primary text-on-primary border-primary animate-pulse"
                          : "border-white/20 text-transparent hover:border-primary"
                      }`}
                  >
                    <span className="material-symbols-outlined text-sm block">
                      {isFinished ? "check" : isNow ? "play_arrow" : "check"}
                    </span>
                  </button>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-headline-sm text-headline-sm font-semibold truncate ${isFinished
                            ? "line-through text-text-muted"
                            : "text-text-main"
                          }`}
                      >
                        {item.title}
                      </span>

                      {item.tag && (
                        <span className="px-2 py-0.5 rounded text-[11px] font-code-sm bg-surface-container-lowest text-primary">
                          #{item.tag}
                        </span>
                      )}

                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase font-code-sm ${isFinished
                            ? "bg-secondary/20 text-secondary"
                            : isNow
                              ? "bg-primary text-on-primary"
                              : "bg-surface-container-highest text-text-muted"
                          }`}
                      >
                        {item.badge_label || item.status}
                      </span>
                    </div>

                    {item.description && (
                      <p className="font-body-sm text-body-sm text-text-muted mt-1">
                        {item.description}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                  <div className="text-right">
                    <span className="font-code-sm text-code-sm text-text-main font-semibold block">
                      {item.start_time}
                    </span>
                    <span className="font-code-sm text-code-sm text-text-muted">
                      {item.date ? new Date(item.date).toLocaleDateString() : "Date unavailable"}
                    </span>
                  </div>

                  {onEditItem && (
                    <button
                      onClick={() => onEditItem(item)}
                      title="Edit task"
                      className="p-1.5 rounded-lg text-text-muted hover:text-secondary hover:bg-secondary/10 transition-colors"
                    >
                      <span className="material-symbols-outlined text-sm">edit</span>
                    </button>
                  )}

                  <button
                    onClick={() => onDeleteItem(item.id)}
                    title="Delete item"
                    className="p-1.5 rounded-lg text-text-muted hover:text-error hover:bg-error/10 transition-colors"
                  >
                    <span className="material-symbols-outlined text-sm">delete</span>
                  </button>

                  {onShowDetail && (
                    <button
                      onClick={() => onShowDetail(item)}
                      title="details"
                      className="p-1.5 rounded-lg text-text-muted hover:text-secondary hover:bg-secondary/10 transition-colors"
                    >
                      <span className="material-symbols-outlined text-sm">visibility</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
