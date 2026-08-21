import { useState } from "react";
import { EnvelopeIcon } from "@phosphor-icons/react";

import { Accordion } from "@/components/accordion/Accordion";
import { EmailCard } from "./EmailCard";
import type { EmailContent } from "@/types";

/** Rows rendered before the "Show all" button appears. */
const COLLAPSE_AFTER = 5;

interface EmailListProps {
  emails: EmailContent[];
  title?: string;
  subtitle?: string;
  /** Open the first email on mount - used for single email detail results */
  defaultOpenFirst?: boolean;
  onReply?: (messageId: string) => void;
  onForward?: (messageId: string) => void;
  onDelete?: (messageId: string) => void;
  onPopulateInput?: (text: string) => void;
  maxItems?: number;
}

export function EmailList({
  emails,
  title,
  subtitle,
  defaultOpenFirst = false,
  onReply,
  onForward,
  onDelete,
  onPopulateInput,
  maxItems
}: EmailListProps) {
  const capped = maxItems ? emails.slice(0, maxItems) : emails;
  const [showAll, setShowAll] = useState(capped.length <= COLLAPSE_AFTER);
  const [open, setOpen] = useState<string[]>(
    defaultOpenFirst && emails[0] ? [emails[0].id] : []
  );

  if (emails.length === 0) return null;

  const visible = showAll ? capped : capped.slice(0, COLLAPSE_AFTER);
  const hidden = capped.length - visible.length;
  const allOpen = open.length === visible.length;

  return (
    <div className="w-full min-w-0 overflow-hidden rounded-lg border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex items-center gap-2 border-b border-neutral-200 bg-neutral-50 px-3 py-2 dark:border-neutral-800 dark:bg-neutral-900/60">
        <EnvelopeIcon size={16} weight="duotone" className="text-[#F48120]" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">
            {title || "Emails"}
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

      <Accordion type="multiple" value={open} onValueChange={setOpen}>
        {visible.map((email) => (
          <EmailCard
            key={email.id}
            email={email}
            onReply={onReply}
            onForward={onForward}
            onDelete={onDelete}
            onPopulateInput={onPopulateInput}
          />
        ))}
      </Accordion>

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
