import { tool } from "ai";
import { z } from "zod";
import { getCurrentAgent } from "agents";

import type { Chat } from "@/server";
import { handleGmailAuthError } from "./helpers";

/**
 * Gmail models most inbox actions as system labels: archiving is removing
 * INBOX, starring is adding STARRED, and so on.
 */
async function modifyMessage(
  agent: Chat,
  messageId: string,
  addLabelIds: string[],
  removeLabelIds: string[]
) {
  return agent.makeGmailApiRequest(`users/me/messages/${messageId}/modify`, {
    method: "POST",
    body: JSON.stringify({ addLabelIds, removeLabelIds })
  });
}

function failure(error: any, action: string) {
  const authError = handleGmailAuthError(error);
  return authError || `❌ Could not ${action}: ${error.message}`;
}

export const archiveEmail = tool({
  description:
    "Archive an email (removes it from the inbox but keeps it in All Mail), or move an archived email back to the inbox",
  parameters: z.object({
    messageId: z.string().describe("Gmail message ID"),
    moveBackToInbox: z
      .boolean()
      .default(false)
      .describe("Set true to un-archive and return the email to the inbox")
  }),
  execute: async ({ messageId, moveBackToInbox }) => {
    const { agent } = getCurrentAgent<Chat>();
    try {
      await modifyMessage(
        agent!,
        messageId,
        moveBackToInbox ? ["INBOX"] : [],
        moveBackToInbox ? [] : ["INBOX"]
      );
      return moveBackToInbox
        ? "📥 Moved back to the inbox."
        : "🗄️ Archived — it's out of the inbox but still in All Mail.";
    } catch (error: any) {
      return failure(error, "archive that email");
    }
  }
});

export const starEmail = tool({
  description: "Star or unstar an email",
  parameters: z.object({
    messageId: z.string().describe("Gmail message ID"),
    starred: z.boolean().default(true).describe("false to remove the star")
  }),
  execute: async ({ messageId, starred }) => {
    const { agent } = getCurrentAgent<Chat>();
    try {
      await modifyMessage(
        agent!,
        messageId,
        starred ? ["STARRED"] : [],
        starred ? [] : ["STARRED"]
      );
      return starred ? "⭐ Starred." : "☆ Star removed.";
    } catch (error: any) {
      return failure(error, "star that email");
    }
  }
});

export const markEmailImportant = tool({
  description: "Mark an email as important, or remove the important marker",
  parameters: z.object({
    messageId: z.string().describe("Gmail message ID"),
    important: z.boolean().default(true).describe("false to mark not important")
  }),
  execute: async ({ messageId, important }) => {
    const { agent } = getCurrentAgent<Chat>();
    try {
      await modifyMessage(
        agent!,
        messageId,
        important ? ["IMPORTANT"] : [],
        important ? [] : ["IMPORTANT"]
      );
      return important ? "❗ Marked important." : "Marked not important.";
    } catch (error: any) {
      return failure(error, "change importance");
    }
  }
});

export const reportSpam = tool({
  description: "Move an email to spam, or rescue an email out of spam",
  parameters: z.object({
    messageId: z.string().describe("Gmail message ID"),
    isSpam: z.boolean().default(true).describe("false to move it out of spam")
  }),
  execute: async ({ messageId, isSpam }) => {
    const { agent } = getCurrentAgent<Chat>();
    try {
      await modifyMessage(
        agent!,
        messageId,
        isSpam ? ["SPAM"] : ["INBOX"],
        isSpam ? ["INBOX"] : ["SPAM"]
      );
      return isSpam
        ? "🚫 Moved to spam."
        : "✅ Rescued from spam and back in the inbox.";
    } catch (error: any) {
      return failure(error, "update spam status");
    }
  }
});

export const getMailboxOverview = tool({
  description:
    "Get an overview of the mailbox: the signed-in address, total message and thread counts, and how full the inbox is",
  parameters: z.object({}),
  execute: async () => {
    const { agent } = getCurrentAgent<Chat>();
    try {
      const profile = (await agent!.makeGmailApiRequest(
        "users/me/profile"
      )) as {
        emailAddress?: string;
        messagesTotal?: number;
        threadsTotal?: number;
      };

      const inbox = (await agent!.makeGmailApiRequest(
        "users/me/labels/INBOX"
      )) as { messagesTotal?: number; messagesUnread?: number };

      return [
        `📬 **${profile.emailAddress}**`,
        `• Inbox: ${inbox.messagesTotal ?? 0} messages, ${inbox.messagesUnread ?? 0} unread`,
        `• Mailbox total: ${profile.messagesTotal ?? 0} messages across ${profile.threadsTotal ?? 0} threads`
      ].join("\n");
    } catch (error: any) {
      return failure(error, "read the mailbox profile");
    }
  }
});

export const createDraft = tool({
  description:
    "Save an email as a draft without sending it. Use when the user wants to write something now and send it later.",
  parameters: z.object({
    to: z.string().describe("Recipient email address"),
    subject: z.string().describe("Email subject"),
    body: z.string().describe("Email body"),
    cc: z.string().optional().describe("CC recipients, comma separated"),
    bcc: z.string().optional().describe("BCC recipients, comma separated")
  }),
  execute: async ({ to, subject, body, cc, bcc }) => {
    const { agent } = getCurrentAgent<Chat>();
    try {
      const headers = [
        `To: ${to}`,
        cc ? `Cc: ${cc}` : "",
        bcc ? `Bcc: ${bcc}` : "",
        `Subject: ${subject}`,
        "Content-Type: text/plain; charset=utf-8",
        "",
        body
      ]
        .filter(Boolean)
        .join("\r\n");

      const raw = btoa(unescape(encodeURIComponent(headers)))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");

      const draft = (await agent!.makeGmailApiRequest("users/me/drafts", {
        method: "POST",
        body: JSON.stringify({ message: { raw } })
      })) as { id?: string };

      return `📝 Draft saved to Gmail (id: ${draft.id}). Say "send draft ${draft.id}" when you're ready.`;
    } catch (error: any) {
      return failure(error, "save the draft");
    }
  }
});

export const listDrafts = tool({
  description: "List the saved drafts in Gmail",
  parameters: z.object({
    count: z.number().min(1).max(20).default(10).describe("How many drafts")
  }),
  execute: async ({ count }) => {
    const { agent } = getCurrentAgent<Chat>();
    try {
      const response = (await agent!.makeGmailApiRequest(
        `users/me/drafts?maxResults=${count}`
      )) as { drafts?: { id: string; message: { id: string } }[] };

      const drafts = response.drafts || [];
      if (drafts.length === 0) return "You have no saved drafts.";

      const lines: string[] = [];
      for (const draft of drafts) {
        const message = (await agent!.makeGmailApiRequest(
          `users/me/messages/${draft.message.id}?format=metadata`
        )) as { payload?: { headers?: { name: string; value: string }[] } };

        const header = (name: string) =>
          message.payload?.headers?.find((h) => h.name === name)?.value || "";

        lines.push(
          `• ${header("Subject") || "(no subject)"} → ${header("To") || "(no recipient)"} — id: ${draft.id}`
        );
      }

      return `📝 **Drafts (${drafts.length}):**\n${lines.join("\n")}`;
    } catch (error: any) {
      return failure(error, "list drafts");
    }
  }
});

export const sendDraft = tool({
  description: "Send a draft that is already saved in Gmail",
  parameters: z.object({
    draftId: z.string().describe("Draft ID from listDrafts")
  }),
  execute: async ({ draftId }) => {
    const { agent } = getCurrentAgent<Chat>();
    try {
      await agent!.makeGmailApiRequest("users/me/drafts/send", {
        method: "POST",
        body: JSON.stringify({ id: draftId })
      });
      return "✅ Draft sent!";
    } catch (error: any) {
      return failure(error, "send the draft");
    }
  }
});

export const deleteDraft = tool({
  description: "Delete a saved draft without sending it",
  parameters: z.object({
    draftId: z.string().describe("Draft ID from listDrafts")
  }),
  execute: async ({ draftId }) => {
    const { agent } = getCurrentAgent<Chat>();
    try {
      await agent!.makeGmailApiRequest(`users/me/drafts/${draftId}`, {
        method: "DELETE"
      });
      return "🗑️ Draft deleted.";
    } catch (error: any) {
      return failure(error, "delete the draft");
    }
  }
});
