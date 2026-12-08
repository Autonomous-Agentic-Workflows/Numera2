export type CheckoutPriceConfigResult =
  | { ok: true; priceId: string }
  | { ok: false; status: 503; error: string };

export function requireConfiguredStripePriceId(
  configuredPriceId: string,
): CheckoutPriceConfigResult {
  const priceId = configuredPriceId.trim();
  if (!priceId) {
    return {
      ok: false,
      status: 503,
      error: "Checkout unavailable: STRIPE_PRICE_ID is not configured",
    };
  }
  return { ok: true, priceId };
}