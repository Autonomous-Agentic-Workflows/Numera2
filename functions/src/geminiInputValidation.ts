const CALCULATION_FIELDS = [
  "totalBank",
  "totalCredit",
  "netBank",
  "totalAR",
  "totalAP",
  "netReceivables",
  "bne",
] as const;

export const MAX_BANK_BREAKDOWN_JSON_BYTES = 2048;

export type CalculationSnapshot = Record<(typeof CALCULATION_FIELDS)[number], number>;

export type GeminiInputValidationResult =
  | { ok: true; calculations: CalculationSnapshot; bankBreakdown: string }
  | { ok: false; status: 400; error: string };

function finiteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

export function validateGeminiInsightRequest(
  body: unknown,
): GeminiInputValidationResult {
  if (body === null || typeof body !== "object") {
    return { ok: false, status: 400, error: "Invalid request body" };
  }

  const record = body as Record<string, unknown>;
  const calculationsRaw = record.calculations;

  if (calculationsRaw === null || typeof calculationsRaw !== "object") {
    return { ok: false, status: 400, error: "Missing calculation data" };
  }

  const calculationsInput = calculationsRaw as Record<string, unknown>;
  const calculations = {} as CalculationSnapshot;

  for (const key of CALCULATION_FIELDS) {
    const coerced = finiteNumber(calculationsInput[key]);
    if (coerced === null) {
      return { ok: false, status: 400, error: "Invalid calculation data" };
    }
    calculations[key] = coerced;
  }

  if (record.bankBreakdown === undefined || record.bankBreakdown === null) {
    return { ok: false, status: 400, error: "Missing bank breakdown" };
  }

  if (typeof record.bankBreakdown !== "string") {
    return { ok: false, status: 400, error: "Invalid bank breakdown" };
  }

  const bankBreakdown = record.bankBreakdown;
  if (Buffer.byteLength(bankBreakdown, "utf8") > MAX_BANK_BREAKDOWN_JSON_BYTES) {
    return { ok: false, status: 400, error: "Bank breakdown too large" };
  }

  return { ok: true, calculations, bankBreakdown };
}