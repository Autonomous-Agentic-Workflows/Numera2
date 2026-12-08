import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Request } from "express";
import { requireAuthAndAppCheck } from "./authGuard";

function mockRequest(
  headers: Record<string, string | undefined>,
): Request {
  return { headers } as Request;
}

describe("requireAuthAndAppCheck", () => {
  it("rejects missing Authorization with 401", async () => {
    const result = await requireAuthAndAppCheck(
      mockRequest({ "x-firebase-appcheck": "app-check-token" }),
      {
        verifyIdToken: async () => ({ uid: "u1" }),
        verifyAppCheckToken: async () => {},
      },
    );
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.status, 401);
    }
  });

  it("rejects missing App Check with 403", async () => {
    const result = await requireAuthAndAppCheck(
      mockRequest({ authorization: "Bearer id-token" }),
      {
        verifyIdToken: async () => ({ uid: "u1" }),
        verifyAppCheckToken: async () => {},
      },
    );
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.status, 403);
    }
  });

  it("rejects invalid App Check with 403", async () => {
    const result = await requireAuthAndAppCheck(
      mockRequest({
        authorization: "Bearer id-token",
        "x-firebase-appcheck": "bad",
      }),
      {
        verifyIdToken: async () => ({ uid: "u1" }),
        verifyAppCheckToken: async () => {
          throw new Error("invalid");
        },
      },
    );
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.status, 403);
    }
  });

  it("returns uid when auth and App Check verify", async () => {
    const result = await requireAuthAndAppCheck(
      mockRequest({
        authorization: "Bearer valid-token",
        "x-firebase-appcheck": "valid-app-check",
      }),
      {
        verifyIdToken: async () => ({ uid: "user-abc" }),
        verifyAppCheckToken: async () => {},
      },
    );
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.uid, "user-abc");
    }
  });
});