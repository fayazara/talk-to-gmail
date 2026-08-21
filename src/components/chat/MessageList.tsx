import type { Message } from "@ai-sdk/react";
import type { ToolName } from "@/tools";
import { Card } from "@/components/card/Card";
import { Avatar } from "@/components/avatar/Avatar";
import { MemoizedMarkdown } from "@/components/memoized-markdown";
import { ToolInvocationCard } from "@/components/tool-invocation-card/ToolInvocationCard";
import { TextShimmer } from "@/components/text-shimmer";
import { Button } from "@/components/button/Button";
import { Loader } from "@/components/loader/Loader";
import { ArrowClockwiseIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { TOOLS_REQUIRING_CONFIRMATION } from "@/constants";

// Import generative UI components
import { EmailList, EventList, LabelList } from "@/components/generative-ui";

interface MessageListProps {
  messages: Message[];
  showDebug: boolean;
  /** True while the agent is still streaming a response */
  isLoading?: boolean;
  /** Stream/transport error reported by the chat hook */
  error?: Error;
  /** Re-run the last user message */
  onRetry?: () => void;
  addToolResult: (args: { toolCallId: string; result: any }) => void;
  onPopulateInput?: (text: string) => void;
  onReply?: (messageId: string) => void;
  onForward?: (messageId: string) => void;
  onDelete?: (messageId: string) => void;
  messagesEndRef: React.RefObject<HTMLDivElement | null>;
}

function formatTime(date: Date) {
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/**
 * A model can return a message with nothing in it but a `step-start` marker
 * (an empty completion, or a step that produced no output). Those would render
 * as a stray avatar next to an empty bubble, so they are filtered out.
 */
function hasVisibleContent(m: Message) {
  if (m.parts?.length) {
    return m.parts.some(
      (part) =>
        (part.type === "text" && part.text.trim() !== "") ||
        part.type === "tool-invocation"
    );
  }
  return Boolean(m.content?.trim());
}

// Import types for proper typing
import type {
  EmailContent,
  EmailLabelSummary,
  GmailLabelSummary
} from "@/types";
import type { CalendarEvent } from "@/tools/calendar/types";

// Type for generative UI results
interface GenerativeUIResult {
  type:
    | "emails"
    | "events"
    | "email_detail"
    | "event_detail"
    | "labels"
    | "error";
  emails?: EmailContent[];
  events?: CalendarEvent[];
  labels?: GmailLabelSummary[];
  emailLabels?: EmailLabelSummary;
  email?: EmailContent;
  event?: CalendarEvent;
  title?: string;
  subtitle?: string;
  message?: string;
  compact?: boolean;
  maxItems?: number;
  groupByDate?: boolean;
}

// Function to check if a tool result contains generative UI data
function isGenerativeUIResult(result: unknown): result is GenerativeUIResult {
  if (result === null || typeof result !== "object" || !("type" in result)) {
    return false;
  }

  const resultObj = result as Record<string, unknown>;
  return (
    typeof resultObj.type === "string" &&
    [
      "emails",
      "events",
      "email_detail",
      "event_detail",
      "labels",
      "error"
    ].includes(resultObj.type)
  );
}

// Function to render generative UI components based on tool results
function renderGenerativeUI(
  result: GenerativeUIResult,
  key: string,
  onPopulateInput?: (text: string) => void,
  onReply?: (messageId: string) => void,
  onForward?: (messageId: string) => void,
  onDelete?: (messageId: string) => void
) {
  if (!isGenerativeUIResult(result)) return null;

  switch (result.type) {
    case "emails":
      return (
        <div key={key} className="my-2 w-[42rem] max-w-full">
          <EmailList
            emails={result.emails || []}
            title={result.title}
            subtitle={result.subtitle}
            maxItems={result.maxItems}
            onPopulateInput={onPopulateInput}
            onReply={onReply}
            onForward={onForward}
            onDelete={onDelete}
          />
        </div>
      );

    case "email_detail":
      return result.email ? (
        <div key={key} className="my-2 w-[42rem] max-w-full">
          <EmailList
            emails={[result.email]}
            title={result.title}
            defaultOpenFirst
            onPopulateInput={onPopulateInput}
            onReply={onReply}
            onForward={onForward}
            onDelete={onDelete}
          />
        </div>
      ) : null;

    case "events":
      return (
        <div key={key} className="my-2 w-[42rem] max-w-full">
          <EventList
            events={result.events || []}
            title={result.title}
            subtitle={result.subtitle}
            maxItems={result.maxItems}
            groupByDate={result.groupByDate}
          />
        </div>
      );

    case "event_detail":
      return result.event ? (
        <div key={key} className="my-2 w-[42rem] max-w-full">
          <EventList
            events={[result.event]}
            title={result.title}
            defaultOpenFirst
          />
        </div>
      ) : null;

    case "labels":
      return (
        <div key={key} className="my-2 w-[42rem] max-w-full">
          <LabelList
            labels={result.labels || []}
            title={result.title}
            subtitle={result.subtitle}
            emailLabels={result.emailLabels}
          />
        </div>
      );

    case "error":
      return (
        <div key={key} className="my-4">
          <Card className="p-4 border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20">
            <div className="flex items-start gap-3">
              <span className="text-2xl">⚠️</span>
              <div>
                <h3 className="font-semibold text-red-800 dark:text-red-200 mb-2">
                  Error
                </h3>
                <p className="text-red-700 dark:text-red-300">
                  {result.message}
                </p>
              </div>
            </div>
          </Card>
        </div>
      );

    default:
      return null;
  }
}

export function MessageList({
  messages,
  showDebug,
  isLoading = false,
  error,
  onRetry,
  addToolResult,
  onPopulateInput,
  onReply,
  onForward,
  onDelete,
  messagesEndRef
}: MessageListProps) {
  // Empty user messages are never useful; empty assistant messages are kept so
  // they can render either the thinking indicator or a failure notice.
  const visibleMessages = showDebug
    ? messages
    : messages.filter((m) => m.role === "assistant" || hasVisibleContent(m));

  // the agent never answered the last thing the user said
  const lastIsUnanswered =
    visibleMessages[visibleMessages.length - 1]?.role === "user";

  return (
    <>
      {visibleMessages.map((m: Message, index) => {
        const isUser = m.role === "user";
        const showAvatar =
          index === 0 || visibleMessages[index - 1]?.role !== m.role;
        const isEmpty = !showDebug && !hasVisibleContent(m);
        const isLast = index === visibleMessages.length - 1;
        // still streaming into this message
        const isPending = isEmpty && isLoading && isLast;
        // finished, but the model gave us nothing to show
        const isFailed = isEmpty && !isPending;

        return (
          <div key={m.id}>
            {showDebug && (
              <pre className="text-xs text-muted-foreground overflow-scroll">
                {JSON.stringify(m, null, 2)}
              </pre>
            )}
            <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
              <div
                className={`flex gap-2 min-w-0 max-w-[85%] ${
                  isUser ? "flex-row-reverse" : "flex-row"
                }`}
              >
                {showAvatar && !isUser ? (
                  <Avatar
                    username={"AI"}
                    image="https://api.dicebear.com/9.x/glass/svg?seed=Jude"
                    className="flex-shrink-0"
                  />
                ) : (
                  !isUser && <div className="w-8" />
                )}

                <div className="min-w-0 flex-1">
                  <div>
                    {isPending && (
                      <Card className="flex items-center gap-2 p-3 rounded-md rounded-bl-none bg-neutral-100 dark:bg-neutral-900">
                        <Loader size={14} />
                        <TextShimmer className="text-sm">
                          Thinking...
                        </TextShimmer>
                      </Card>
                    )}
                    {isFailed && (
                      <EmptyResponseNotice
                        onRetry={isLast ? onRetry : undefined}
                      />
                    )}
                    {m.parts?.map((part, i) => {
                      if (part.type === "text") {
                        if (part.text.trim() === "") return null;
                        return (
                          // biome-ignore lint/suspicious/noArrayIndexKey: immutable index
                          <div key={i}>
                            <Card
                              className={`p-3 rounded-md bg-neutral-100 dark:bg-neutral-900 ${
                                isUser
                                  ? "rounded-br-none"
                                  : "rounded-bl-none border-assistant-border"
                              } ${
                                part.text.startsWith("scheduled message")
                                  ? "border-accent/50"
                                  : ""
                              } relative`}
                            >
                              {part.text.startsWith("scheduled message") && (
                                <span className="absolute -top-3 -left-2 text-base">
                                  🕒
                                </span>
                              )}
                              <MemoizedMarkdown
                                id={`${m.id}-${i}`}
                                content={part.text.replace(
                                  /^scheduled message: /,
                                  ""
                                )}
                              />
                            </Card>
                            <p
                              className={`text-xs text-muted-foreground mt-1 ${
                                isUser ? "text-right" : "text-left"
                              }`}
                            >
                              {formatTime(
                                new Date(m.createdAt as unknown as string)
                              )}
                            </p>
                          </div>
                        );
                      }

                      if (part.type === "tool-invocation") {
                        const toolInvocation = part.toolInvocation;
                        const toolCallId = toolInvocation.toolCallId;
                        const needsConfirmation =
                          TOOLS_REQUIRING_CONFIRMATION.includes(
                            toolInvocation.toolName as ToolName
                          );

                        // Skip rendering the card in debug mode
                        if (showDebug) return null;

                        // Always render the tool invocation card for visibility
                        const toolCard = (
                          <ToolInvocationCard
                            key={`${toolCallId}-${i}`}
                            toolInvocation={toolInvocation}
                            toolCallId={toolCallId}
                            needsConfirmation={needsConfirmation}
                            addToolResult={addToolResult}
                          />
                        );

                        // If tool has completed and returned generative UI data, show both
                        if (
                          toolInvocation.state === "result" &&
                          !needsConfirmation &&
                          isGenerativeUIResult(toolInvocation.result)
                        ) {
                          return (
                            <div
                              key={`${toolCallId}-${i}-container`}
                              className="space-y-2"
                            >
                              {toolCard}
                              {renderGenerativeUI(
                                toolInvocation.result,
                                `${toolCallId}-${i}-genui`,
                                onPopulateInput,
                                onReply,
                                onForward,
                                onDelete
                              )}
                            </div>
                          );
                        }

                        // Otherwise, just show the tool invocation card
                        return toolCard;
                      }
                      return null;
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}
      {!isLoading && !error && lastIsUnanswered && (
        <div className="flex justify-start">
          <div className="flex max-w-[85%] gap-2">
            <div className="w-8" />
            <EmptyResponseNotice onRetry={onRetry} />
          </div>
        </div>
      )}
      {error && (
        <div className="flex justify-start">
          <div className="flex gap-2 max-w-[85%]">
            <div className="w-8" />
            <Card className="border border-red-200 bg-red-50 p-3 dark:border-red-900 dark:bg-red-900/20">
              <div className="flex items-start gap-2">
                <WarningCircleIcon
                  size={16}
                  weight="duotone"
                  className="mt-0.5 shrink-0 text-red-600 dark:text-red-400"
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-red-700 dark:text-red-300">
                    The assistant could not complete this response
                  </p>
                  <p className="mt-0.5 text-xs break-words text-red-600/80 dark:text-red-400/80">
                    {error.message || "The request to the model failed."}
                  </p>
                  {onRetry && (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="mt-2"
                      onClick={onRetry}
                    >
                      <ArrowClockwiseIcon size={14} />
                      Retry
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}
      <div ref={messagesEndRef} />
    </>
  );
}

/** Shown in place of an assistant message that finished without any output. */
function EmptyResponseNotice({ onRetry }: { onRetry?: () => void }) {
  return (
    <Card className="flex flex-wrap items-center gap-2 rounded-md rounded-bl-none border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/60 dark:bg-amber-900/20">
      <WarningCircleIcon
        size={16}
        weight="duotone"
        className="shrink-0 text-amber-600 dark:text-amber-400"
      />
      <span className="text-sm text-amber-800 dark:text-amber-200">
        No response - the model returned an empty message.
      </span>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          <ArrowClockwiseIcon size={14} />
          Retry
        </Button>
      )}
    </Card>
  );
}
