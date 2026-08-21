import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModelV1 } from "ai";

import { AI_DEFAULTS } from "./constants";
import type { AIConfigStatus, AIProviderConfig, Env } from "./types";

type AIEnvKey = "OPENAI_API_KEY" | "OPENAI_BASE_URL" | "OPENAI_MODEL";

/**
 * Reads a variable from the Worker bindings first, then falls back to
 * `process.env` (populated by `.dev.vars` locally and by secrets in
 * production). Empty strings are treated as "not set" so that a blank entry in
 * `.dev.vars` still falls back to the default.
 */
function readEnv(key: AIEnvKey, env?: Partial<Env>): string | undefined {
  const candidates = [
    env?.[key],
    typeof process !== "undefined"
      ? (process.env as Record<string, string | undefined> | undefined)?.[key]
      : undefined
  ];

  for (const candidate of candidates) {
    const value = candidate?.trim();
    if (value) return value;
  }

  return undefined;
}

/**
 * Resolves the AI provider settings from the environment.
 *
 * - `OPENAI_API_KEY` - key for the provider (optional for local servers)
 * - `OPENAI_BASE_URL` - any OpenAI-compatible endpoint, defaults to OpenAI
 * - `OPENAI_MODEL` - model id, defaults to `gpt-5-mini`
 */
export function getAIConfig(env?: Partial<Env>): AIProviderConfig {
  const apiKey = readEnv("OPENAI_API_KEY", env);
  const baseURL = (
    readEnv("OPENAI_BASE_URL", env) ?? AI_DEFAULTS.BASE_URL
  ).replace(/\/+$/, "");
  const model = readEnv("OPENAI_MODEL", env) ?? AI_DEFAULTS.MODEL;

  return {
    apiKey,
    baseURL,
    model,
    isCustomBaseURL: baseURL !== AI_DEFAULTS.BASE_URL
  };
}

/**
 * Reports whether the agent has enough configuration to talk to a model.
 * A custom base URL counts as configured even without a key, because local
 * servers (Ollama, LM Studio, llama.cpp, ...) don't require one.
 */
export function getAIConfigStatus(env?: Partial<Env>): AIConfigStatus {
  const { apiKey, baseURL, model, isCustomBaseURL } = getAIConfig(env);
  const hasApiKey = !!apiKey;

  return {
    success: hasApiKey || isCustomBaseURL,
    hasApiKey,
    baseURL,
    model,
    isCustomBaseURL
  };
}

/**
 * Some OpenAI-compatible gateways announce a tool call but send
 * `"arguments": ""` instead of `"arguments": "{}"` when the tool takes no
 * arguments. The SDK cannot parse that, silently drops the tool call, and the
 * user is left with an empty assistant message.
 *
 * Arguments normally stream in fragments, so we cannot simply replace an empty
 * value - that would corrupt calls whose arguments arrive in later chunks.
 * Instead we remember which calls received arguments and inject `{}` for the
 * ones that never did, right before the stream finishes.
 */
class ToolArgumentRepair {
  /** tool call index -> whether any argument text arrived for it */
  private readonly calls = new Map<number, boolean>();

  /** Rewrites a run of complete SSE lines. */
  repair(sse: string): string {
    const out: string[] = [];

    for (const line of sse.split("\n")) {
      if (!line.startsWith("data: ") || line.includes("[DONE]")) {
        out.push(line);
        continue;
      }

      let chunk: Record<string, any>;
      try {
        chunk = JSON.parse(line.slice(6));
      } catch {
        out.push(line);
        continue;
      }

      const choice = chunk?.choices?.[0];
      if (!choice) {
        out.push(line);
        continue;
      }

      for (const call of choice.delta?.tool_calls ?? []) {
        const index = call?.index ?? 0;
        if (call?.function?.arguments) {
          this.calls.set(index, true);
        } else if (!this.calls.has(index)) {
          this.calls.set(index, false);
        }
      }

      if (choice.finish_reason) {
        for (const [index, hasArguments] of this.calls) {
          if (hasArguments) continue;
          out.push(
            "",
            `data: ${JSON.stringify({
              ...chunk,
              choices: [
                {
                  index: choice.index ?? 0,
                  delta: {
                    tool_calls: [{ index, function: { arguments: "{}" } }]
                  },
                  finish_reason: null
                }
              ]
            })}`,
            ""
          );
          this.calls.set(index, true);
        }
      }

      out.push(line);
    }

    return out.join("\n");
  }
}

/** Wraps fetch so streamed and non-streamed tool calls are always parsable. */
const repairingFetch: typeof fetch = async (input, init) => {
  const response = await fetch(input, init);
  const contentType = response.headers.get("content-type") ?? "";

  if (!response.body || !contentType.includes("text/event-stream")) {
    if (!contentType.includes("application/json")) return response;

    const body = await response.json<Record<string, any>>();
    for (const choice of body?.choices ?? []) {
      for (const call of choice?.message?.tool_calls ?? []) {
        if (call?.function && !call.function.arguments) {
          call.function.arguments = "{}";
        }
      }
    }
    return Response.json(body, { status: response.status });
  }

  const repair = new ToolArgumentRepair();
  let buffer = "";

  const stream = response.body
    .pipeThrough(new TextDecoderStream())
    .pipeThrough(
      new TransformStream<string, string>({
        transform(text, controller) {
          buffer += text;
          // only rewrite whole lines, keep the partial tail buffered
          const cut = buffer.lastIndexOf("\n");
          if (cut === -1) return;
          controller.enqueue(repair.repair(buffer.slice(0, cut + 1)));
          buffer = buffer.slice(cut + 1);
        },
        flush(controller) {
          if (buffer) controller.enqueue(repair.repair(buffer));
        }
      })
    )
    .pipeThrough(new TextEncoderStream());

  // content-encoding/length no longer describe the body we hand back
  const headers = new Headers(response.headers);
  headers.delete("content-encoding");
  headers.delete("content-length");

  return new Response(stream, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
};

/**
 * Builds the language model used by the chat agent. Any OpenAI-compatible
 * `/chat/completions` endpoint works; third party endpoints use the SDK's
 * `compatible` mode so that OpenAI-only request fields are left out.
 */
export function createModel(env?: Partial<Env>): LanguageModelV1 {
  const { apiKey, baseURL, model, isCustomBaseURL } = getAIConfig(env);

  const provider = createOpenAI({
    // Leaving this undefined lets the SDK read OPENAI_API_KEY itself and raise
    // its own "API key is missing" error when nothing is configured.
    apiKey:
      apiKey ?? (isCustomBaseURL ? AI_DEFAULTS.PLACEHOLDER_API_KEY : undefined),
    baseURL,
    compatibility: isCustomBaseURL ? "compatible" : "strict",
    name: isCustomBaseURL ? "openai-compatible" : "openai",
    fetch: repairingFetch
  });

  return provider(model);
}
