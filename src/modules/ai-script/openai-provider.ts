export type OpenAIReasoningEffort = 'none' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';

export type OpenAIRequestOptions = {
  responseJsonSchema?: { name: string; schema: object; strict?: boolean };
  maxOutputTokens?: number;
  reasoningEffort?: OpenAIReasoningEffort;
  temperature?: number;
  timeoutMs?: number;
  retries?: number;
  onWait?: (ms: number) => void;
  onUsage?: (usage: unknown) => void;
};

export class OpenAIRateLimitError extends Error {
  constructor(readonly retryAfterMs?: number, message = 'OpenAI API error [429]') {
    super(message);
  }
}

export class OpenAIRequestError extends Error {
  constructor(readonly status: number, message = `OpenAI API error [${status}]`, readonly retryable = false) {
    super(message);
  }
}

const RESPONSES_URL = 'https://api.openai.com/v1/responses';

function parseRetryAfterMs(headers: Headers): number | undefined {
  const header = headers.get('retry-after');
  if (!header) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const dateMs = Date.parse(header) - Date.now();
  return Number.isFinite(dateMs) ? Math.max(0, dateMs) : undefined;
}

/** Extracts text and detects refusals from an OpenAI Responses API payload. */
export function extractResponseText(data: any): string {
  // A cut-off answer is never passed on: half a JSON object would only fail later as a parsing error.
  if (data?.status === 'incomplete') {
    const reason = data?.incomplete_details?.reason || 'unknown reason';
    throw new OpenAIRequestError(422, `OpenAI stopped before finishing (${reason}).`, false);
  }
  if (typeof data?.output_text === 'string' && data.output_text.trim()) {
    return data.output_text;
  }
  const parts: string[] = [];
  for (const item of Array.isArray(data?.output) ? data.output : []) {
    if (item?.type !== 'message') continue;
    for (const content of Array.isArray(item?.content) ? item.content : []) {
      if (content?.type === 'refusal') {
        const reason = typeof content.refusal === 'string' && content.refusal.trim() ? content.refusal.trim() : 'Request was refused.';
        throw new OpenAIRequestError(422, `OpenAI refused the request: ${reason}`, false);
      }
      if (content?.type === 'output_text' && typeof content.text === 'string') {
        parts.push(content.text);
      }
    }
  }
  const text = parts.join('');
  if (!text.trim()) {
    const incompleteReason = data?.incomplete_details?.reason;
    if (incompleteReason) {
      throw new OpenAIRequestError(422, `OpenAI stopped before finishing (${incompleteReason}).`, false);
    }
    throw new OpenAIRequestError(502, 'OpenAI returned no output text.', true);
  }
  return text;
}

export class OpenAIProvider {
  private readonly apiKey: string;
  private readonly model: string;

  constructor(apiKey: string, model = 'gpt-6.1-terra') {
    this.apiKey = apiKey.trim();
    this.model = model.trim();
  }

  get modelName() { return this.model; }

  async generateText(prompt: string, systemInstruction?: string, options: OpenAIRequestOptions = {}): Promise<string> {
    return this.call(prompt, systemInstruction, false, options);
  }

  async generateJSON(prompt: string, systemInstruction?: string, options: OpenAIRequestOptions = {}): Promise<string> {
    return this.call(prompt, systemInstruction, true, options);
  }

  private async call(prompt: string, systemInstruction: string | undefined, jsonMode: boolean, options: OpenAIRequestOptions): Promise<string> {
    if (!this.apiKey) throw new OpenAIRequestError(401, 'Set OPENAI_API_KEY before calling OpenAI.', false);

    const body: Record<string, unknown> = {
      model: this.model,
      input: prompt,
    };
    if (systemInstruction) body.instructions = systemInstruction;
    if (options.maxOutputTokens !== undefined) body.max_output_tokens = options.maxOutputTokens;
    if (options.reasoningEffort) body.reasoning = { effort: options.reasoningEffort };
    if (options.temperature !== undefined && !options.reasoningEffort) body.temperature = options.temperature;

    if (jsonMode) {
      if (options.responseJsonSchema) {
        body.text = {
          format: {
            type: 'json_schema',
            name: options.responseJsonSchema.name,
            strict: options.responseJsonSchema.strict ?? true,
            schema: options.responseJsonSchema.schema,
          },
        };
      } else {
        body.text = { format: { type: 'json_object' } };
      }
    }

    const maxRetries = options.retries ?? 3;
    const timeoutMs = options.timeoutMs ?? 120_000;
    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const res = await fetch(RESPONSES_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(timeoutMs),
        });

        if (!res.ok) {
          const details = await res.json().catch(() => undefined);
          const message = typeof details?.error?.message === 'string' && details.error.message.trim()
            ? details.error.message.trim().slice(0, 200)
            : `OpenAI API error [${res.status}]`;

          // No credit left: waiting does not help, so fail at once and let the caller fall back.
          if (res.status === 429 && (details?.error?.code === 'insufficient_quota' || details?.error?.type === 'insufficient_quota')) {
            throw new OpenAIRequestError(429, `OpenAI has no credit left [insufficient_quota]: ${message}`, false);
          }
          if (res.status === 429) {
            const retryAfterMs = parseRetryAfterMs(res.headers);
            const err = new OpenAIRateLimitError(retryAfterMs, `OpenAI rate limit [429]: ${message}`);
            if (attempt < maxRetries) {
              const waitMs = Math.min(30_000, Math.max(1_000, retryAfterMs ?? 2_000 * 2 ** attempt));
              options.onWait?.(waitMs);
              await new Promise(resolve => setTimeout(resolve, waitMs));
              continue;
            }
            throw err;
          }

          const retryable = res.status >= 500;
          if (retryable && attempt < maxRetries) {
            const waitMs = Math.min(15_000, 1_500 * 2 ** attempt);
            options.onWait?.(waitMs);
            await new Promise(resolve => setTimeout(resolve, waitMs));
            continue;
          }
          throw new OpenAIRequestError(res.status, message, retryable);
        }

        const data = await res.json();
        options.onUsage?.(data?.usage);
        return extractResponseText(data);
      } catch (err: any) {
        if (err instanceof OpenAIRateLimitError || err instanceof OpenAIRequestError) {
          lastError = err;
          if (err instanceof OpenAIRateLimitError || !err.retryable || attempt >= maxRetries) throw err;
          const waitMs = Math.min(10_000, 1_000 * 2 ** attempt);
          options.onWait?.(waitMs);
          await new Promise(resolve => setTimeout(resolve, waitMs));
          continue;
        }
        const timedOut = err?.name === 'TimeoutError' || err?.name === 'AbortError';
        lastError = new OpenAIRequestError(timedOut ? 408 : 503, timedOut ? `OpenAI timed out after ${Math.round(timeoutMs / 1000)}s.` : `Could not reach OpenAI: ${err?.message ?? err}`, true);
        if (attempt >= maxRetries) throw lastError;
        const waitMs = Math.min(10_000, 1_000 * 2 ** attempt);
        options.onWait?.(waitMs);
        await new Promise(resolve => setTimeout(resolve, waitMs));
      }
    }

    throw lastError ?? new OpenAIRequestError(500, 'OpenAI request failed.', false);
  }
}
