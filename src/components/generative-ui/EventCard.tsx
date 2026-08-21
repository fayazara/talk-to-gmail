import { ArrowSquareOutIcon } from "@phosphor-icons/react";

import { Button } from "@/components/button/Button";
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger
} from "@/components/accordion/Accordion";
import type { CalendarEvent } from "@/tools/calendar/types";

interface EventCardProps {
  event: CalendarEvent;
  onEdit?: (eventId: string) => void;
  onDelete?: (eventId: string) => void;
}

function formatDateTime(dateTime?: string, date?: string, timeZone?: string) {
  if (dateTime) {
    return new Date(dateTime).toLocaleString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: timeZone || undefined
    });
  }
  if (date) {
    return new Date(date).toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric"
    });
  }
  return "Unknown time";
}

/**
 * One calendar event as an accordion row: title and time when collapsed,
 * location, description and attendees when opened.
 */
export function EventCard({ event, onEdit, onDelete }: EventCardProps) {
  const formatTimeRange = () => {
    const startTime = formatDateTime(
      event.start.dateTime,
      event.start.date,
      event.start.timeZone
    );

    if (event.start.date && event.end.date) {
      const startDate = new Date(event.start.date);
      const endDate = new Date(event.end.date);
      const diffDays = Math.ceil(
        (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)
      );

      return diffDays === 1
        ? `All day • ${startTime}`
        : `All day • ${startTime} - ${formatDateTime(undefined, event.end.date)}`;
    }

    if (event.start.dateTime && event.end.dateTime) {
      const endTime = new Date(event.end.dateTime).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
      });
      return `${startTime} - ${endTime}`;
    }

    return startTime;
  };

  const getStatusColor = () => {
    switch (event.status) {
      case "tentative":
        return "bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300";
      case "cancelled":
        return "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300";
      default:
        return "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300";
    }
  };

  const getEventIcon = () => {
    if (event.attendees && event.attendees.length > 1) return "👥";
    if (event.location) return "📍";
    return "📅";
  };

  return (
    <AccordionItem value={event.id}>
      <AccordionTrigger>
        <span className="shrink-0 text-lg">{getEventIcon()}</span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-medium">
              {event.summary || "(no title)"}
            </span>
            {event.status && event.status !== "confirmed" && (
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${getStatusColor()}`}
              >
                {event.status}
              </span>
            )}
          </div>
          <div className="truncate text-xs text-neutral-500">
            {formatTimeRange()}
            {event.location && ` • 📍 ${event.location}`}
          </div>
        </div>
      </AccordionTrigger>

      <AccordionContent>
        <div className="space-y-3 text-sm">
          <div className="text-neutral-600 dark:text-neutral-400">
            🕒 {formatTimeRange()}
          </div>

          {event.location && (
            <div className="text-neutral-600 dark:text-neutral-400">
              📍 {event.location}
            </div>
          )}

          {event.description && (
            <div className="max-h-60 overflow-auto rounded-lg bg-neutral-50 p-3 text-sm leading-relaxed whitespace-pre-wrap dark:bg-neutral-800">
              {event.description}
            </div>
          )}

          {event.attendees && event.attendees.length > 0 && (
            <div>
              <h4 className="mb-1 text-xs font-medium text-neutral-500">
                Attendees ({event.attendees.length})
              </h4>
              <div className="space-y-1">
                {event.attendees.slice(0, 5).map((attendee) => (
                  <div
                    key={attendee.email}
                    className="flex items-center gap-2 text-sm"
                  >
                    <span>
                      {
                        {
                          accepted: "✅",
                          declined: "❌",
                          tentative: "❓",
                          needsAction: "⏳"
                        }[attendee.responseStatus || "needsAction"]
                      }
                    </span>
                    <span className="truncate text-neutral-600 dark:text-neutral-400">
                      {attendee.displayName || attendee.email}
                    </span>
                  </div>
                ))}
                {event.attendees.length > 5 && (
                  <div className="text-xs text-neutral-500">
                    +{event.attendees.length - 5} more
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {onEdit && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onEdit(event.id)}
              >
                Edit
              </Button>
            )}
            {onDelete && (
              <Button
                size="sm"
                variant="destructive"
                onClick={() => onDelete(event.id)}
              >
                Delete
              </Button>
            )}
            {event.htmlLink && (
              <a
                href={event.htmlLink}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-800 hover:underline dark:hover:text-neutral-200"
              >
                Open in Calendar
                <ArrowSquareOutIcon size={12} />
              </a>
            )}
          </div>
        </div>
      </AccordionContent>
    </AccordionItem>
  );
}
