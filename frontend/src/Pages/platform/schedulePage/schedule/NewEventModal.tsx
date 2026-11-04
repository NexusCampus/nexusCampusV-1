import React, { useState } from "react";
import type { ScheduleItem } from "../../../../api/platform/api";

interface ConflictInfo {
  message: string;
  nextAvailableTime: string;
  nextAvailableDate?: string;
  conflictsWith: string;
}

interface NewEventModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (item: Partial<ScheduleItem>) => Promise<void>;
}

export function NewEventModal({ isOpen, onClose, onCreate }: NewEventModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startTime, setStartTime] = useState("10:00 AM");
  const [duration, setDuration] = useState("60 Mins");
  const [tag, setTag] = useState("rust");
  const [status, setStatus] = useState("upcoming");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [conflict, setConflict] = useState<ConflictInfo | null>(null);

  if (!isOpen) return null;

  const applyNextAvailable = () => {
    if (conflict?.nextAvailableTime) {
      setStartTime(conflict.nextAvailableTime);
      if (conflict.nextAvailableDate) setDate(conflict.nextAvailableDate);
      setConflict(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setIsSubmitting(true);
    setConflict(null);
    try {
      await onCreate({
        title,
        description,
        start_time: startTime,
        duration,
        tag,
        status,
        date,
      });
      setTitle("");
      setDescription("");
      onClose();
    } catch (err: unknown) {
      // Try to extract conflict info from the error response
      if (err instanceof Error) {
        try {
          // The API throws with message like "Failed to save task: Conflict"
          // but the actual 409 body has conflict details — re-fetch it
      const raw = (err as { responseBody?: unknown }).responseBody;
          if (raw && typeof raw === "object") {
            const body = raw as { message?: string; nextAvailableTime?: string; nextAvailableDate?: string; conflictsWith?: string };
            if (body.nextAvailableTime) {
              setConflict({
                message: body.message || "Time slot is already taken.",
                nextAvailableTime: body.nextAvailableTime,
                nextAvailableDate: body.nextAvailableDate,
                conflictsWith: body.conflictsWith || "another task",
              });
              return;
            }
          }
        } catch {
          // ignore parse errors
        }
      }
      // Re-throw so the parent toast can show the generic error
      throw err;
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-lg rounded-2xl bg-surface-container-high border border-white/10 p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-2xl">add_circle</span>
            <h2 className="font-headline-md text-headline-md text-text-main">New Schedule Event</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-text-muted hover:text-text-main hover:bg-surface-bright transition-colors"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block font-label-md text-label-md text-text-muted mb-1">
              Event Title *
            </label>
            <input
              required
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Distributed Consensus Lab"
              className="w-full px-3 py-2 rounded-lg bg-bg-input text-on-surface border border-white/10 focus:border-primary focus:ring-1 focus:ring-primary outline-none font-body-md text-body-md"
            />
          </div>

          <div>
            <label className="block font-label-md text-label-md text-text-muted mb-1">
              Description / Notes
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Key concepts, lab modules, or PR details..."
              className="w-full px-3 py-2 rounded-lg bg-bg-input text-on-surface border border-white/10 focus:border-primary focus:ring-1 focus:ring-primary outline-none font-body-md text-body-md"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-label-md text-label-md text-text-muted mb-1">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => { setDate(e.target.value); setConflict(null); }}
                className="w-full px-3 py-2 rounded-lg bg-bg-input text-on-surface border border-white/10 focus:border-primary outline-none font-code-sm text-code-sm"
              />
            </div>
            <div>
              <label className="block font-label-md text-label-md text-text-muted mb-1">
                Start Time
              </label>
              <input
                type="text"
                value={startTime}
                onChange={(e) => { setStartTime(e.target.value); setConflict(null); }}
                placeholder="10:00 AM"
                className={`w-full px-3 py-2 rounded-lg bg-bg-input text-on-surface border focus:ring-1 outline-none font-code-sm text-code-sm transition-colors ${
                  conflict
                    ? "border-error/60 focus:border-error focus:ring-error/30"
                    : "border-white/10 focus:border-primary"
                }`}
              />
            </div>
            <div>
              <label className="block font-label-md text-label-md text-text-muted mb-1">
                Duration
              </label>
              <input
                type="text"
                value={duration}
                onChange={(e) => { setDuration(e.target.value); setConflict(null); }}
                placeholder="60 Mins"
                className="w-full px-3 py-2 rounded-lg bg-bg-input text-on-surface border border-white/10 focus:border-primary outline-none font-code-sm text-code-sm"
              />
            </div>
          </div>

          {/* Conflict warning banner */}
          {conflict && (
            <div className="rounded-xl border border-error/40 bg-error/10 p-3 flex flex-col gap-2 animate-fadeIn">
              <div className="flex items-start gap-2">
                <span className="material-symbols-outlined text-error text-base mt-0.5">schedule</span>
                <div>
                  <p className="font-label-md text-label-md text-error font-semibold">
                    Time slot already taken
                  </p>
                  <p className="font-body-sm text-body-sm text-text-muted mt-0.5">
                    Conflicts with <span className="text-text-main font-semibold">"{conflict.conflictsWith}"</span>.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-surface-container px-3 py-2 border border-white/10">
                <span className="font-code-sm text-code-sm text-text-muted">
                  Next available:&nbsp;
                  <span className="text-secondary font-bold">{conflict.nextAvailableTime}</span>
                </span>
                <button
                  type="button"
                  onClick={applyNextAvailable}
                  className="flex items-center gap-1 px-3 py-1 rounded-lg bg-secondary/20 text-secondary hover:bg-secondary/30 font-label-sm text-label-sm transition-colors"
                >
                  <span className="material-symbols-outlined text-sm">auto_fix_high</span>
                  Use this time
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-label-md text-label-md text-text-muted mb-1">
                Tag / Category
              </label>
              <select
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-bg-input text-on-surface border border-white/10 focus:border-primary outline-none font-body-md text-body-md"
              >
                <option value="rust">#rust</option>
                <option value="distributed-systems">#distributed-systems</option>
                <option value="algorithms">#algorithms</option>
                <option value="soc-security">#soc-security</option>
                <option value="all">#general</option>
              </select>
            </div>
            <div>
              <label className="block font-label-md text-label-md text-text-muted mb-1">
                Initial Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-bg-input text-on-surface border border-white/10 focus:border-primary outline-none font-body-md text-body-md"
              >
                <option value="upcoming">Upcoming</option>
                <option value="now">In Progress (Active)</option>
                <option value="finished">Finished</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-surface-container hover:bg-surface-bright text-text-muted hover:text-text-main transition-colors font-label-md text-label-md"
            >
              Cancel
            </button>
            <button
              disabled={isSubmitting}
              type="submit"
              className="flex items-center gap-2 px-5 py-2 rounded-lg bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary font-semibold transition-all shadow-md active:scale-95 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-sm">check</span>
              <span>{isSubmitting ? "Creating..." : "Save Event"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
