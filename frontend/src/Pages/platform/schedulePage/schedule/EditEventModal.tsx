import React, { useState, useEffect } from "react";
import type { ScheduleItem } from "../../../../api/platform/api";

interface EditEventModalProps {
  isOpen: boolean;
  item: ScheduleItem | null;
  onClose: () => void;
  onUpdate: (id: string | number, updated: Partial<ScheduleItem>) => Promise<void>;
}

export function EditEventModal({
  isOpen,
  item,
  onClose,
  onUpdate,
}: EditEventModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startTime, setStartTime] = useState("10:00 AM");
  const [duration, setDuration] = useState("60 Mins");
  const [tag, setTag] = useState("rust");
  const [status, setStatus] = useState("upcoming");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (item) {
      setTitle(item.title || item.name || "");
      setDescription(item.description || "");
      setStartTime(item.start_time || item.startTime || "10:00 AM");
      setDuration(item.duration || "60 Mins");
      setTag(item.tag || "rust");
      setStatus(item.status || "upcoming");
      if (item.date) {
        setDate(item.date.includes("T") ? item.date.split("T")[0] : item.date);
      } else {
        setDate(new Date().toISOString().split("T")[0]);
      }
    }
  }, [item]);

  if (!isOpen || !item) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await onUpdate(item.id, {
        title,
        name: title,
        description,
        start_time: startTime,
        startTime,
        duration,
        tag,
        status,
        date,
      });
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Could not update this task.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-lg rounded-2xl bg-surface-container-high border border-white/10 p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-secondary text-2xl">edit_note</span>
            <h2 className="font-headline-md text-headline-md text-text-main">Update Schedule Task</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-text-muted hover:text-text-main hover:bg-surface-bright transition-colors"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {submitError && <p role="alert" className="text-error">{submitError}</p>}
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
                onChange={(e) => setDate(e.target.value)}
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
                onChange={(e) => setStartTime(e.target.value)}
                placeholder="10:00 AM"
                className="w-full px-3 py-2 rounded-lg bg-bg-input text-on-surface border border-white/10 focus:border-primary outline-none font-code-sm text-code-sm"
              />
            </div>
            <div>
              <label className="block font-label-md text-label-md text-text-muted mb-1">
                Duration
              </label>
              <input
                type="text"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="60 Mins"
                className="w-full px-3 py-2 rounded-lg bg-bg-input text-on-surface border border-white/10 focus:border-primary outline-none font-code-sm text-code-sm"
              />
            </div>
          </div>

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
                Status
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
              className="flex items-center gap-2 px-5 py-2 rounded-lg bg-secondary text-on-secondary hover:bg-secondary/90 font-semibold transition-all shadow-md active:scale-95 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-sm">save</span>
              <span>{isSubmitting ? "Updating..." : "Update Task"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
