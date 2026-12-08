import type { Usage } from "./types";

/**
 * Minimal OpenRouter chat client (OpenAI-compatible API). Cost comes back in usage.cost (credits = USD)
 * on every response; no extra request parameter is needed (OpenRouter docs: usage accounting).
 */
/** Message parts for models that read images or PDFs (OpenRouter multimodal format). */
export type ContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } }
  | { type: "file"; file: { filename: string; file_data: string } };

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string | ContentPart[] };

export type ChatRequest = {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  /** Ask for a JSON object (response_format json_object); falls back to plain text if the model rejects it. */
  json?: boolean;
};

export type ChatResponse = { content: string; model: string; usage: Usage };

export type ChatFn = (req: ChatRequest) => Promise<ChatResponse>;

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

export class OpenRouterError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function createOpenRouterChat(apiKey: string | undefined = process.env.OPENROUTER_API_KEY): ChatFn {
  if (!apiKey) throw new Error("OPENROUTER_API_KEY is not set (add it to .env.local)");

  return async function chat(req: ChatRequest): Promise<ChatResponse> {
    let useJson = req.json ?? false;
    for (let attempt = 1; ; attempt++) {
      const body: Record<string, unknown> = {
        model: req.model,
        messages: req.messages,
        temperature: req.temperature ?? 0.7,
        max_tokens: req.maxTokens ?? 4000,
      };
      if (useJson) body.response_format = { type: "json_object" };

      let res: Response;
      try {
        res = await fetch(ENDPOINT, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            "X-Title": "IELTS Reading Trainer",
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(300_000),
        });
      } catch (err) {
        // Network hiccups (slow connection here): retry a few times.
        if (attempt < 4) {
          await sleep(2000 * attempt);
          continue;
        }
        throw err;
      }

      if (!res.ok) {
        const text = await res.text();
        if (useJson && res.status === 400 && /response_format|json/i.test(text)) {
          useJson = false; // model does not support JSON mode: ask in the prompt only
          continue;
        }
        if ((res.status === 429 || res.status >= 500) && attempt < 5) {
          await sleep(3000 * attempt);
          continue;
        }
        throw new OpenRouterError(`OpenRouter ${res.status}: ${text.slice(0, 300)}`, res.status);
      }

      const data = (await res.json()) as {
        model?: string;
        choices?: { message?: { content?: string } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number };
        error?: { message?: string };
      };
      if (data.error) throw new OpenRouterError(`OpenRouter error: ${data.error.message}`, 502);
      const content = data.choices?.[0]?.message?.content ?? "";
      if (!content && attempt < 3) continue;
      return {
        content,
        model: data.model ?? req.model,
        usage: {
          promptTokens: data.usage?.prompt_tokens ?? 0,
          completionTokens: data.usage?.completion_tokens ?? 0,
          cost: data.usage?.cost ?? 0,
        },
      };
    }
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Pulls the first JSON object out of a model reply (tolerates ```json fences and stray text). */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("No JSON object in model reply");
  return JSON.parse(candidate.slice(start, end + 1));
}

export function addUsage(a: Usage, b: Usage): Usage {
  return {
    promptTokens: a.promptTokens + b.promptTokens,
    completionTokens: a.completionTokens + b.completionTokens,
    cost: a.cost + b.cost,
  };
}

export const ZERO_USAGE: Usage = { promptTokens: 0, completionTokens: 0, cost: 0 };
