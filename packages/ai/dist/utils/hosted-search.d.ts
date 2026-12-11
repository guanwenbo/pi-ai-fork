import type { Api, HostedSearchContent, JsonObject, Message } from "../types.ts";
export interface HostedSearchReplayOptions {
    api: Api;
    isSameModel?: boolean;
}
/** Validate and normalize legacy persisted shapes without manufacturing tool-call fields. */
export declare function normalizeHostedSearchContent(value: unknown): HostedSearchContent;
/** The exact provider replay block; undefined means this target does not replay it. */
export declare function hostedSearchReplayProjection(value: unknown, options?: HostedSearchReplayOptions): JsonObject | undefined;
export declare function validateHostedSearchMessages(messages: readonly Message[]): void;
