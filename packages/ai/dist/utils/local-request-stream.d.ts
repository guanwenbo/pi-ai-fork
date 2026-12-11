import type { Api, AssistantMessageEventStream, Model } from "../types.ts";
/** Guard synchronous adapter setup without classifying transport errors. */
export declare function withLocalRequestErrors(model: Model<Api>, options: { signal?: AbortSignal } | undefined, prepare: () => AssistantMessageEventStream): AssistantMessageEventStream;
