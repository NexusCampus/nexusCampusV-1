import type { ScheduleItem } from "../../../../api/platform/api";

interface ScheduleWeekGridProps {
  items: ScheduleItem[];
  currentDate: Date;
  onToggleStatus: (item: ScheduleItem) => void;
  onDeleteItem: (id: string | number) => void;
  onEditItem?: (item: ScheduleItem) => void;
}

function getWeekDays(baseDate: Date) {
  const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const current = new Date(baseDate);
  const day = current.getDay();
  const diffToMonday = current.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(current);
  monday.setDate(diffToMonday);

  const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const todayStr = dateKey(new Date());
  const days = [];

  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const isoDate = dateKey(d);
    days.push({
      key: dayNames[i],
      dateNum: d.getDate().toString(),
      isoDate,
      isToday: isoDate === todayStr,
      fullDisplay: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    });
  }
  return days;
}

export function ScheduleWeekGrid({
  items,
  currentDate,
  onToggleStatus,
  onDeleteItem,
  onEditItem,
}: ScheduleWeekGridProps) {
  const days = getWeekDays(currentDate);

  const getTagColor = (tag?: string) => {
    switch (tag) {
      case "rust":
        return "border-primary/60 bg-primary/10 text-primary";
      case "distributed-systems":
        return "border-secondary/60 bg-secondary/10 text-secondary";
      case "algorithms":
        return "border-tertiary/60 bg-tertiary/10 text-tertiary";
      case "soc-security":
        return "border-error/60 bg-error/10 text-error";
      default:
        return "border-surface-variant bg-surface-container text-text-muted";
    }
  };

  return (
    <div className="rounded-xl bg-surface-container-low border border-white/5 shadow-xl overflow-hidden">
      {/* Week Header */}
      <div className="grid grid-cols-7 border-b border-white/10 bg-surface-container/60">
        {days.map((d) => (
          <div
            key={d.isoDate}
            className={`p-3 text-center border-r border-white/5 last:border-r-0 ${
              d.isToday ? "bg-primary-container/10" : ""
            }`}
          >
            <span className="font-label-sm text-label-sm uppercase tracking-wider text-text-muted block">
              {d.key}
            </span>
            <span
              className={`inline-block mt-1 font-headline-sm text-headline-sm ${
                d.isToday
                  ? "h-8 w-8 leading-8 rounded-full bg-primary text-on-primary font-bold shadow-md"
                  : "text-text-main"
              }`}
            >
              {d.dateNum}
            </span>
          </div>
        ))}
      </div>

      {/* Week Day Columns */}
      <div className="grid grid-cols-1 md:grid-cols-7 min-h-[460px] divide-y md:divide-y-0 md:divide-x divide-white/5">
        {days.map((d) => {
          const dayItems = items.filter((item) => {
            if (!item.date) return false;
            const itemDateStr = item.date.includes("T")
              ? item.date.split("T")[0]
              : item.date;
            return itemDateStr === d.isoDate;
          });

          return (
            <div
              key={d.isoDate}
              className={`p-3 flex flex-col gap-3 min-h-[140px] transition-colors ${
                d.isToday ? "bg-primary-container/5" : "hover:bg-surface-container/20"
              }`}
            >
              <div className="md:hidden flex items-center justify-between pb-1 border-b border-white/5">
                <span className="font-label-md text-label-md text-text-main">
                  {d.key} {d.fullDisplay}
                </span>
                {d.isToday && (
                  <span className="font-code-sm text-code-sm text-primary font-bold">
                    TODAY
                  </span>
                )}
              </div>

              {dayItems.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-text-muted/30 font-code-sm text-code-sm italic py-4">
                  No tasks
                </div>
              ) : (
                dayItems.slice(-5).reverse().map((item) => {
                  const isNow = item.status === "now";
                  const isFinished = item.status === "finished";

                  return (
                    <div
                      key={item.id}
                      className={`group relative p-3 rounded-xl border transition-all shadow-sm ${getTagColor(
                        item.tag
                      )} ${
                        isNow
                          ? "ring-1 ring-primary shadow-lg shadow-primary/10"
                          : "hover:scale-[1.02]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="font-code-sm text-code-sm font-semibold opacity-90">
                          {item.start_time}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => onToggleStatus(item)}
                            title="Toggle status"
                            className="p-1 rounded hover:bg-white/10 transition-colors"
                          >
                            <span className="material-symbols-outlined text-sm">
                              {isFinished
                                ? "check_circle"
                                : isNow
                                ? "play_circle"
                                : "radio_button_unchecked"}
                            </span>
                          </button>
                          {onEditItem && (
                            <button
                              onClick={() => onEditItem(item)}
                              title="Edit event"
                              className="p-1 rounded hover:bg-secondary/20 hover:text-secondary transition-colors opacity-0 group-hover:opacity-100"
                            >
                              <span className="material-symbols-outlined text-sm">edit</span>
                            </button>
                          )}
                          <button
                            onClick={() => onDeleteItem(item.id)}
                            title="Delete event"
                            className="p-1 rounded hover:bg-error/20 hover:text-error transition-colors opacity-0 group-hover:opacity-100"
                          >
                            <span className="material-symbols-outlined text-sm">delete</span>
                          </button>
                        </div>
                      </div>

                      <h4
                        className={`font-label-md text-label-md font-semibold text-text-main leading-snug line-clamp-2 ${
                          isFinished ? "line-through opacity-70" : ""
                        }`}
                      >
                        {item.title}
                      </h4>

                      {item.description && (
                        <p className="mt-1 font-body-sm text-body-sm text-text-muted line-clamp-2">
                          {item.description}
                        </p>
                      )}

                      <div className="mt-2.5 flex items-center justify-between gap-1 pt-1.5 border-t border-white/10">
                        <span className="font-code-sm text-code-sm opacity-80">
                          {item.duration}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-bold font-code-sm ${
                            isFinished
                              ? "bg-secondary/20 text-secondary"
                              : isNow
                              ? "bg-primary text-on-primary animate-pulse"
                              : "bg-surface-container-highest text-text-muted"
                          }`}
                        >
                          {isFinished ? "Done" : isNow ? "Active" : "Upcoming"}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
