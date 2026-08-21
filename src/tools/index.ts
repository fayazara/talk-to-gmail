import * as gmailTools from "./gmail";
import * as calendarTools from "./calendar";

// Import generative UI tools
import {
  getLatestEmailsUI,
  searchEmailsUI,
  getEmailDetailsUI,
  summarizeEmailsUI,
  getAllEmailsUI,
  listEmailLabelsUI
} from "./gmail/generative-ui";

import {
  getUpcomingEventsUI,
  getTodayEventsUI,
  getEventDetailsUI,
  searchEventsUI
} from "./calendar/generative-ui";

import {
  scheduleTask,
  getScheduledTasks,
  cancelScheduledTask
} from "./general";

export const tools = {
  scheduleTask,
  getScheduledTasks,
  cancelScheduledTask,

  // Gmail tools with Generative UI
  getLatestEmails: getLatestEmailsUI,
  getAllEmails: getAllEmailsUI,
  searchEmails: searchEmailsUI,
  getEmailDetails: getEmailDetailsUI,
  summarizeEmails: summarizeEmailsUI,

  // Other Gmail tools (unchanged)
  getLatestEmailDetails: gmailTools.getLatestEmailDetails,
  getUnreadEmailCount: gmailTools.getUnreadEmailCount,

  composeAndSendEmail: gmailTools.composeAndSendEmail,
  forwardEmail: gmailTools.forwardEmail,
  forwardLatestEmail: gmailTools.forwardLatestEmail,
  replyToEmail: gmailTools.replyToEmail,
  replyToLatestEmail: gmailTools.replyToLatestEmail,

  deleteEmail: gmailTools.deleteEmail,
  deleteLatestEmail: gmailTools.deleteLatestEmail,
  markEmailAsReadOrUnread: gmailTools.markEmailAsReadOrUnread,
  // Labels
  listEmailLabels: listEmailLabelsUI,
  manageEmailLabels: gmailTools.manageEmailLabels,
  createLabel: gmailTools.createLabel,
  renameLabel: gmailTools.renameLabel,
  deleteLabel: gmailTools.deleteLabel,
  getLabelStats: gmailTools.getLabelStats,
  applyLabelToSearch: gmailTools.applyLabelToSearch,

  // Inbox organisation
  archiveEmail: gmailTools.archiveEmail,
  starEmail: gmailTools.starEmail,
  markEmailImportant: gmailTools.markEmailImportant,
  reportSpam: gmailTools.reportSpam,
  getMailboxOverview: gmailTools.getMailboxOverview,

  // Drafts
  createDraft: gmailTools.createDraft,
  listDrafts: gmailTools.listDrafts,
  sendDraft: gmailTools.sendDraft,
  deleteDraft: gmailTools.deleteDraft,

  // Calendar tools with Generative UI
  getUpcomingEvents: getUpcomingEventsUI,
  getTodayEvents: getTodayEventsUI,
  getEventDetails: getEventDetailsUI,
  searchEvents: searchEventsUI,

  // Other Calendar tools (unchanged)
  createEvent: calendarTools.createEvent,
  scheduleQuickMeeting: calendarTools.scheduleQuickMeeting,
  updateEvent: calendarTools.updateEvent,
  deleteEvent: calendarTools.deleteEvent
};

export type { tools as ToolSet };
export type ToolName = keyof typeof tools;
