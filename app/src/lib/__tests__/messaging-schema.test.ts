import { describe, expect, it } from "vitest";
import {
  attachmentUrlSchema,
  isSafeAttachmentUrl,
  listMessagesQuerySchema,
  sendMessageSchema,
} from "../messaging-schema";

const VALID_CONVERSATION_ID = "51111111-1111-4111-8111-111111111111";
const VALID_SELLER_ID = "52222222-2222-4222-8222-222222222222";
const VALID_PRODUCT_ID = "53333333-3333-4333-8333-333333333333";

const validMessage = {
  conversationId: VALID_CONVERSATION_ID,
  body: "Hello! Is this handloom saree available in green?",
};

describe("sendMessageSchema", () => {
  it("accepts a valid message and trims the body", () => {
    const parsed = sendMessageSchema.safeParse({
      ...validMessage,
      body: "  Hello! Is this handloom saree available in green?  ",
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    expect(parsed.data).toEqual(validMessage);
  });

  it("accepts optional sellerId, productId, and safe attachmentUrl", () => {
    const parsed = sendMessageSchema.safeParse({
      sellerId: VALID_SELLER_ID,
      productId: VALID_PRODUCT_ID,
      body: "  Could you share more photos?  ",
      attachmentUrl: " /uploads/messaging/thread-1.png ",
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    expect(parsed.data).toEqual({
      sellerId: VALID_SELLER_ID,
      productId: VALID_PRODUCT_ID,
      body: "Could you share more photos?",
      attachmentUrl: "/uploads/messaging/thread-1.png",
    });
  });

  it("accepts body boundary lengths after trimming", () => {
    expect(
      sendMessageSchema.safeParse({ ...validMessage, body: "a" }).success
    ).toBe(true);
    expect(
      sendMessageSchema.safeParse({ ...validMessage, body: "a".repeat(2000) })
        .success
    ).toBe(true);
    expect(
      sendMessageSchema.safeParse({
        ...validMessage,
        body: `  ${"a".repeat(2000)}  `,
      }).success
    ).toBe(true);
  });

  it("rejects empty, whitespace-only, and oversized bodies", () => {
    for (const body of ["", "   ", "\n\t", "a".repeat(2001), ` ${"a".repeat(2001)} `]) {
      expect(
        sendMessageSchema.safeParse({ ...validMessage, body }).success,
        `body length=${body.length}`
      ).toBe(false);
    }
    expect(
      sendMessageSchema.safeParse({ ...validMessage, body: undefined }).success
    ).toBe(false);
    expect(
      sendMessageSchema.safeParse({ ...validMessage, body: 123 }).success
    ).toBe(false);
  });

  it("rejects invalid UUIDs for conversationId, sellerId, and productId", () => {
    for (const field of ["conversationId", "sellerId", "productId"] as const) {
      for (const value of [
        "not-a-uuid",
        "123",
        "",
        "51111111-1111-4111-8111-11111111111",
        42,
        null,
      ]) {
        expect(
          sendMessageSchema.safeParse({ ...validMessage, [field]: value }).success,
          `${field}=${String(value)}`
        ).toBe(false);
      }
    }
  });

  it("accepts safe relative and https attachment URLs", () => {
    for (const attachmentUrl of [
      "/uploads/message.png",
      "/assets/editorial/thread.webp?size=large",
      "https://cdn.haat.example/uploads/photo.jpg",
      "https://cdn.haat.example/a/b?x=1#frag",
    ]) {
      expect(
        sendMessageSchema.safeParse({ ...validMessage, attachmentUrl }).success,
        attachmentUrl
      ).toBe(true);
    }
  });

  it("rejects unsafe or malformed attachment URLs", () => {
    for (const attachmentUrl of [
      "",
      "   ",
      "//evil.example/file.png",
      "http://cdn.haat.example/file.png",
      "javascript:alert(1)",
      "data:image/png;base64,AAAA",
      "ftp://example.com/file.png",
      "file:///etc/passwd",
      "https://",
      "https://user:pass@example.com/file.png",
      "/uploads\\evil.png",
      "/uploads/my file.png",
      "/uploads/\nfile.png",
      "uploads/relative.png",
      `/${"a".repeat(2048)}`,
    ]) {
      expect(
        sendMessageSchema.safeParse({ ...validMessage, attachmentUrl }).success,
        attachmentUrl
      ).toBe(false);
    }
  });

  it("is strict and rejects extra fields, non-objects, and wrong shapes", () => {
    for (const payload of [
      { ...validMessage, senderId: VALID_SELLER_ID },
      { ...validMessage, extra: "nope" },
      { ...validMessage, attachments: [] },
      { conversationId: VALID_CONVERSATION_ID },
      null,
      [],
      "hello",
    ]) {
      expect(sendMessageSchema.safeParse(payload).success).toBe(false);
    }
  });
});

describe("attachmentUrlSchema and isSafeAttachmentUrl", () => {
  it("validates the same URL safety rules in isolation", () => {
    expect(attachmentUrlSchema.safeParse("/uploads/a.png").success).toBe(true);
    expect(
      attachmentUrlSchema.safeParse("https://cdn.haat.example/a.png").success
    ).toBe(true);
    expect(attachmentUrlSchema.safeParse("//cdn.haat.example/a.png").success).toBe(
      false
    );
    expect(attachmentUrlSchema.safeParse("http://cdn.haat.example/a.png").success).toBe(
      false
    );

    expect(isSafeAttachmentUrl("/uploads/a.png")).toBe(true);
    expect(isSafeAttachmentUrl("https://cdn.haat.example/a.png")).toBe(true);
    expect(isSafeAttachmentUrl("//cdn.haat.example/a.png")).toBe(false);
    expect(isSafeAttachmentUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeAttachmentUrl("")).toBe(false);
  });
});

describe("listMessagesQuerySchema", () => {
  it("defaults limit to 50 and leaves conversationId optional", () => {
    const parsed = listMessagesQuerySchema.safeParse({});
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data).toEqual({ limit: 50 });
  });

  it("accepts a valid conversationId and coerces string limits", () => {
    const parsed = listMessagesQuerySchema.safeParse({
      conversationId: VALID_CONVERSATION_ID,
      limit: "25",
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data).toEqual({
      conversationId: VALID_CONVERSATION_ID,
      limit: 25,
    });
  });

  it("accepts limit boundaries 1 and 100", () => {
    for (const limit of [1, 100, "1", "100"]) {
      expect(
        listMessagesQuerySchema.safeParse({ limit }).success,
        `limit=${String(limit)}`
      ).toBe(true);
    }
  });

  it("rejects out-of-range, non-integer, negative, and non-numeric limits", () => {
    for (const limit of [
      0,
      101,
      -1,
      "0",
      "101",
      "-5",
      "1.5",
      "abc",
      "",
      "   ",
      Number.NaN,
      Number.POSITIVE_INFINITY,
      true,
      null,
    ]) {
      expect(
        listMessagesQuerySchema.safeParse({ limit }).success,
        `limit=${String(limit)}`
      ).toBe(false);
    }
  });

  it("rejects invalid conversationId UUIDs", () => {
    for (const conversationId of [
      "not-a-uuid",
      "123",
      "",
      "51111111-1111-4111-8111-11111111111",
      42,
      null,
    ]) {
      expect(
        listMessagesQuerySchema.safeParse({ conversationId }).success,
        `conversationId=${String(conversationId)}`
      ).toBe(false);
    }
  });

  it("is strict and rejects extra fields and non-objects", () => {
    for (const payload of [
      { conversationId: VALID_CONVERSATION_ID, extra: "nope" },
      { limit: 20, cursor: "abc" },
      null,
      [],
      "query",
      20,
    ]) {
      expect(listMessagesQuerySchema.safeParse(payload).success).toBe(false);
    }
  });
});
