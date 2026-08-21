import { tool } from "ai";
import { z } from "zod";
import { getCurrentAgent } from "agents";

import type { Chat } from "@/server";
import { handleGmailAuthError } from "./helpers";

/**
 * Gmail only accepts colours from a fixed palette, so expose friendly names
 * mapped to allowed background/text pairs.
 */
const LABEL_COLORS = {
  red: { backgroundColor: "#fb4c2f", textColor: "#ffffff" },
  orange: { backgroundColor: "#ffad47", textColor: "#000000" },
  yellow: { backgroundColor: "#fad165", textColor: "#000000" },
  green: { backgroundColor: "#16a766", textColor: "#ffffff" },
  teal: { backgroundColor: "#43d692", textColor: "#000000" },
  blue: { backgroundColor: "#4a86e8", textColor: "#ffffff" },
  purple: { backgroundColor: "#a479e2", textColor: "#ffffff" },
  pink: { backgroundColor: "#f691b3", textColor: "#000000" },
  brown: { backgroundColor: "#b65775", textColor: "#ffffff" },
  gray: { backgroundColor: "#999999", textColor: "#ffffff" }
} as const;

type GmailLabel = {
  id: string;
  name: string;
  type?: string;
  messagesTotal?: number;
  messagesUnread?: number;
  threadsTotal?: number;
};

async function fetchLabels(agent: Chat): Promise<GmailLabel[]> {
  const response = (await agent.makeGmailApiRequest("users/me/labels")) as {
    labels?: GmailLabel[];
  };
  return response.labels || [];
}

/** Finds a label by name (case-insensitive) or by id. */
async function findLabel(agent: Chat, nameOrId: string) {
  const labels = await fetchLabels(agent);
  const needle = nameOrId.trim().toLowerCase();

  return (
    labels.find((l) => l.id === nameOrId) ||
    labels.find((l) => l.name.toLowerCase() === needle) ||
    labels.find((l) => l.name.toLowerCase().endsWith(`/${needle}`))
  );
}

function labelNotFound(name: string, labels: GmailLabel[]) {
  const userLabels = labels
    .filter((l) => l.type === "user")
    .map((l) => l.name)
    .join(", ");
  return `❌ No label named "${name}". Your labels: ${userLabels || "none yet"}`;
}

export const createLabel = tool({
  description:
    "Create a new Gmail label. Use a slash in the name to nest it under another label, e.g. 'Work/Invoices'.",
  parameters: z.object({
    name: z.string().describe("Label name, e.g. 'Receipts' or 'Work/Invoices'"),
    color: z
      .enum([
        "red",
        "orange",
        "yellow",
        "green",
        "teal",
        "blue",
        "purple",
        "pink",
        "brown",
        "gray"
      ])
      .optional()
      .describe("Optional label colour")
  }),
  execute: async ({ name, color }) => {
    const { agent } = getCurrentAgent<Chat>();

    try {
      const existing = await findLabel(agent!, name);
      if (existing)
        return `⚠️ A label named "${existing.name}" already exists.`;

      const label = (await agent!.makeGmailApiRequest("users/me/labels", {
        method: "POST",
        body: JSON.stringify({
          name,
          labelListVisibility: "labelShow",
          messageListVisibility: "show",
          ...(color ? { color: LABEL_COLORS[color] } : {})
        })
      })) as GmailLabel;

      return `✅ Created label "${label.name}"${color ? ` in ${color}` : ""}.`;
    } catch (error: any) {
      const authError = handleGmailAuthError(error);
      return authError || `❌ Could not create the label: ${error.message}`;
    }
  }
});

export const renameLabel = tool({
  description: "Rename an existing Gmail label, or change its colour",
  parameters: z.object({
    currentName: z.string().describe("The label to change"),
    newName: z.string().optional().describe("New name for the label"),
    color: z
      .enum([
        "red",
        "orange",
        "yellow",
        "green",
        "teal",
        "blue",
        "purple",
        "pink",
        "brown",
        "gray"
      ])
      .optional()
      .describe("New colour for the label")
  }),
  execute: async ({ currentName, newName, color }) => {
    const { agent } = getCurrentAgent<Chat>();

    try {
      const label = await findLabel(agent!, currentName);
      if (!label) return labelNotFound(currentName, await fetchLabels(agent!));
      if (label.type === "system") {
        return `❌ "${label.name}" is a built-in Gmail label and cannot be changed.`;
      }
      if (!newName && !color) {
        return "❌ Tell me a new name or a colour to apply.";
      }

      const updated = (await agent!.makeGmailApiRequest(
        `users/me/labels/${label.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            ...(newName ? { name: newName } : {}),
            ...(color ? { color: LABEL_COLORS[color] } : {})
          })
        }
      )) as GmailLabel;

      return `✅ Updated "${label.name}"${
        newName ? ` → "${updated.name}"` : ""
      }${color ? ` (now ${color})` : ""}.`;
    } catch (error: any) {
      const authError = handleGmailAuthError(error);
      return authError || `❌ Could not update the label: ${error.message}`;
    }
  }
});

export const deleteLabel = tool({
  description:
    "Delete a Gmail label. The label is removed from every email but the emails themselves are kept.",
  parameters: z.object({
    name: z.string().describe("The label to delete")
  }),
  execute: async ({ name }) => {
    const { agent } = getCurrentAgent<Chat>();

    try {
      const label = await findLabel(agent!, name);
      if (!label) return labelNotFound(name, await fetchLabels(agent!));
      if (label.type === "system") {
        return `❌ "${label.name}" is a built-in Gmail label and cannot be deleted.`;
      }

      await agent!.makeGmailApiRequest(`users/me/labels/${label.id}`, {
        method: "DELETE"
      });

      return `✅ Deleted the label "${label.name}". The emails it was on are untouched.`;
    } catch (error: any) {
      const authError = handleGmailAuthError(error);
      return authError || `❌ Could not delete the label: ${error.message}`;
    }
  }
});

export const getLabelStats = tool({
  description:
    "Get the message and unread counts for a Gmail label, e.g. how many emails are in a label",
  parameters: z.object({
    name: z.string().describe("The label to inspect, e.g. 'INBOX' or 'Work'")
  }),
  execute: async ({ name }) => {
    const { agent } = getCurrentAgent<Chat>();

    try {
      const label = await findLabel(agent!, name);
      if (!label) return labelNotFound(name, await fetchLabels(agent!));

      const details = (await agent!.makeGmailApiRequest(
        `users/me/labels/${label.id}`
      )) as GmailLabel;

      return `🏷️ **${details.name}** — ${details.messagesTotal ?? 0} messages (${
        details.messagesUnread ?? 0
      } unread), ${details.threadsTotal ?? 0} threads`;
    } catch (error: any) {
      const authError = handleGmailAuthError(error);
      return authError || `❌ Could not read the label: ${error.message}`;
    }
  }
});

export const applyLabelToSearch = tool({
  description:
    "Apply and/or remove labels on every email matching a Gmail search query, in one bulk operation. Use for requests like 'label all emails from x as Work' or 'archive everything from newsletters'.",
  parameters: z.object({
    query: z
      .string()
      .describe(
        "Gmail search query, e.g. 'from:billing@stripe.com', 'older_than:1y is:unread'"
      ),
    addLabels: z
      .array(z.string())
      .optional()
      .describe("Label names to add. Labels are created if they don't exist."),
    removeLabels: z
      .array(z.string())
      .optional()
      .describe(
        "Label names to remove. Use 'INBOX' to archive, 'UNREAD' to mark read."
      ),
    maxEmails: z
      .number()
      .min(1)
      .max(500)
      .default(100)
      .describe("Safety cap on how many emails to touch (max 500)")
  }),
  execute: async ({ query, addLabels, removeLabels, maxEmails }) => {
    const { agent } = getCurrentAgent<Chat>();

    if (!addLabels?.length && !removeLabels?.length) {
      return "❌ Tell me which labels to add or remove.";
    }

    try {
      const labels = await fetchLabels(agent!);
      const byName = new Map(
        labels.map((l) => [l.name.toLowerCase(), l] as const)
      );

      const resolve = async (names: string[]) => {
        const ids: string[] = [];
        for (const name of names) {
          const existing =
            byName.get(name.toLowerCase()) ||
            labels.find((l) => l.id === name.toUpperCase());
          if (existing) {
            ids.push(existing.id);
            continue;
          }
          // create missing labels so the whole request can still succeed
          const created = (await agent!.makeGmailApiRequest("users/me/labels", {
            method: "POST",
            body: JSON.stringify({
              name,
              labelListVisibility: "labelShow",
              messageListVisibility: "show"
            })
          })) as GmailLabel;
          byName.set(created.name.toLowerCase(), created);
          ids.push(created.id);
        }
        return ids;
      };

      const addLabelIds = addLabels?.length ? await resolve(addLabels) : [];
      const removeLabelIds = removeLabels?.length
        ? await resolve(removeLabels)
        : [];

      const search = (await agent!.makeGmailApiRequest(
        `users/me/messages?q=${encodeURIComponent(query)}&maxResults=${maxEmails}`
      )) as { messages?: { id: string }[] };

      const ids = (search.messages || []).map((m) => m.id);
      if (ids.length === 0) return `No emails match "${query}".`;

      // batchModify takes up to 1000 ids per call
      for (let i = 0; i < ids.length; i += 500) {
        await agent!.makeGmailApiRequest("users/me/messages/batchModify", {
          method: "POST",
          body: JSON.stringify({
            ids: ids.slice(i, i + 500),
            ...(addLabelIds.length ? { addLabelIds } : {}),
            ...(removeLabelIds.length ? { removeLabelIds } : {})
          })
        });
      }

      const changes = [
        addLabels?.length ? `added ${addLabels.join(", ")}` : "",
        removeLabels?.length ? `removed ${removeLabels.join(", ")}` : ""
      ]
        .filter(Boolean)
        .join(" and ");

      return `✅ Updated ${ids.length} email${ids.length === 1 ? "" : "s"} matching "${query}" — ${changes}.`;
    } catch (error: any) {
      const authError = handleGmailAuthError(error);
      return authError || `❌ Bulk label update failed: ${error.message}`;
    }
  }
});
