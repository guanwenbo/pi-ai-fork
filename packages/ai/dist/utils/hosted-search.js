import { LocalRequestError, prepareLocalRequest } from "./local-request-error.js";
const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const nonempty = (value) => typeof value === "string" && value.length > 0;
function requireValid(valid) {
    if (!valid)
        throw new LocalRequestError("context-validation");
}
function validateJson(value, ancestors = new Set()) {
    if (value === null || typeof value === "string" || typeof value === "boolean")
        return;
    if (typeof value === "number") {
        requireValid(Number.isFinite(value));
        return;
    }
    requireValid(typeof value === "object" && !ancestors.has(value));
    requireValid(Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
    ancestors.add(value);
    for (const entry of Object.values(value))
        validateJson(entry, ancestors);
    ancestors.delete(value);
}
export function normalizeHostedSearchContent(value) {
    return prepareLocalRequest("context-validation", () => {
        requireValid(record(value) && value.type === "hostedSearch");
        const wire = value.wire;
        requireValid(wire == null || record(wire));
        const blockId = value.blockId ?? wire?.id ?? wire?.tool_use_id;
        requireValid(nonempty(blockId));
        switch (value.phase) {
            case "server_tool_use": {
                requireValid(nonempty(value.name));
                const input = value.input ?? {};
                requireValid(record(input));
                validateJson(input);
                return { ...value, blockId, input };
            }
            case "web_search_tool_result":
                requireValid(record(wire));
                requireValid(wire.type === undefined || wire.type === "web_search_tool_result" || wire.type === "web_search_tool_result_error");
                requireValid(wire.tool_use_id === undefined || nonempty(wire.tool_use_id));
                requireValid(wire.content !== undefined);
                requireValid(value.isError === undefined || typeof value.isError === "boolean");
                validateJson(wire);
                return { ...value, blockId, isError: value.isError ?? wire.type === "web_search_tool_result_error" };
            case "web_search_call":
                if (wire != null) {
                    requireValid(wire.type === "web_search_call" && nonempty(wire.id));
                    validateJson(wire);
                }
                requireValid(value.status === undefined || typeof value.status === "string");
                return { ...value, blockId };
            default:
                throw new LocalRequestError("context-validation");
        }
    });
}
export function hostedSearchReplayProjection(value, options) {
    const block = normalizeHostedSearchContent(value);
    // One projection for estimation and replay avoids counting wire plus display summaries twice.
    // Without a target, estimate conservatively; with one, preserve the adapter's model boundary.
    const api = options?.api ?? (block.phase === "web_search_call" ? "openai-responses" : "anthropic-messages");
    if (block.phase === "web_search_call") {
        if ((api !== "openai-responses" && api !== "azure-openai-responses" && api !== "openai-codex-responses") || options?.isSameModel === false)
            return undefined;
        return { ...(block.wire ?? { type: "web_search_call", id: block.blockId, status: "completed" }) };
    }
    if (api !== "anthropic-messages")
        return undefined;
    if (block.phase === "server_tool_use")
        return { type: "server_tool_use", id: block.blockId, name: block.name, input: block.input };
    const { type: _type, ...wire } = block.wire;
    return {
        type: block.isError ? "web_search_tool_result_error" : "web_search_tool_result",
        tool_use_id: block.blockId,
        ...wire,
    };
}
export function validateHostedSearchMessages(messages) {
    for (const message of messages) {
        if (message.role !== "assistant")
            continue;
        requireValid(Array.isArray(message.content));
        for (const block of message.content) {
            requireValid(record(block));
            switch (block.type) {
                case "hostedSearch": normalizeHostedSearchContent(block); break;
                case "text": requireValid(typeof block.text === "string"); break;
                case "thinking": requireValid(typeof block.thinking === "string"); break;
                case "toolCall":
                    requireValid(nonempty(block.name) && nonempty(block.id) && record(block.arguments));
                    validateJson(block.arguments);
                    break;
                default: throw new LocalRequestError("context-validation");
            }
        }
    }
}
