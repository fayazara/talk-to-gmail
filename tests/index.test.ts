import {
  env,
  createExecutionContext,
  waitOnExecutionContext
} from "cloudflare:test";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
// Could import any other source file/function here
import worker from "../src/server";
import { generateText, streamText } from "ai";
import { z } from "zod";
import { getAIConfig, getAIConfigStatus, createModel } from "../src/model";
import { AI_DEFAULTS } from "../src/constants";

declare module "cloudflare:test" {
  // Controls the type of `import("cloudflare:test").env`
  interface ProvidedEnv extends Env {}
}

// Keep the assertions independent from whatever is configured in `.dev.vars`
beforeEach(() => {
  vi.stubEnv("OPENAI_API_KEY", "");
  vi.stubEnv("OPENAI_BASE_URL", "");
  vi.stubEnv("OPENAI_MODEL", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Chat worker", () => {
  it("responds with Not found", async () => {
    const request = new Request("http://example.com");
    // Create an empty context to pass to `worker.fetch()`
    const ctx = createExecutionContext();
    const response = await worker.fetch(request, env, ctx);
    // Wait for all `Promise`s passed to `ctx.waitUntil()` to settle before running test assertions
    await waitOnExecutionContext(ctx);
    expect(await response.text()).toBe("Not found");
    expect(response.status).toBe(404);
  });

  it("reports the resolved AI config", async () => {
    const request = new Request("http://example.com/check-open-ai-key");
    const ctx = createExecutionContext();
    const response = await worker.fetch(
      request,
      {
        ...env,
        OPENAI_API_KEY: "sk-test",
        OPENAI_BASE_URL: "",
        OPENAI_MODEL: ""
      },
      ctx
    );
    await waitOnExecutionContext(ctx);

    expect(await response.json()).toMatchObject({
      success: true,
      hasApiKey: true,
      baseURL: AI_DEFAULTS.BASE_URL,
      model: AI_DEFAULTS.MODEL,
      isCustomBaseURL: false
    });
  });
});

describe("AI provider config", () => {
  it("falls back to the OpenAI defaults", () => {
    expect(getAIConfig({ OPENAI_API_KEY: "sk-test" })).toEqual({
      apiKey: "sk-test",
      baseURL: AI_DEFAULTS.BASE_URL,
      model: AI_DEFAULTS.MODEL,
      isCustomBaseURL: false
    });
  });

  it("uses a custom base URL and model, trimming trailing slashes", () => {
    expect(
      getAIConfig({
        OPENAI_API_KEY: "sk-or-test",
        OPENAI_BASE_URL: "https://openrouter.ai/api/v1/",
        OPENAI_MODEL: "openai/gpt-4o-mini"
      })
    ).toEqual({
      apiKey: "sk-or-test",
      baseURL: "https://openrouter.ai/api/v1",
      model: "openai/gpt-4o-mini",
      isCustomBaseURL: true
    });
  });

  it("treats blank values as unset", () => {
    const config = getAIConfig({
      OPENAI_API_KEY: "sk-test",
      OPENAI_BASE_URL: "   ",
      OPENAI_MODEL: ""
    });
    expect(config.baseURL).toBe(AI_DEFAULTS.BASE_URL);
    expect(config.model).toBe(AI_DEFAULTS.MODEL);
  });

  it("considers a keyless local endpoint configured", () => {
    expect(
      getAIConfigStatus({ OPENAI_BASE_URL: "http://localhost:11434/v1" })
    ).toMatchObject({
      success: true,
      hasApiKey: false,
      isCustomBaseURL: true
    });
  });

  it("builds a model for the configured provider", () => {
    const model = createModel({
      OPENAI_BASE_URL: "http://localhost:11434/v1",
      OPENAI_MODEL: "qwen3:8b"
    });
    expect(model.modelId).toBe("qwen3:8b");
    expect(model.provider).toBe("openai-compatible.chat");
  });
});

describe("AI provider requests", () => {
  it("sends chat completions to the configured base URL", async () => {
    const calls: { url: string; body: Record<string, unknown> }[] = [];

    vi.stubGlobal("fetch", async (input: RequestInfo, init?: RequestInit) => {
      calls.push({
        url: typeof input === "string" ? input : (input as Request).url,
        body: JSON.parse(String(init?.body))
      });
      return Response.json({
        id: "1",
        object: "chat.completion",
        created: 0,
        model: "qwen3:8b",
        choices: [
          {
            index: 0,
            message: { role: "assistant", content: "hi" },
            finish_reason: "stop"
          }
        ],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 }
      });
    });

    const { text } = await generateText({
      model: createModel({
        OPENAI_BASE_URL: "http://localhost:11434/v1",
        OPENAI_MODEL: "qwen3:8b"
      }),
      prompt: "hello"
    });

    expect(text).toBe("hi");
    expect(calls[0].url).toBe("http://localhost:11434/v1/chat/completions");
    expect(calls[0].body).toMatchObject({ model: "qwen3:8b" });

    vi.unstubAllGlobals();
  });
});

describe("tool call repair", () => {
  // Mirrors what the gateway actually sent: a tool call announced with
  // `"arguments": ""` and no argument chunks after it.
  function sse(...chunks: Record<string, unknown>[]) {
    return `${chunks.map((c) => `data: ${JSON.stringify(c)}`).join("\n\n")}\n\ndata: [DONE]\n\n`;
  }

  function streamResponse(body: string) {
    return new Response(body, {
      headers: { "Content-Type": "text/event-stream" }
    });
  }

  const base = {
    id: "1",
    object: "chat.completion.chunk",
    created: 0,
    model: "claude-sonnet-5"
  };

  async function collectToolCalls(body: string) {
    vi.stubGlobal("fetch", async () => streamResponse(body));

    const result = streamText({
      model: createModel({
        OPENAI_BASE_URL: "https://gateway.example/v1",
        OPENAI_MODEL: "some-model"
      }),
      prompt: "go",
      tools: {
        listEmailLabels: {
          description: "list labels",
          parameters: z.object({ messageId: z.string().optional() })
        },
        searchEmails: {
          description: "search",
          parameters: z.object({ query: z.string() })
        }
      }
    });

    const calls: { toolName: string; args: unknown }[] = [];
    for await (const part of result.fullStream) {
      if (part.type === "tool-call") {
        calls.push({ toolName: part.toolName, args: part.args });
      }
    }
    vi.unstubAllGlobals();
    return calls;
  }

  it("recovers a tool call sent with empty arguments", async () => {
    const calls = await collectToolCalls(
      sse(
        { ...base, choices: [{ index: 0, delta: { role: "assistant" } }] },
        {
          ...base,
          choices: [
            {
              index: 0,
              delta: {
                tool_calls: [
                  {
                    index: 0,
                    id: "toolu_1",
                    type: "function",
                    function: { name: "listEmailLabels", arguments: "" }
                  }
                ]
              }
            }
          ]
        },
        {
          ...base,
          choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }]
        }
      )
    );

    expect(calls).toEqual([{ toolName: "listEmailLabels", args: {} }]);
  });

  it("leaves streamed arguments intact", async () => {
    const calls = await collectToolCalls(
      sse(
        {
          ...base,
          choices: [
            {
              index: 0,
              delta: {
                tool_calls: [
                  {
                    index: 0,
                    id: "toolu_2",
                    type: "function",
                    function: { name: "searchEmails", arguments: "" }
                  }
                ]
              }
            }
          ]
        },
        {
          ...base,
          choices: [
            {
              index: 0,
              delta: {
                tool_calls: [
                  { index: 0, function: { arguments: '{"query":"from:' } }
                ]
              }
            }
          ]
        },
        {
          ...base,
          choices: [
            {
              index: 0,
              delta: {
                tool_calls: [{ index: 0, function: { arguments: 'bob"}' } }]
              }
            }
          ]
        },
        {
          ...base,
          choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }]
        }
      )
    );

    expect(calls).toEqual([
      { toolName: "searchEmails", args: { query: "from:bob" } }
    ]);
  });
});
