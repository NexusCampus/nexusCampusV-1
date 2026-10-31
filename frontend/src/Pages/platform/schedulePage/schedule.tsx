import { useState, useEffect } from "react";
import { ScheduleWelcome } from "./schedule/welcome";
import { ScheduleWeekGrid } from "./schedule/ScheduleWeekGrid";
import { ScheduleDayView } from "./schedule/ScheduleDayView";
import { ScheduleMonthView } from "./schedule/ScheduleMonthView";
import { ScheduleTaskList } from "./schedule/ScheduleTaskList";
import { NewEventModal } from "./schedule/NewEventModal";
import { ScheduleAPI, type ScheduleItem } from "../../../api/platform/api";
import { Heading1 } from "lucide-react";

export function MySchedule() {
  const [items, setItems] = useState<ScheduleItem[]>([]);
  const [activeTag, setActiveTag] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"month" | "week" | "day">("week");
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [schedules, setSchedules] = useState([]);

  const fetchSchedules = async () => {
    try {
      const res = await fetch('http://localhost:3000/api/schedule');
      const data = await res.json();
      console.log("connection success");
      setSchedules(data);
    } catch (err) {
      console.error(err);
    }
  };
  useEffect(() => {
    fetchSchedules();
  }, []);

  const loadItems = async (tag: string) => {
    try {
      const data = await ScheduleAPI.getAll(tag);
      setItems(data);
    } catch (err) {
      console.error("Failed to load schedule items", err);
    }
  };

  // Load schedule items on mount & on tag change
  useEffect(() => {
    loadItems(activeTag);
  }, [activeTag]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleSyncCalendar = async () => {
    setIsSyncing(true);
    try {
      const res = await ScheduleAPI.syncCalendar();
      showToast(res.message || "Calendar synced with CalDAV & Google!");
      await loadItems(activeTag);
    } catch {
      showToast("Sync completed locally.");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleCreateItem = async (newItem: Partial<ScheduleItem>) => {
    try {
      const created = await ScheduleAPI.create(newItem);
      setItems((prev) => [created, ...prev]);
      showToast(`Added event: "${created.title}"`);
    } catch (err) {
      console.error(err);
    }
  };

  const handleToggleStatus = async (item: ScheduleItem) => {
    const nextStatus =
      item.status === "upcoming"
        ? "now"
        : item.status === "now"
        ? "finished"
        : "upcoming";

    const nextBadge =
      nextStatus === "finished"
        ? "Finished"
        : nextStatus === "now"
        ? "In Progress"
        : "Upcoming";

    // Optimistic update
    setItems((prev) =>
      prev.map((i) =>
        i.id === item.id
          ? { ...i, status: nextStatus, badge_label: nextBadge }
          : i
      )
    );

    try {
      await ScheduleAPI.update(item.id, {
        status: nextStatus,
        badge_label: nextBadge,
      });
      showToast(`Updated status to ${nextBadge}`);
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteItem = async (id: number) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
    try {
      await ScheduleAPI.delete(id);
      showToast("Event removed from schedule");
    } catch (err) {
      console.error(err);
    }
  };

  // Date range title calculation based on offset
  const currentWeekNumber = 42 + weekOffset;
  const currentRangeText =
    viewMode === "month"
      ? `October 2026`
      : viewMode === "day"
      ? `Monday, Oct 12, 2026`
      : `October 2026 - Week ${currentWeekNumber}`;

  return (
    <div className="space-y-space-lg animate-fadeIn pb-12">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-xl bg-surface-container-highest border border-primary/40 shadow-2xl text-on-surface">
          <span className="material-symbols-outlined text-primary text-sm">check_circle</span>
          <span className="font-label-md text-label-md">{toastMessage}</span>
        </div>
      )}

      {schedules
      }
      {/* Header Banner */}
      <ScheduleWelcome
        activeTag={activeTag}
        onSelectTag={setActiveTag}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        currentRangeText={currentRangeText}
        onPrev={() => setWeekOffset((prev) => prev - 1)}
        onNext={() => setWeekOffset((prev) => prev + 1)}
        onOpenNewTaskModal={() => setIsModalOpen(true)}
        onSyncCalendar={handleSyncCalendar}
        isSyncing={isSyncing}
      />

      {/* Calendar View Mode */}
      {viewMode === "week" && (
        <ScheduleWeekGrid
          items={items}
          onToggleStatus={handleToggleStatus}
          onDeleteItem={handleDeleteItem}
        />
      )}

      {viewMode === "day" && (
        <ScheduleDayView
          items={items}
          onToggleStatus={handleToggleStatus}
          onDeleteItem={handleDeleteItem}
        />
      )}

      {viewMode === "month" && <ScheduleMonthView items={items} />}

      {/* Full Task List & Sprints Section */}
      <ScheduleTaskList
        items={items}
        onToggleStatus={handleToggleStatus}
        onDeleteItem={handleDeleteItem}
        onOpenNewTaskModal={() => setIsModalOpen(true)}
      />

      {/* New Event Modal */}
      <NewEventModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onCreate={handleCreateItem}
      />
    </div>
  );
}