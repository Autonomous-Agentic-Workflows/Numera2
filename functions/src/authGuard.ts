import type { Request } from "express";
import * as admin from "firebase-admin";

export type AuthGuardResult =
  | { ok: true; uid: string }
  | { ok: false; status: 401 | 403; error: string };

function getBearerToken(
  authHeader: string | string[] | undefined,
): string | null {
  if (!authHeader || Array.isArray(authHeader)) {
    return null;
  }
  const match = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
  return match?.[1] ?? null;
}

function getAppCheckToken(
  header: string | string[] | undefined,
): string | null {
  if (!header || Array.isArray(header)) {
    return null;
  }
  const trimmed = header.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export interface AuthGuardDeps {
  verifyIdToken: (idToken: string) => Promise<{ uid: string }>;
  verifyAppCheckToken: (token: string) => Promise<void>;
}

export async function requireAuthAndAppCheck(
  request: Request,
  deps: AuthGuardDeps,
): Promise<AuthGuardResult> {
  const idToken = getBearerToken(request.headers.authorization);
  if (!idToken) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const appCheckToken = getAppCheckToken(
    request.headers["x-firebase-appcheck"],
  );
  if (!appCheckToken) {
    return { ok: false, status: 403, error: "Forbidden" };
  }

  try {
    await deps.verifyAppCheckToken(appCheckToken);
  } catch {
    return { ok: false, status: 403, error: "Forbidden" };
  }

  try {
    const decoded = await deps.verifyIdToken(idToken);
    return { ok: true, uid: decoded.uid };
  } catch {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
}

export function defaultAuthGuardDeps(): AuthGuardDeps {
  if (admin.apps.length === 0) {
    admin.initializeApp();
  }
  return {
    verifyIdToken: async (idToken: string) => {
      const decoded = await admin.auth().verifyIdToken(idToken);
      return { uid: decoded.uid };
    },
    verifyAppCheckToken: async (token: string) => {
      await admin.appCheck().verifyToken(token);
    },
  };
}