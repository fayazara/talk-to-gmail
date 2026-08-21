import { Accordion as AccordionPrimitive } from "radix-ui";
import { CaretDownIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

/**
 * Thin styled wrapper around Radix Accordion.
 *
 * Collapsed panels are unmounted by Radix, so heavy content (rendered email
 * bodies) is only created when the user actually opens a row.
 */
export const Accordion = AccordionPrimitive.Root;

export function AccordionItem({
  className,
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.Item>) {
  return (
    <AccordionPrimitive.Item
      className={cn(
        "border-b border-neutral-200 last:border-b-0 dark:border-neutral-800",
        className
      )}
      {...props}
    />
  );
}

export function AccordionTrigger({
  children,
  className,
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.Trigger>) {
  return (
    <AccordionPrimitive.Header className="flex">
      <AccordionPrimitive.Trigger
        className={cn(
          "group flex w-full min-w-0 cursor-pointer items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-neutral-100 focus-visible:bg-neutral-100 focus-visible:outline-none dark:hover:bg-neutral-800/60 dark:focus-visible:bg-neutral-800/60",
          className
        )}
        {...props}
      >
        {children}
        <CaretDownIcon
          size={16}
          weight="bold"
          className="shrink-0 text-neutral-400 transition-transform duration-200 group-data-[state=open]:rotate-180"
        />
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  );
}

export function AccordionContent({
  children,
  className,
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.Content>) {
  return (
    <AccordionPrimitive.Content
      className="overflow-hidden data-[state=closed]:animate-[accordion-up_160ms_ease-out] data-[state=open]:animate-[accordion-down_160ms_ease-out]"
      {...props}
    >
      <div className={cn("px-3 pt-1 pb-3", className)}>{children}</div>
    </AccordionPrimitive.Content>
  );
}
