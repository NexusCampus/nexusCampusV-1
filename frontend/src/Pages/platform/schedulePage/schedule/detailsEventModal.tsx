// import React, { useState, useEffect } from "react";
import type { ScheduleItem } from "../../../../api/platform/api";

interface detailsEventModalProps {
  isOpen: boolean;
  item: ScheduleItem | null;
  onClose: () => void;
}

export function DetailsEventModal({
  isOpen,
  item,
  onClose,
}: detailsEventModalProps) {
  if (!isOpen || !item) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-lg rounded-2xl bg-surface-container-high border border-white/10 p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-secondary text-2xl">visibility</span>
            <h2 className="font-headline-md text-headline-md text-text-main">details of {item.title}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-text-muted hover:text-text-main hover:bg-surface-bright transition-colors"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <div>
          <label className="block font-label-md text-label-md text-text-muted mb-1">
            Event Title
          </label>
          <p
            className="font-label-md mb-1"
          >
            {item.title}
          </p>
        </div>

        <div>
          <label className="block font-label-md text-label-md text-text-muted mb-1">
            Description / Notes
          </label>
          <p
            className="font-label-md mb-1"
          >
            {item.description}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block font-label-md text-label-md text-text-muted mb-1">
              Date
            </label>
            <p
              className="font-label-md mb-1"
            >
              {item.date ? new Date(item.date).toLocaleDateString() : "Date unavailable"}
            </p>
          </div>
          <div>
            <label className="block font-label-md text-label-md text-text-muted mb-1">
              Start Time
            </label>
            <label
              className="font-label-md mb-1"
            >
              {item.startTime}
            </label>
          </div>
          <div>
            <label className="block font-label-md text-label-md text-text-muted mb-1">
              Duration
            </label>
            <p
              className="font-label-md mb-1"
            >
              {item.duration}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-label-md text-label-md text-text-muted mb-1">
              Tag / Category
            </label>
            <p
              className="font-label-md mb-1"
            >
              {item.tag}
            </p>
          </div>
          <div>
            <label className="block font-label-md text-label-md text-text-muted mb-1">
              Status
            </label>
            <p
              className="font-label-md mb-1"
            >
              {item.status}
            </p>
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
        </div>
      </div >
    </div >
  );
}
