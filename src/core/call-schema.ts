// Call documents. A call is two insert-only documents: a send document written before the request
// goes on the wire, and a completion document written when it finishes (plan.md, Approach).
// Every document read from or written to MongoDB is parsed with these schemas (tech-stack.md).
import { z } from 'zod';

const HeaderListSchema = z.array(z.tuple([z.string(), z.string()]));

/** A body over the inline limit, in the `bodies` GridFS bucket (plan.md, Approach). */
export const StoredFileSchema = z.strictObject({
  fileId: z.string().min(1),
  length: z.number().int().positive(),
});
export type StoredFile = z.infer<typeof StoredFileSchema>;

/** Bytes in the document, or a reference to a file. Every reader handles both. */
const StoredBodySchema = z.union([z.instanceof(Uint8Array), StoredFileSchema]);
export type StoredBody = z.infer<typeof StoredBodySchema>;

/** The environment a call was sent against, as it was then: an environment can be edited or deleted later. */
export const EnvironmentSnapshotSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string(),
  baseUrl: z.string().min(1),
});
export type EnvironmentSnapshot = z.infer<typeof EnvironmentSnapshotSchema>;

const sendBase = {
  _id: z.string().min(1),
  schemaVersion: z.literal(1),
  sentAt: z.date(),
  /**
   * Present when the URL was a path joined to this environment's baseUrl (slice 5), or a full URL that starts with it
   * (environment-aware-history).
   */
  environment: EnvironmentSnapshotSchema.optional(),
  /** The saved request the form came from, if any (slice 5). */
  savedRequestId: z.string().min(1).optional(),
  /** Present only when redirects were not followed; absent means they were (follow-redirects). */
  followRedirects: z.literal(false).optional(),
};
const requestBase = {
  method: z.string().min(1),
  url: z.string().min(1),
  /** Exactly as written on the wire, in order (plan.md, wire contract). */
  headers: HeaderListSchema,
};

export const SendDocSchema = z.strictObject({
  ...sendBase,
  request: z.strictObject({
    ...requestBase,
    /** What was sent; `null` for no body. A document written before bodies existed holds `null`. */
    body: StoredBodySchema.nullable(),
  }),
});

/** A send as listed in history: the request without its body (review #9, send-and-record). */
export const SendSummarySchema = z.strictObject({
  ...sendBase,
  request: z.strictObject(requestBase),
});

/**
 * One redirect followed (follow-redirects): the request sent next, as written on the wire but without its bytes, and
 * the status and headers of the response that led to it. The 3xx bodies are not stored.
 */
export const RedirectHopSchema = z.strictObject({
  method: z.string().min(1),
  url: z.string().min(1),
  headers: HeaderListSchema,
  /** Whether the hop sent the body again (307, 308). */
  sentBody: z.boolean(),
  status: z.number().int(),
  responseHeaders: HeaderListSchema,
});
export type RedirectHop = z.infer<typeof RedirectHopSchema>;

const completionBase = {
  _id: z.string().min(1),
  schemaVersion: z.literal(1),
  sendId: z.string().min(1),
  completedAt: z.date(),
  durationMs: z.number().nonnegative(),
  /** The redirects followed before the response (or error) recorded, in order; absent when none. */
  redirects: z.array(RedirectHopSchema).optional(),
};

const CompletionErrorSchema = z.strictObject({
  code: z.enum([
    'timeout',
    'cancelled',
    'network',
    'invalid-request',
    'storage',
  ]),
  message: z.string(),
});
export type CompletionError = z.infer<typeof CompletionErrorSchema>;

export const CompletionDocSchema = z.union([
  z.strictObject({
    ...completionBase,
    response: z.strictObject({
      status: z.number().int(),
      /** As undici reports them: lowercased names. */
      headers: HeaderListSchema,
      body: StoredBodySchema,
    }),
  }),
  z.strictObject({
    ...completionBase,
    error: CompletionErrorSchema,
  }),
]);

export type SendDoc = z.infer<typeof SendDocSchema>;
export type SendSummary = z.infer<typeof SendSummarySchema>;
export type CompletionDoc = z.infer<typeof CompletionDocSchema>;

/** A completion as listed in history: the response without its body (review #9, send-and-record). */
export const CompletionSummarySchema = z.union([
  z.strictObject({
    ...completionBase,
    response: z.strictObject({
      status: z.number().int(),
      headers: HeaderListSchema,
    }),
  }),
  z.strictObject({
    ...completionBase,
    error: CompletionErrorSchema,
  }),
]);
export type CompletionSummary = z.infer<typeof CompletionSummarySchema>;
