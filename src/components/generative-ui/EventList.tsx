import { useState } from "react";
import { CalendarBlankIcon } from "@phosphor-icons/react";

import { Accordion } from "@/components/accordion/Accordion";
import { EventCard } from "./EventCard";
import type { CalendarEvent } from "@/tools/calendar/types";

/** Rows rendered before the "Show all" button appears. */
const COLLAPSE_AFTER = 8;

interface EventListProps {
  events: CalendarEvent[];
  title?: string;
  subtitle?: string;
  /** Open the first event on mount - used for single event detail results */
  defaultOpenFirst?: boolean;
  onEdit?: (eventId: string) => void;
  onDelete?: (eventId: string) => void;
  maxItems?: number;
  groupByDate?: boolean;
}

function dateLabel(event: CalendarEvent) {
  const eventDate = event.start.dateTime || event.start.date;
  if (!eventDate) return "Scheduled";

  const date = new Date(eventDate);
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === tomorrow.toDateString()) return "Tomorrow";
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric"
  });
}

export function EventList({
  events,
  title,
  subtitle,
  defaultOpenFirst = false,
  onEdit,
  onDelete,
  maxItems,
  groupByDate = false
}: EventListProps) {
  const capped = maxItems ? events.slice(0, maxItems) : events;
  const [showAll, setShowAll] = useState(capped.length <= COLLAPSE_AFTER);
  const [open, setOpen] = useState<string[]>(
    defaultOpenFirst && events[0] ? [events[0].id] : []
  );

  if (events.length === 0) return null;

  const visible = showAll ? capped : capped.slice(0, COLLAPSE_AFTER);
  const hidden = capped.length - visible.length;
  const allOpen = open.length === visible.length;

  const groups = groupByDate
    ? visible.reduce<Record<string, CalendarEvent[]>>((acc, event) => {
        const key = dateLabel(event);
        if (!acc[key]) acc[key] = [];
        acc[key].push(event);
        return acc;
      }, {})
    : { "": visible };

  return (
    <div className="w-full min-w-0 overflow-hidden rounded-lg border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex items-center gap-2 border-b border-neutral-200 bg-neutral-50 px-3 py-2 dark:border-neutral-800 dark:bg-neutral-900/60">
        <CalendarBlankIcon
          size={16}
          weight="duotone"
          className="text-[#F48120]"
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">
            {title || "Events"}
            <span className="ml-2 text-xs font-normal text-neutral-500">
              {capped.length}
            </span>
          </div>
          {subtitle && (
            <div className="truncate text-xs text-neutral-500">{subtitle}</div>
          )}
        </div>
        <button
          type="button"
          className="cursor-pointer text-xs text-neutral-500 hover:text-neutral-800 hover:underline dark:hover:text-neutral-200"
          onClick={() => setOpen(allOpen ? [] : visible.map((e) => e.id))}
        >
          {allOpen ? "Collapse all" : "Expand all"}
        </button>
      </div>

      {Object.entries(groups).map(([label, groupEvents]) => (
        <div key={label || "all"}>
          {label && (
            <div className="border-b border-neutral-200 bg-neutral-50/60 px-3 py-1 text-xs font-medium text-neutral-500 dark:border-neutral-800 dark:bg-neutral-800/40">
              {label}
            </div>
          )}
          <Accordion type="multiple" value={open} onValueChange={setOpen}>
            {groupEvents.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                onEdit={onEdit}
                onDelete={onDelete}
              />
            ))}
          </Accordion>
        </div>
      ))}

      {hidden > 0 && (
        <button
          type="button"
          className="w-full cursor-pointer border-t border-neutral-200 py-2 text-xs text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 dark:border-neutral-800 dark:hover:bg-neutral-800/60 dark:hover:text-neutral-200"
          onClick={() => setShowAll(true)}
        >
          Show {hidden} more
        </button>
      )}
    </div>
  );
}
