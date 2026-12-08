import cors from "cors";
import type { Request, Response } from "express";

export function createOriginCors(allowedOrigins: readonly string[]) {
  const allowedOriginsSet = new Set(allowedOrigins);
  return cors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin || allowedOriginsSet.has(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
  });
}

export function withCors(
  corsMiddleware: ReturnType<typeof createOriginCors>,
  request: Request,
  response: Response,
  handler: () => void | Promise<void>,
): void {
  corsMiddleware(request, response, (err?: Error) => {
    if (err) {
      if (!response.headersSent) {
        response.status(403).json({ error: "Forbidden" });
      }
      return;
    }
    void Promise.resolve(handler()).catch((error: unknown) => {
      if (!response.headersSent) {
        const message =
          error instanceof Error ? error.message : "Internal Server Error";
        response.status(500).json({ error: message });
      }
    });
  });
}