export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: string;
  scope: string;
}

export interface UserInfo {
  email: string;
  name: string;
  id: string;
}

export interface StoredTokenData {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  email: string;
  name: string;
}

export interface GmailConnectionStatus {
  connected: boolean;
  email?: string;
  name?: string;
  loading: boolean;
}

export interface EmailContent {
  id: string;
  subject: string;
  from: string;
  date: string;
  body: string;
  snippet: string;
  htmlBody?: string;
  isHtml?: boolean;
  /** Body was shortened for a list result - fetch details for the full message */
  truncated?: boolean;
}

export interface GmailMessage {
  id: string;
  threadId?: string;
  labelIds?: string[];
  snippet?: string;
  payload?: {
    headers?: Array<{ name: string; value: string }>;
    mimeType?: string;
    body?: { data?: string };
    parts?: any[];
  };
}

export interface GmailLabel {
  id: string;
  name: string;
  type: "system" | "user";
  messagesTotal?: number;
  messagesUnread?: number;
}

export interface GmailApiRequestOptions {
  method?: string;
  body?: string;
}

export interface GmailLabelSummary {
  id: string;
  name: string;
  type: "system" | "user";
}

export interface EmailLabelSummary {
  id: string;
  labels: string[];
}

export interface SuggestedQuestion {
  text: string;
  action: () => void;
}

export type Theme = "dark" | "light";

export interface Env {
  OPENAI_API_KEY?: string;
  /** Base URL of any OpenAI-compatible API, e.g. https://openrouter.ai/api/v1 */
  OPENAI_BASE_URL?: string;
  /** Model id to use, e.g. gpt-5-mini or openai/gpt-oss-120b */
  OPENAI_MODEL?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REDIRECT_URI?: string;
  GMAIL_TOKENS: KVNamespace;
}

/** Resolved AI provider settings, see `src/model.ts` */
export interface AIProviderConfig {
  apiKey?: string;
  baseURL: string;
  model: string;
  /** True when OPENAI_BASE_URL points somewhere other than the OpenAI API */
  isCustomBaseURL: boolean;
}

export interface AIConfigStatus {
  success: boolean;
  hasApiKey: boolean;
  baseURL: string;
  model: string;
  isCustomBaseURL: boolean;
}
