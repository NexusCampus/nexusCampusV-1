import type { ScheduleItem } from "../../../../api/platform/api";

interface ScheduleDayViewProps {
  items: ScheduleItem[];
  currentDate: Date;
  onToggleStatus: (item: ScheduleItem) => void;
  onDeleteItem: (id: string | number) => void;
  onEditItem?: (item: ScheduleItem) => void;
}

const HOURS = [
  "08:00 AM",
  "09:00 AM",
  "10:00 AM",
  "11:00 AM",
  "12:00 PM",
  "01:00 PM",
  "02:00 PM",
  "03:00 PM",
  "04:00 PM",
  "05:00 PM",
  "06:00 PM",
  "07:00 PM",
];

export function ScheduleDayView({
  items,
  currentDate,
  onToggleStatus,
  onDeleteItem,
  onEditItem,
}: ScheduleDayViewProps) {
  const formattedDay = currentDate.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const currentDateIso = currentDate.toISOString().split("T")[0];
  const dayItems = items.filter((item) => {
    if (!item.date) return false;
    const itemDateStr = item.date.includes("T")
      ? item.date.split("T")[0]
      : item.date;
    return itemDateStr === currentDateIso;
  });

  const activeCount = dayItems.filter((i) => i.status === "now").length;

  return (
    <div className="rounded-xl bg-surface-container-low border border-white/5 p-6 shadow-xl space-y-6">
      <div className="flex items-center justify-between pb-4 border-b border-white/10">
        <div>
          <h3 className="font-headline-md text-headline-md text-text-main">
            Daily Agenda • {formattedDay}
          </h3>
          <p className="font-body-sm text-body-sm text-text-muted">
            {dayItems.length === 0
              ? "No tasks scheduled for this day."
              : `${dayItems.length} task${dayItems.length > 1 ? "s" : ""} scheduled.`}
          </p>
        </div>
        {activeCount > 0 && (
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-secondary animate-pulse"></span>
            <span className="font-code-sm text-code-sm text-secondary">
              {activeCount} Active Task
            </span>
          </div>
        )}
      </div>

      <div className="space-y-4">
        {HOURS.map((hour) => {
          const hourNum = parseInt(hour.slice(0, 2), 10);
          const isPm = hour.includes("PM");

          const matchedItems = dayItems.filter((i) => {
            const timeStr = (i.start_time || i.startTime || "").trim().toLowerCase();
            if (!timeStr) return false;
            if (timeStr.includes(hour.toLowerCase())) return true;
            // Also check 1-digit hour like "9:00" vs "09:00"
            const hourWithoutZero = hourNum.toString();
            return (
              timeStr.startsWith(`${hourWithoutZero}:`) &&
              (isPm ? timeStr.includes("pm") : !timeStr.includes("pm") || timeStr.includes("am"))
            );
          });

          return (
            <div
              key={hour}
              className="flex items-start gap-4 p-2 rounded-lg hover:bg-surface-container/40 transition-colors"
            >
              <span className="w-20 font-code-sm text-code-sm text-text-muted shrink-0 pt-2">
                {hour}
              </span>

              <div className="flex-1 space-y-2">
                {matchedItems.length > 0 ? (
                  matchedItems.map((matchedItem) => (
                    <div
                      key={matchedItem.id}
                      className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        matchedItem.status === "now"
                          ? "bg-primary-container/15 border-primary/40 ring-1 ring-primary/30"
                          : matchedItem.status === "finished"
                          ? "bg-surface-container border-secondary/20 opacity-80"
                          : "bg-surface-container/70 border-white/10"
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-headline-sm text-headline-sm text-text-main">
                            {matchedItem.title}
                          </span>
                          {matchedItem.tag && (
                            <span className="px-2 py-0.5 rounded-full bg-surface-container-highest text-primary font-code-sm text-code-sm">
                              #{matchedItem.tag}
                            </span>
                          )}
                        </div>
                        {matchedItem.description && (
                          <p className="font-body-sm text-body-sm text-text-muted mt-1">
                            {matchedItem.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-code-sm text-code-sm text-text-muted bg-surface-container-lowest px-2 py-1 rounded">
                          {matchedItem.duration}
                        </span>
                        <button
                          onClick={() => onToggleStatus(matchedItem)}
                          className={`px-3 py-1.5 rounded-lg font-label-md text-label-md font-semibold transition-all flex items-center gap-1 ${
                            matchedItem.status === "finished"
                              ? "bg-secondary/20 text-secondary"
                              : matchedItem.status === "now"
                              ? "bg-primary text-on-primary"
                              : "bg-surface-container-high text-on-surface hover:bg-surface-bright"
                          }`}
                        >
                          <span className="material-symbols-outlined text-sm">
                            {matchedItem.status === "finished" ? "done_all" : "task_alt"}
                          </span>
                          <span>
                            {matchedItem.status === "finished"
                              ? "Completed"
                              : matchedItem.status === "now"
                              ? "In Progress"
                              : "Mark Done"}
                          </span>
                        </button>
                        {onEditItem && (
                          <button
                            onClick={() => onEditItem(matchedItem)}
                            title="Edit event"
                            className="p-1.5 rounded-lg text-text-muted hover:text-secondary hover:bg-secondary/10 transition-colors"
                          >
                            <span className="material-symbols-outlined text-sm">edit</span>
                          </button>
                        )}
                        <button
                          onClick={() => onDeleteItem(matchedItem.id)}
                          className="p-1.5 rounded-lg text-text-muted hover:text-error hover:bg-error/10 transition-colors"
                        >
                          <span className="material-symbols-outlined text-sm">delete</span>
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="h-9 border-b border-dashed border-white/5 flex items-center">
                    <span className="text-text-muted/20 text-xs font-code-sm">Available Block</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
