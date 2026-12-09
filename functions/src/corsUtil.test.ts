import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createOriginCors, withCors } from "./corsUtil";

function mockResponse(): ServerResponse & {
  statusCode: number;
  body: unknown;
  ended: boolean;
} {
  return {
    headersSent: false,
    statusCode: 200,
    body: undefined,
    ended: false,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      this.ended = true;
      return this;
    },
  } as ServerResponse & { statusCode: number; body: unknown; ended: boolean };
}

describe("withCors", () => {
  it("returns 403 and does not run handler when origin is rejected", () => {
    const corsMiddleware = createOriginCors(
      (origin) => !origin || origin === "http://localhost:3000",
    );
    const req = {
      method: "POST",
      headers: { origin: "https://evil.com" },
    } as IncomingMessage;
    const res = mockResponse();
    let handlerRan = false;

    withCors(corsMiddleware, req, res, () => {
      handlerRan = true;
    });

    assert.equal(handlerRan, false);
    assert.equal(res.statusCode, 403);
    assert.deepEqual(res.body, { error: "Forbidden" });
  });
});