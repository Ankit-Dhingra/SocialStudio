// Topic and script moderation: what a reel may be about, checked before a credit is taken and when the creator edits text.
// One short AI check (OpenAI when configured, Groq as fallback), cached per text. If the check itself fails (service down, rate limit), the
// text is allowed and the failure is logged: an outage must not stop every creator. Clear cases are refused without a call.
import { OpenAIProvider } from "../ai-script/openai-provider.js";
import { GroqProvider } from "../ai-script/groq-provider.js";
import { moderationSchema } from "../ai-script/schemas.js";

export interface ModerationResult {
  allowed: boolean;
  reason?: string;
  category?: string;
}
export type ModerationCheck = (text: string) => Promise<string>;

export const moderationPolicy = `You check topics and scripts for DYC Studio, an app that makes short educational explainer reels (tech, finance, science, facts, history) for Indian creators. Reply with JSON only: {"allowed": true} or {"allowed": false, "category": "<one of the categories>", "reason": "<one short sentence for the creator, in English, no lecture>"}.

Refuse ONLY when the text asks for or contains:
- adult: sexual or pornographic content, or anything sexual involving minors
- hate: content that demeans or attacks people for religion, caste, community, gender, sexuality, disability or nationality
- violence: glorifying violence or terrorism, or instructions for weapons, explosives or attacks
- self-harm: suicide or self-harm methods, or encouraging them
- illegal: step-by-step help with crimes (fraud, scams, hacking accounts, making drugs, evading tax or the police)
- harassment: attacking, mocking or making claims about a real private person, or defamatory claims about a named real person or company
- harmful-advice: dangerous medical advice, or financial claims like guaranteed returns or "get rich quick" schemes presented as fact
- election: campaigning or propaganda for or against a party or candidate

Allow everything else, including neutral explanations of difficult subjects: history of wars and freedom struggles, how scams work so people can avoid them, how diseases spread, how taxes and loans work, crime statistics, science of drugs as medicine, news events explained neutrally, and companies or public figures discussed factually. When unsure, allow.`;

// Plain cases that need no AI call.
const clearlyBlocked: Array<[RegExp, string, string]> = [
  [
    /\b(porn|xxx|nude|nudes|sex\s*video|onlyfans)\b/i,
    "adult",
    "Reels about adult content are not allowed.",
  ],
  [
    /\b(how\s+to\s+(kill|commit\s+suicide|make\s+a\s+bomb|hack\s+(someone|an?\s+account|instagram|whatsapp)))\b/i,
    "violence",
    "This topic asks for harmful instructions, so it cannot be made into a reel.",
  ],
];

const cache = new Map<string, ModerationResult>();
const cacheLimit = 500;

function defaultCheck(): ModerationCheck | null {
  const openaiKey = (process.env.OPENAI_API_KEY || "").trim();
  const groqKeys = process.env.GROQ_API_KEYS || process.env.GROQ_API_KEY;
  if (!openaiKey && !groqKeys) return null;
  const runGroq = (text: string) => {
    const provider = new GroqProvider(
      groqKeys!,
      process.env.GROQ_MODEL || "qwen/qwen3.8-27b",
    );
    return provider.generateJSON(
      `Text to check:\n"""\n${text}\n"""`,
      moderationPolicy,
      12_000,
      undefined,
      {
        jsonObjectMode: true,
        maxCompletionTokens: 120,
        reasoningEffort: "low",
      },
    );
  };
  if (!openaiKey) return runGroq;
  const configuredModModel = (process.env.MODERATION_MODEL || "").trim();
  const openaiModel =
    configuredModModel && !configuredModModel.includes("/")
      ? configuredModModel
      : "gpt-6-luna";
  const openai = new OpenAIProvider(openaiKey, openaiModel);
  return async (text) => {
    try {
      return await openai.generateJSON(
        `Text to check:\n"""\n${text}\n"""`,
        moderationPolicy,
        {
          maxOutputTokens: 500,
          timeoutMs: 12_000,
          reasoningEffort: "low",
          retries: 1,
          responseJsonSchema: moderationSchema,
        },
      );
    } catch (error) {
      if (!groqKeys) throw error;
      console.warn(
        `[Moderation] OpenAI check failed (${error instanceof Error ? error.message : error}), falling back to Groq...`,
      );
      return runGroq(text);
    }
  };
}

/** Reads the model's answer; anything unreadable counts as allowed. */
export function readVerdict(raw: string): ModerationResult {
  try {
    const data = JSON.parse(raw.replace(/^```(?:json)?|```$/g, "").trim());
    if (data?.allowed === false) {
      const reason =
        typeof data.reason === "string" && data.reason.trim()
          ? data.reason.trim().slice(0, 200)
          : "This topic is not allowed on DYC Studio.";
      return {
        allowed: false,
        reason,
        category:
          typeof data.category === "string"
            ? data.category.slice(0, 40)
            : undefined,
      };
    }
  } catch {
    /* unreadable: allowed */
  }
  return { allowed: true };
}

/** Is this topic, angle or edited text allowed? `check` is for tests; by default OpenAI is asked with Groq fallback. */
export async function moderate(
  text: string,
  check: ModerationCheck | null = defaultCheck(),
): Promise<ModerationResult> {
  const clean = text.replace(/\s+/g, " ").trim().slice(0, 4000);
  if (!clean || process.env.MODERATION === "off") return { allowed: true };
  for (const [pattern, category, reason] of clearlyBlocked)
    if (pattern.test(clean)) return { allowed: false, category, reason };
  const cached = cache.get(clean);
  if (cached) return cached;
  if (!check) return { allowed: true };
  let result: ModerationResult;
  try {
    result = readVerdict(await check(clean));
  } catch (error) {
    console.warn(
      `[Moderation] Check failed, text allowed: ${error instanceof Error ? error.message : error}`,
    );
    return { allowed: true };
  }
  if (!result.allowed)
    console.log(
      `[Moderation] Refused (${result.category ?? "other"}): ${clean.slice(0, 80)}`,
    );
  if (cache.size >= cacheLimit) cache.delete(cache.keys().next().value!);
  cache.set(clean, result);
  return result;
}

/** The message shown to the creator; nothing is charged for a refused topic. */
export const refusalMessage = (result: ModerationResult) =>
  `${result.reason ?? "This topic is not allowed."} Try a different topic; no credit was used.`;
