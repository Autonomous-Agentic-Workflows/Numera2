import { APP_CONFIG } from '@/config/constants';

const STRIPE_PAYMENT_LINK = 'https://buy.stripe.com/3cI28saXW5BS6SoaOT1RC02';

export interface PaymentLinkOpenResult {
  /** Payment tab/window was opened; does not mean payment completed or Pro is granted. */
  opened: boolean;
  error?: string;
}

/**
 * Opens the Stripe payment link in a new tab with opener isolation.
 * Uses a same-origin blank window first so success is detectable without noopener.
 */
export const openStripePaymentLink = (): PaymentLinkOpenResult => {
  try {
    const popup = globalThis.open('about:blank', '_blank');
    if (popup === null || typeof popup.closed === 'undefined') {
      return { opened: false, error: 'Popup blocked. Allow popups and try again.' };
    }
    try {
      popup.opener = null;
    } catch {
      // Still navigate; isolation is best-effort before cross-origin navigation.
    }
    popup.location.href = STRIPE_PAYMENT_LINK;
    return { opened: true };
  } catch (error) {
    console.error('Payment Error:', error);
    return { opened: false, error: 'Failed to open payment window.' };
  }
};

/** @deprecated Use openStripePaymentLink; kept for call sites migrating off mock checkout. */
export const initiateCheckout = async (
  _amount: number,
  _currency: string = 'USD',
): Promise<PaymentLinkOpenResult> => {
  void _amount;
  void _currency;
  return openStripePaymentLink();
};

export const getFormattedPrice = () => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: APP_CONFIG.pricing.currency,
  }).format(APP_CONFIG.pricing.annualPrice);
};