import { useEffect, useRef } from "react";
import {
  ArrowBendUpLeftIcon,
  ArrowBendUpRightIcon,
  ArrowSquareOutIcon,
  TrashIcon
} from "@phosphor-icons/react";

import { Avatar } from "@/components/avatar/Avatar";
import { Button } from "@/components/button/Button";
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger
} from "@/components/accordion/Accordion";
import type { EmailContent } from "@/types";

const GMAIL_MESSAGE_URL = "https://mail.google.com/mail/u/0/#all";

/**
 * Strips anything executable out of an email before it is injected into the
 * shadow root. Parsing happens in an inert document, so nothing runs or loads
 * while we clean it up.
 */
function sanitizeEmailHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");

  doc
    .querySelectorAll(
      "script, iframe, object, embed, link, meta, base, form, input, button"
    )
    .forEach((node) => node.remove());

  doc.querySelectorAll("*").forEach((el) => {
    Array.from(el.attributes).forEach((attr) => {
      const name = attr.name.toLowerCase();
      const value = attr.value.replace(/\s/g, "").toLowerCase();
      if (name.startsWith("on") || value.startsWith("javascript:")) {
        el.removeAttribute(attr.name);
      }
    });
  });

  return doc.body.innerHTML;
}

/** Renders sanitized email HTML inside a shadow root so its CSS stays put. */
function SafeHtmlRenderer({ htmlContent }: { htmlContent: string }) {
  const shadowHostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = shadowHostRef.current;
    if (!host) return;

    const shadowRoot = host.shadowRoot ?? host.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    // `max-width: 100%` on every element is what keeps 600px-wide newsletter
    // tables from blowing the chat layout out sideways.
    style.textContent = `
      :host {
        display: block;
        all: initial;
        contain: content;
      }
      * {
        box-sizing: border-box;
        max-width: 100% !important;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
      }
      body, div, p, span, td, th, li {
        font-size: 14px;
        line-height: 1.5;
        color: #1f2937;
      }
      p { margin: 0 0 8px; }
      img, video { max-width: 100%; height: auto; }
      table { border-collapse: collapse; max-width: 100%; }
      a { color: #0066cc; text-decoration: underline; }
      blockquote {
        border-left: 3px solid #ddd;
        margin: 8px 0;
        padding-left: 12px;
        color: #555;
      }
      code, pre {
        background: #f5f5f5;
        border-radius: 3px;
        font-family: ui-monospace, monospace !important;
      }
      pre { padding: 12px; overflow-x: auto; }
      h1 { font-size: 20px; }
      h2 { font-size: 18px; }
      h3 { font-size: 16px; }
    `;

    const container = document.createElement("div");
    container.innerHTML = sanitizeEmailHtml(htmlContent);

    shadowRoot.replaceChildren(style, container);

    return () => shadowRoot.replaceChildren();
  }, [htmlContent]);

  return <div ref={shadowHostRef} />;
}

interface EmailCardProps {
  email: EmailContent;
  onReply?: (messageId: string) => void;
  onForward?: (messageId: string) => void;
  onDelete?: (messageId: string) => void;
  onPopulateInput?: (text: string) => void;
}

function formatDate(dateString: string) {
  try {
    const date = new Date(dateString);
    const diffInHours = (Date.now() - date.getTime()) / (1000 * 60 * 60);

    if (diffInHours < 24) {
      return date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
      });
    }
    if (diffInHours < 24 * 7) {
      return date.toLocaleDateString([], { weekday: "short" });
    }
    return date.toLocaleDateString([], { month: "short", day: "numeric" });
  } catch {
    return dateString;
  }
}

function extractSenderName(from: string) {
  const match = from.match(/^(.+?)\s*<.*>$/) || from.match(/^(.+)$/);
  return match ? match[1].trim().replace(/^"(.*)"$/, "$1") : from;
}

function extractSenderEmail(from: string) {
  const match = from.match(/<(.+?)>/);
  return match ? match[1] : from;
}

function getPreview(email: EmailContent) {
  const raw =
    email.snippet ||
    (email.isHtml ? email.htmlBody?.replace(/<[^>]*>/g, " ") : email.body) ||
    "";
  return raw.replace(/\s+/g, " ").trim();
}

/**
 * One email rendered as an accordion row: sender, subject and a one line
 * preview when collapsed; the full body and its actions when opened.
 */
export function EmailCard({
  email,
  onReply,
  onForward,
  onDelete,
  onPopulateInput
}: EmailCardProps) {
  const senderName = extractSenderName(email.from);
  const senderEmail = extractSenderEmail(email.from);
  const preview = getPreview(email);

  const act = (text: string, fallback?: (messageId: string) => void) => {
    if (onPopulateInput) {
      onPopulateInput(text);
    } else {
      fallback?.(email.id);
    }
  };

  return (
    <AccordionItem value={email.id}>
      <AccordionTrigger>
        <Avatar
          username={senderName}
          image={`https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(senderName)}`}
          className="h-8 w-8 shrink-0"
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="truncate text-sm font-medium">{senderName}</span>
            <span className="ml-auto shrink-0 text-xs text-neutral-500">
              {formatDate(email.date)}
            </span>
          </div>
          <div className="truncate text-sm text-neutral-800 dark:text-neutral-200">
            {email.subject || "(no subject)"}
          </div>
          {preview && (
            <div className="truncate text-xs text-neutral-500">{preview}</div>
          )}
        </div>
      </AccordionTrigger>

      <AccordionContent>
        <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500">
          <span className="truncate">{senderEmail}</span>
          <span>•</span>
          <span>{new Date(email.date).toLocaleString()}</span>
        </div>

        <div className="max-h-96 overflow-auto rounded-lg border border-neutral-200 bg-white p-3 dark:border-neutral-700">
          {email.isHtml && email.htmlBody ? (
            <SafeHtmlRenderer htmlContent={email.htmlBody} />
          ) : (
            <div className="text-sm leading-relaxed whitespace-pre-wrap text-neutral-800">
              {email.body || preview || "(empty message)"}
            </div>
          )}
        </div>

        {email.truncated && (
          <button
            type="button"
            className="mt-2 cursor-pointer text-xs text-neutral-500 hover:text-neutral-800 hover:underline dark:hover:text-neutral-200"
            onClick={() =>
              act(`Get the full details of email with ID: ${email.id}`)
            }
          >
            Preview only - load the full email
          </button>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {onReply || onPopulateInput ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                act(`Reply to email with ID: ${email.id}`, onReply)
              }
            >
              <ArrowBendUpLeftIcon size={14} />
              Reply
            </Button>
          ) : null}
          {onForward || onPopulateInput ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                act(`Forward email with ID: ${email.id}`, onForward)
              }
            >
              <ArrowBendUpRightIcon size={14} />
              Forward
            </Button>
          ) : null}
          {onDelete || onPopulateInput ? (
            <Button
              size="sm"
              variant="destructive"
              onClick={() => act(`Delete email with ID: ${email.id}`, onDelete)}
            >
              <TrashIcon size={14} />
              Delete
            </Button>
          ) : null}

          <a
            href={`${GMAIL_MESSAGE_URL}/${email.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-800 hover:underline dark:hover:text-neutral-200"
          >
            Open in Gmail
            <ArrowSquareOutIcon size={12} />
          </a>
        </div>
      </AccordionContent>
    </AccordionItem>
  );
}
