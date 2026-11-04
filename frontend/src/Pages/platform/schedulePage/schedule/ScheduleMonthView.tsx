import type { ScheduleItem } from "../../../../api/platform/api";

interface ScheduleMonthViewProps {
  items: ScheduleItem[];
  currentDate: Date;
}

export function ScheduleMonthView({ items, currentDate }: ScheduleMonthViewProps) {
  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth();

  const monthTitle = currentDate.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

  const numDays = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(currentYear, currentMonth, 1).getDay(); // 0 is Sun

  const daysInMonth = Array.from({ length: numDays }, (_, i) => i + 1);
  const weekDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const today = new Date();
  const isCurrentMonth =
    today.getFullYear() === currentYear && today.getMonth() === currentMonth;
  const todayDateNum = today.getDate();

  return (
    <div className="rounded-xl bg-surface-container-low border border-white/5 p-6 shadow-xl space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-white/10">
        <div>
          <h3 className="font-headline-md text-headline-md text-text-main">
            {monthTitle} Overview
          </h3>
          <p className="font-body-sm text-body-sm text-text-muted">
            Overview of scheduled tasks across the month
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full bg-primary/10 text-primary font-code-sm text-code-sm">
            Total Tasks: {items.length}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-2">
        {weekDays.map((wd) => (
          <div
            key={wd}
            className="text-center font-label-sm text-label-sm text-text-muted py-1 uppercase"
          >
            {wd}
          </div>
        ))}

        {/* Empty cells before month start */}
        {Array.from({ length: firstDayOfWeek }).map((_, i) => (
          <div
            key={`empty-start-${i}`}
            className="min-h-[70px] rounded-lg bg-surface-container-lowest/10"
          ></div>
        ))}

        {daysInMonth.map((day) => {
          const isToday = isCurrentMonth && day === todayDateNum;
          const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

          const dayItems = items.filter((item) => {
            if (!item.date) return false;
            const itemDateStr = item.date.includes("T")
              ? item.date.split("T")[0]
              : item.date;
            return itemDateStr === dateStr;
          });

          return (
            <div
              key={day}
              className={`min-h-[85px] p-2 rounded-lg border transition-all flex flex-col justify-between ${
                isToday
                  ? "bg-primary-container/10 border-primary/40 ring-1 ring-primary/30"
                  : "bg-surface-container/50 border-white/5 hover:border-white/10 hover:bg-surface-container"
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`font-label-md text-label-md ${
                    isToday ? "text-primary font-bold" : "text-text-muted"
                  }`}
                >
                  {day}
                </span>
                {dayItems.length > 0 && (
                  <span className="h-1.5 w-1.5 rounded-full bg-primary"></span>
                )}
              </div>

              <div className="space-y-1 mt-1">
                {dayItems.slice(0, 2).map((item) => (
                  <div
                    key={item.id}
                    className="truncate text-[10px] px-1.5 py-0.5 rounded bg-primary-container/20 text-primary font-code-sm"
                  >
                    {item.title}
                  </div>
                ))}
                {dayItems.length > 2 && (
                  <span className="text-[9px] text-text-muted block pl-1">
                    +{dayItems.length - 2} more
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
