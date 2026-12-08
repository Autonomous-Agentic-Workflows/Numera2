import cors from "cors";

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

type CorsMiddleware = ReturnType<typeof createOriginCors>;
type CorsRequest = Parameters<CorsMiddleware>[0];
type CorsResponse = Parameters<CorsMiddleware>[1];

/** Subset used by `withCors`; compatible with Express and Firebase HTTPS responses. */
export type HttpResponse = CorsResponse & {
  headersSent: boolean;
  status(code: number): HttpResponse;
  json(body: unknown): unknown;
};

export function withCors(
  corsMiddleware: CorsMiddleware,
  request: CorsRequest,
  response: HttpResponse,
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