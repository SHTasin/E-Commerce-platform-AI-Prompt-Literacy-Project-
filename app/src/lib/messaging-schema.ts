import { z } from "zod";

/**
 * Pure Zod contracts for the Buyer <-> Seller Messaging API (`/api/messages`,
 * P3-05). No `server-only`, database, or Node-only imports so these schemas
 * can be shared by API routes, client components, and Vitest unit tests.
 */

const MAX_ATTACHMENT_URL_LENGTH = 2048;

/**
 * Accepts only app-relative paths (single leading slash, never protocol-relative
 * `//...`) or absolute `https://` URLs. Rejects whitespace/control characters,
 * backslashes, embedded credentials, and dangerous schemes such as `javascript:`,
 * `data:`, or plain `http:`.
 */
export function isSafeAttachmentUrl(value: string): boolean {
  if (value.length === 0 || value.length > MAX_ATTACHMENT_URL_LENGTH) {
    return false;
  }
  if (/[\u0000-\u001f\u007f\s]/.test(value)) {
    return false;
  }
  if (value.includes("\\")) {
    return false;
  }
  if (value.startsWith("/")) {
    return !value.startsWith("//");
  }

  try {
    const parsed = new URL(value);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname.length > 0 &&
      parsed.username.length === 0 &&
      parsed.password.length === 0
    );
  } catch {
    return false;
  }
}

export const attachmentUrlSchema = z
  .string()
  .trim()
  .max(MAX_ATTACHMENT_URL_LENGTH, "Attachment URL is too long")
  .refine(isSafeAttachmentUrl, {
    message: "attachmentUrl must be a safe relative path or an https URL",
  });

export const sendMessageSchema = z
  .object({
    conversationId: z.string().uuid().optional(),
    sellerId: z.string().uuid().optional(),
    productId: z.string().uuid().optional(),
    body: z.string().trim().min(1).max(2000),
    attachmentUrl: attachmentUrlSchema.optional(),
  })
  .strict();

export type SendMessageInput = z.infer<typeof sendMessageSchema>;

const listLimitSchema = z.preprocess((value) => {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) {
      return Number(trimmed);
    }
  }
  return value;
}, z.number().int().min(1).max(100));

export const listMessagesQuerySchema = z
  .object({
    conversationId: z.string().uuid().optional(),
    limit: listLimitSchema.default(50),
  })
  .strict();

export type ListMessagesQueryInput = z.infer<typeof listMessagesQuerySchema>;
