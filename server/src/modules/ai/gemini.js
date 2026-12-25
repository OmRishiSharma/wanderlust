// The only file that talks to the AI provider. Plain fetch: timeout, bounded retries, no SDK.
const config = require("../../config");
const logger = console;

const RETRIABLE = new Set([429, 500, 502, 503, 504]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class ProviderError extends Error {
    constructor(message, retriable = false) {
        super(message);
        this.retriable = retriable;
    }
}

async function once({ system, contents, schema }) {
    const { apiKey, baseUrl, model, timeoutMs, maxOutputTokens } = config.ai;
    let res;
    try {
        res = await fetch(`${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
            method: "POST",
            headers: { "content-type": "application/json", "x-goog-api-key": apiKey }, // never in the URL
            body: JSON.stringify({
                systemInstruction: { parts: [{ text: system }] },
                contents,
                generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema, maxOutputTokens },
            }),
            signal: AbortSignal.timeout(timeoutMs),
        });
    } catch (e) {
        throw new ProviderError(`network: ${e.name}`, true);
    }
    if (!res.ok) throw new ProviderError(`HTTP ${res.status}`, RETRIABLE.has(res.status));
    const body = await res.json().catch(() => {
        throw new ProviderError("unreadable response", true);
    });
    const usage = body.usageMetadata || {};
    const candidate = body.candidates?.[0];
    const text = (candidate?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("");
    return {
        text,
        finishReason: candidate?.finishReason || body.promptFeedback?.blockReason || "NONE",
        inputTokens: usage.promptTokenCount || 0,
        outputTokens: (usage.candidatesTokenCount || 0) + (usage.thoughtsTokenCount || 0),
    };
}

// Calls the model and runs `accept` on its text. Temporary failures and unusable replies
// are retried; every attempt's tokens are counted.
async function generate(request, accept) {
    const spent = { inputTokens: 0, outputTokens: 0 };
    let failure;
    for (let attempt = 0; attempt <= config.ai.retries; attempt++) {
        if (attempt) await sleep(config.ai.retryDelayMs * attempt);
        const started = Date.now();
        try {
            const reply = await once(request);
            spent.inputTokens += reply.inputTokens;
            spent.outputTokens += reply.outputTokens;
            let value;
            try {
                if (reply.finishReason !== "STOP") throw new Error(reply.finishReason);
                value = accept(reply.text);
            } catch (e) {
                throw new ProviderError(`unusable reply: ${e.message.slice(0, 120)}`, reply.finishReason === "STOP" || reply.finishReason === "MAX_TOKENS");
            }
            logger.log(`[ai] ${config.ai.model} ok in ${Date.now() - started}ms, ${reply.inputTokens}+${reply.outputTokens} tokens`);
            return { value, ...spent };
        } catch (e) {
            failure = e;
            logger.warn(`[ai] ${config.ai.model} failed (attempt ${attempt + 1}): ${e.message}`);
            if (!e.retriable) break;
        }
    }
    throw Object.assign(failure, spent);
}

module.exports = { generate };
