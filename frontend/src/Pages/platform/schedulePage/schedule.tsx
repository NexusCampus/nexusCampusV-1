import { useState, useEffect, useRef } from "react";
import { ScheduleWelcome } from "./schedule/welcome";
import { ScheduleWeekGrid } from "./schedule/ScheduleWeekGrid";
import { ScheduleDayView } from "./schedule/ScheduleDayView";
import { ScheduleMonthView } from "./schedule/ScheduleMonthView";
import { ScheduleTaskList } from "./schedule/ScheduleTaskList";
import { NewEventModal } from "./schedule/NewEventModal";
import { EditEventModal } from "./schedule/EditEventModal";
import { DetailsEventModal } from "./schedule/detailsEventModal";
import { ScheduleAPI, type ScheduleItem } from "../../../api/platform/api";

export function MySchedule() {
  const [items, setItems] = useState<ScheduleItem[]>([]);
  const [activeTag, setActiveTag] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"month" | "week" | "day">("week");
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<ScheduleItem | null>(null);
  const [showItem, setShowItem] = useState<ScheduleItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const loadRequestId = useRef(0);

  const loadItems = async (tag: string) => {
    const requestId = ++loadRequestId.current;
    try {
      setLoadError(null);
      const data = await ScheduleAPI.getAll(tag);
      if (requestId === loadRequestId.current) setItems(data);
    } catch (err) {
      console.error("Failed to load schedule items", err);
      if (requestId === loadRequestId.current) setLoadError(err instanceof Error ? err.message : "Could not load your schedule.");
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

  const handleCreateItem = async (newItem: Partial<ScheduleItem>) => {
    try {
      const created = await ScheduleAPI.create(newItem);
      if (activeTag === 'all' || created.tag === activeTag) setItems((prev) => [created, ...prev]);
      showToast(`Added event: "${created.title}"`);
    } catch (err) {
      console.error(err);
      // If the error carries conflict info (409), re-throw so the modal can show it
      throw err;
    }
  };

  const handleUpdateItem = async (id: string | number, updated: Partial<ScheduleItem>) => {
    try {
      const res = await ScheduleAPI.update(id, updated);
      setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...res } : i)).filter((i) => activeTag === 'all' || (i.id !== id || i.tag === activeTag)));
      showToast(`Updated event: "${res.title || updated.title}"`);
    } catch (err) {
      console.error("Failed to update item", err);
      throw err;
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

    try {
      const updated = await ScheduleAPI.update(item.id, {
        status: nextStatus,
        badge_label: nextBadge,
      });
      setItems((prev) => prev.map((i) => i.id === item.id ? { ...i, ...updated } : i));
      showToast(`Updated status to ${nextBadge}`);
    } catch (err) {
      console.error(err);
      showToast("Failed to update task status");
    }
  };

  const handleDeleteItem = async (id: string | number) => {
    const result = confirm("are you sure you want to delete this item");
    if (result) {
      try {
      await ScheduleAPI.delete(id);
        setItems((prev) => prev.filter((i) => i.id !== id));
        showToast("Event removed from schedule");
      } catch (err) {
        console.error(err);
        showToast("Failed to remove task");
      }
    }
  };

  // const handleShowDetail = async (id: string | number) => {
  //   try {
  //     const data = await ScheduleAPI.getAll();
  //     const item = data.find((i) => i.id === id);
  //     showToast("show details event " + item.title);
  //   } catch (err) {
  //     console.error(err);
  //     showToast("Failed to remove task");
  //   }
  // };

  const handlePrev = () => {
    setCurrentDate((prev) => {
      const next = new Date(prev);
      if (viewMode === "day") {
        next.setDate(next.getDate() - 1);
      } else if (viewMode === "week") {
        next.setDate(next.getDate() - 7);
      } else {
        next.setDate(1);
        next.setMonth(next.getMonth() - 1);
      }
      return next;
    });
  };

  const handleNext = () => {
    setCurrentDate((prev) => {
      const next = new Date(prev);
      if (viewMode === "day") {
        next.setDate(next.getDate() + 1);
      } else if (viewMode === "week") {
        next.setDate(next.getDate() + 7);
      } else {
        next.setDate(1);
        next.setMonth(next.getMonth() + 1);
      }
      return next;
    });
  };

  // Date range title calculation dynamically from currentDate
  const currentRangeText = (() => {
    if (viewMode === "month") {
      return currentDate.toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
      });
    }
    if (viewMode === "day") {
      return currentDate.toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    }

    // Week range: Monday to Sunday
    const current = new Date(currentDate);
    const day = current.getDay();
    const diffToMonday = current.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(current);
    monday.setDate(diffToMonday);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);

    const monStr = monday.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
    const sunStr = sunday.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    return `${monStr} – ${sunStr}`;
  })();

  return (
    <div className="space-y-space-lg animate-fadeIn pb-12">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-xl bg-surface-container-highest border border-primary/40 shadow-2xl text-on-surface">
          <span className="material-symbols-outlined text-primary text-sm">check_circle</span>
          <span className="font-label-md text-label-md">{toastMessage}</span>
        </div>
      )}

      {/* Header Banner */}
      <ScheduleWelcome
        activeTag={activeTag}
        onSelectTag={setActiveTag}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        currentRangeText={currentRangeText}
        onPrev={handlePrev}
        onNext={handleNext}
        onOpenNewTaskModal={() => setIsModalOpen(true)}
      />
      {loadError && <p role="alert" className="rounded-lg bg-error/10 p-3 text-error">{loadError}</p>}

      {/* Calendar View Mode */}
      {viewMode === "week" && (
        <ScheduleWeekGrid
          items={items}
          currentDate={currentDate}
          onToggleStatus={handleToggleStatus}
          onDeleteItem={handleDeleteItem}
          onEditItem={(item) => setEditingItem(item)}
        />
      )}

      {viewMode === "day" && (
        <ScheduleDayView
          items={items}
          currentDate={currentDate}
          onToggleStatus={handleToggleStatus}
          onDeleteItem={handleDeleteItem}
          onEditItem={(item) => setEditingItem(item)}
        />
      )}

      {viewMode === "month" && (
        <ScheduleMonthView items={items} currentDate={currentDate} />
      )}

      {/* Full Task List & Sprints Section */}
      <ScheduleTaskList
        items={items}
        onToggleStatus={handleToggleStatus}
        onDeleteItem={handleDeleteItem}
        onEditItem={(item) => setEditingItem(item)}
        onShowDetail={(item) => setShowItem(item)}
        onOpenNewTaskModal={() => setIsModalOpen(true)}
      />

      {/* New Event Modal */}
      <NewEventModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onCreate={handleCreateItem}
      />

      {/* Edit Event Modal */}
      <EditEventModal
        isOpen={!!editingItem}
        item={editingItem}
        onClose={() => setEditingItem(null)}
        onUpdate={handleUpdateItem}
      />

      {/* show event Module */}
      <DetailsEventModal
        isOpen={!!showItem}
        item={showItem}
        onClose={() => setShowItem(null)}
      />
    </div>
  );
}
