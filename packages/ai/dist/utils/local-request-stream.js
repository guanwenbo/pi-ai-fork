import { AssistantMessageEventStream } from "./event-stream.js";
import { asLocalRequestError, localRequestErrorDetails } from "./local-request-error.js";
export function withLocalRequestErrors(model, options, prepare) {
    try {
        return prepare();
    }
    catch (error) {
        // 只包围同步 setup/buildBaseOptions；网络及响应解析仍由原 adapter 处理。
        const details = localRequestErrorDetails(asLocalRequestError(error, "request-preparation"));
        const aborted = options?.signal?.aborted === true;
        const message = {
            role: "assistant", content: [], api: model.api, provider: model.provider, model: model.id,
            usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0,
                cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
            stopReason: aborted ? "aborted" : "error", timestamp: Date.now(),
            errorMessage: aborted ? "Request was aborted" : details.message,
            ...(aborted ? {} : { errorDetails: details }),
        };
        const stream = new AssistantMessageEventStream();
        stream.push({ type: "error", reason: message.stopReason, error: message });
        stream.end();
        return stream;
    }
}
