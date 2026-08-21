import { routeAgentRequest, type Schedule } from "agents";
import { unstable_getSchedulePrompt } from "agents/schedule";
import { AIChatAgent } from "agents/ai-chat-agent";
import {
  createDataStreamResponse,
  generateId,
  streamText,
  type StreamTextOnFinishCallback,
  type ToolSet
} from "ai";

// Local imports
import { processToolCalls } from "./utils";
import { createModel, getAIConfigStatus } from "./model";
import { tools } from "./tools";
import {
  handleGmailOAuthConnect,
  handleGmailOAuthCallback,
  handleGmailOAuthStatus,
  handleGmailOAuthDisconnect,
  getValidGmailToken
} from "./services/auth";
import type { Env, GmailApiRequestOptions } from "./types";
import {
  ROUTES,
  GMAIL_API_BASE,
  CALENDAR_API_BASE,
  SYSTEM_PROMPT,
  ERROR_MESSAGES
} from "./constants";

/**
 * Chat Agent implementation that handles real-time AI chat interactions
 */
export class Chat extends AIChatAgent<Env> {
  /**
   * Handles incoming chat messages and manages the response stream
   * @param onFinish - Callback function executed when streaming completes
   */

  // Public method for tools to access Gmail functionality
  async getGmailToken() {
    return getValidGmailToken(this.env);
  }

  async makeGmailApiRequest(
    endpoint: string,
    options?: GmailApiRequestOptions
  ) {
    const accessToken = await this.getGmailToken();
    const response = await fetch(`${GMAIL_API_BASE}/${endpoint}`, {
      method: options?.method || "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: options?.body
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Gmail API error: ${response.status} ${error}`);
    }

    // Several endpoints (DELETE, batchModify) answer with an empty body
    if (response.status === 204) return {};
    const text = await response.text();
    return text ? JSON.parse(text) : {};
  }

  async makeCalendarApiRequest(
    endpoint: string,
    options?: GmailApiRequestOptions
  ) {
    const accessToken = await this.getGmailToken();
    const response = await fetch(`${CALENDAR_API_BASE}${endpoint}`, {
      method: options?.method || "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: options?.body
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Calendar API error: ${response.status} ${error}`);
    }

    // Several endpoints answer with an empty body
    if (response.status === 204) return {};
    const text = await response.text();
    return text ? JSON.parse(text) : {};
  }

  async onChatMessage(
    onFinish: StreamTextOnFinishCallback<ToolSet>,
    _options?: { abortSignal?: AbortSignal }
  ) {
    // const mcpConnection = await this.mcp.connect(
    //   "https://path-to-mcp-server/sse"
    // );

    // Resolve the model per request so that OPENAI_BASE_URL / OPENAI_MODEL
    // changes are picked up without redeploying the agent
    const model = createModel(this.env);

    // Collect all tools, including MCP tools
    const allTools = {
      ...tools,
      ...this.mcp.unstable_getAITools()
    };

    // Create a streaming response that handles both text and tool outputs
    const dataStreamResponse = createDataStreamResponse({
      // Without this the client just receives a silent, empty stream when the
      // model or a tool fails, which shows up as a blank assistant message
      onError: (error) => {
        console.error("Chat stream failed:", error);
        return error instanceof Error
          ? error.message
          : typeof error === "string"
            ? error
            : "The model request failed.";
      },
      execute: async (dataStream) => {
        // Process any pending tool calls from previous messages
        // This handles human-in-the-loop confirmations for tools
        const processedMessages = await processToolCalls({
          messages: this.messages,
          dataStream,
          tools: allTools,
          executions: {}
        });

        // Stream the AI response using the configured model
        const result = streamText({
          model,
          system: `${SYSTEM_PROMPT}

${unstable_getSchedulePrompt({ date: new Date() })}`,
          messages: processedMessages,
          tools: allTools,
          temperature: 1,
          onFinish: async (args) => {
            onFinish(
              args as Parameters<StreamTextOnFinishCallback<ToolSet>>[0]
            );
            // await this.mcp.closeConnection(mcpConnection.id);
          },
          onError: ({ error }) => {
            // rethrow so createDataStreamResponse.onError forwards it to the UI
            console.error("Error while streaming:", error);
          },
          maxSteps: 10
        });

        // Merge the AI response stream with tool execution outputs
        result.mergeIntoDataStream(dataStream);
      }
    });

    return dataStreamResponse;
  }
  async executeTask(description: string, _task: Schedule<string>) {
    await this.saveMessages([
      ...this.messages,
      {
        id: generateId(),
        role: "user",
        content: `Running scheduled task: ${description}`,
        createdAt: new Date()
      }
    ]);
  }
}

/**
 * Worker entry point that routes incoming requests to the appropriate handler
 */
export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext) {
    const url = new URL(request.url);

    // API health check
    if (url.pathname === ROUTES.CHECK_OPENAI_KEY) {
      return Response.json(getAIConfigStatus(env));
    }

    // Gmail OAuth routes
    if (url.pathname === ROUTES.OAUTH_CONNECT) {
      return handleGmailOAuthConnect(request, env);
    }

    if (url.pathname === ROUTES.OAUTH_CALLBACK) {
      return handleGmailOAuthCallback(request, env);
    }

    if (url.pathname === ROUTES.OAUTH_STATUS) {
      return handleGmailOAuthStatus(request, env);
    }

    if (url.pathname === ROUTES.OAUTH_DISCONNECT) {
      return handleGmailOAuthDisconnect(request, env);
    }

    if (!getAIConfigStatus(env).success) {
      console.error(ERROR_MESSAGES.AI_NOT_CONFIGURED);
    }
    return (
      // Route the request to our agent or return 404 if not found
      (await routeAgentRequest(request, env)) ||
      new Response("Not found", { status: 404 })
    );
  }
} satisfies ExportedHandler<Env>;
