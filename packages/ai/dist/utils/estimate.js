import { getSystemMessageText } from "./text.js";
import { hostedSearchReplayProjection, validateHostedSearchMessages } from "./hosted-search.js";
import { LocalRequestError, prepareLocalRequest } from "./local-request-error.js";
const CHARS_PER_TOKEN = 3.5;
const ESTIMATED_IMAGE_CHARS = 4800;
export function calculateContextTokens(usage) {
    return usage.totalTokens || usage.input + usage.output + usage.cacheRead + usage.cacheWrite;
}
function jsonStringify(value) {
    return JSON.stringify(value) ?? "undefined";
}
function estimateTextAndImageContentChars(content) {
    if (typeof content === "string")
        return content.length;
    let chars = 0;
    for (const block of content) {
        if (block.type === "text" && typeof block.text === "string")
            chars += block.text.length;
        else if (block.type === "image")
            chars += ESTIMATED_IMAGE_CHARS;
        else
            throw new LocalRequestError("context-validation");
    }
    return chars;
}
export function estimateTextTokens(text) {
    return Math.ceil(text.length / CHARS_PER_TOKEN);
}
export function estimateTextAndImageContentTokens(content) {
    return prepareLocalRequest("context-estimation", () => Math.ceil(estimateTextAndImageContentChars(content) / CHARS_PER_TOKEN));
}
/** @param {import('../types.js').Message} message @param {import('../types.js').Model<import('../types.js').Api>} [model] */
export function estimateMessageTokens(message, model) {
    return prepareLocalRequest("context-estimation", () => {
        let chars = 0;
        switch (message.role) {
            case "system":
                return estimateTextTokens(getSystemMessageText(message)) + estimateToolsTokens(message.toolsAdded) + estimateToolsTokens(message.toolsRemoved);
            case "user":
            case "toolResult":
                return estimateTextAndImageContentTokens(message.content);
            case "assistant":
                validateHostedSearchMessages([message]);
                break;
            default:
                throw new LocalRequestError("context-validation");
        }
        for (const block of message.content) {
            switch (block.type) {
                case "text": chars += block.text.length; break;
                case "thinking": chars += block.thinking.length; break;
                case "toolCall": chars += block.name.length + jsonStringify(block.arguments).length; break;
                case "hostedSearch": {
                    const projection = hostedSearchReplayProjection(block, model ? {
                        api: model.api,
                        isSameModel: message.api === model.api && message.provider === model.provider && message.model === model.id,
                    } : undefined);
                    if (projection !== undefined)
                        chars += jsonStringify(projection).length;
                    break;
                }
                default: throw new LocalRequestError("context-validation");
            }
        }
        return Math.ceil(chars / CHARS_PER_TOKEN);
    });
}
export function getLastAssistantUsageInfo(messages) {
    let latestPrefixTimestamp = Number.NEGATIVE_INFINITY;
    let usageInfo;
    for (let i = 0; i < messages.length; i++) {
        const message = messages[i];
        // Missing/non-finite timestamps cannot establish a prefix or poison later usage with NaN.
        // Never manufacture timestamps; valid zero and equal timestamps retain their semantics.
        if (!Number.isFinite(message.timestamp))
            throw new LocalRequestError("context-validation");
        if (message.role === "assistant") {
            const assistant = message;
            // A newly inserted prefix (such as a compaction summary) invalidates older usage.
            const usageAppliesToPrefix = assistant.timestamp >= latestPrefixTimestamp;
            if (usageAppliesToPrefix && assistant.stopReason !== "aborted" && assistant.stopReason !== "error" &&
                assistant.usage && Number.isFinite(calculateContextTokens(assistant.usage)) && calculateContextTokens(assistant.usage) > 0) {
                usageInfo = { usage: assistant.usage, index: i };
            }
        }
        // A tail system update affects later candidates, not a preceding valid usage anchor.
        latestPrefixTimestamp = Math.max(latestPrefixTimestamp, message.timestamp);
    }
    return usageInfo;
}
export function estimateContextTokens(context, model) {
    return prepareLocalRequest("context-estimation", () => {
        const messages = "messages" in context ? context.messages : context;
        // A usage fast path must not conceal malformed search history.
        validateHostedSearchMessages(messages);
        const usageInfo = getLastAssistantUsageInfo(messages);
        if (usageInfo) {
            const usageTokens = calculateContextTokens(usageInfo.usage);
            let trailingTokens = 0;
            for (let i = usageInfo.index + 1; i < messages.length; i++)
                trailingTokens += estimateMessageTokens(messages[i], model);
            return { tokens: usageTokens + trailingTokens, usageTokens, trailingTokens, lastUsageIndex: usageInfo.index };
        }
        let tokens = 0;
        for (const message of messages)
            tokens += estimateMessageTokens(message, model);
        return { tokens, usageTokens: 0, trailingTokens: tokens, lastUsageIndex: null };
    });
}
function estimateToolsTokens(tools) {
    if (!tools || tools.length === 0)
        return 0;
    return estimateTextTokens(jsonStringify(tools));
}
