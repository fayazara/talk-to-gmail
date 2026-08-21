import { TagIcon } from "@phosphor-icons/react";

import type { EmailLabelSummary, GmailLabelSummary } from "@/types";

/** Gmail's inbox tabs come back as CATEGORY_* system labels. */
const CATEGORY_PREFIX = "CATEGORY_";

function prettyName(name: string) {
  const base = name.startsWith(CATEGORY_PREFIX)
    ? name.slice(CATEGORY_PREFIX.length)
    : name;
  return base
    .toLowerCase()
    .split(/[_\s]+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function Chip({
  label,
  tone
}: {
  label: string;
  tone: "user" | "category" | "system";
}) {
  const tones = {
    user: "bg-[#F48120]/10 text-[#c2620f] dark:text-[#f6a05a] border-[#F48120]/30",
    category:
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/20 dark:text-blue-300 dark:border-blue-900",
    system:
      "bg-neutral-100 text-neutral-600 border-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:border-neutral-700"
  };

  return (
    <span
      className={`rounded-full border px-2 py-0.5 text-xs whitespace-nowrap ${tones[tone]}`}
    >
      {label}
    </span>
  );
}

function Section({
  heading,
  labels,
  tone
}: {
  heading: string;
  labels: GmailLabelSummary[];
  tone: "user" | "category" | "system";
}) {
  if (labels.length === 0) return null;

  return (
    <div>
      <h4 className="mb-1.5 text-xs font-medium text-neutral-500">
        {heading}
        <span className="ml-1.5 font-normal">{labels.length}</span>
      </h4>
      <div className="flex flex-wrap gap-1.5">
        {labels.map((label) => (
          <Chip key={label.id} label={prettyName(label.name)} tone={tone} />
        ))}
      </div>
    </div>
  );
}

interface LabelListProps {
  labels: GmailLabelSummary[];
  title?: string;
  subtitle?: string;
  emailLabels?: EmailLabelSummary;
}

/** Gmail labels shown as grouped chips instead of a wall of bullet points. */
export function LabelList({
  labels,
  title,
  subtitle,
  emailLabels
}: LabelListProps) {
  if (labels.length === 0) return null;

  const user = labels.filter((l) => l.type === "user");
  const categories = labels.filter(
    (l) => l.type === "system" && l.name.startsWith(CATEGORY_PREFIX)
  );
  const system = labels.filter(
    (l) => l.type === "system" && !l.name.startsWith(CATEGORY_PREFIX)
  );

  return (
    <div className="w-full min-w-0 overflow-hidden rounded-lg border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex items-center gap-2 border-b border-neutral-200 bg-neutral-50 px-3 py-2 dark:border-neutral-800 dark:bg-neutral-900/60">
        <TagIcon size={16} weight="duotone" className="text-[#F48120]" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">
            {title || "Gmail Labels"}
            <span className="ml-2 text-xs font-normal text-neutral-500">
              {labels.length}
            </span>
          </div>
          {subtitle && (
            <div className="truncate text-xs text-neutral-500">{subtitle}</div>
          )}
        </div>
      </div>

      <div className="space-y-3 p-3">
        <Section heading="Your labels" labels={user} tone="user" />
        <Section
          heading="Inbox categories"
          labels={categories}
          tone="category"
        />
        <Section heading="System" labels={system} tone="system" />

        {emailLabels && (
          <div className="border-t border-neutral-200 pt-3 dark:border-neutral-800">
            <h4 className="mb-1.5 text-xs font-medium text-neutral-500">
              Labels on this email
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {emailLabels.labels.length > 0 ? (
                emailLabels.labels.map((name) => (
                  <Chip key={name} label={prettyName(name)} tone="system" />
                ))
              ) : (
                <span className="text-xs text-neutral-500">No labels</span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
