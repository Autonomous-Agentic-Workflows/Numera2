import { APP_CONFIG } from '@/config/constants';
import { getAppCheckToken } from '@/services/appCheckService';
import { getIdToken } from '@/services/authService';

const DEFAULT_CHECKOUT_PATH = '/api/createStripeCheckoutSession';

function checkoutEndpoint(): string {
  const configured = import.meta.env.VITE_CHECKOUT_FUNCTION_URL;
  if (typeof configured === 'string' && configured.length > 0) {
    return configured;
  }
  return DEFAULT_CHECKOUT_PATH;
}

export interface CheckoutSessionResult {
  /** Checkout redirect URL when the server created a session. */
  url?: string;
  success: boolean;
  error?: string;
}

/**
 * Creates a server-side Stripe Checkout Session (auth + App Check required).
 */
export const createServerCheckoutSession = async (): Promise<CheckoutSessionResult> => {
  try {
    const idToken = await getIdToken();
    const appCheckToken = await getAppCheckToken();

    if (!idToken || !appCheckToken) {
      return { success: false, error: 'Sign-in and App Check are required.' };
    }

    const returnUrl = window.location.origin + window.location.pathname;

    const response = await fetch(checkoutEndpoint(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
        'X-Firebase-AppCheck': appCheckToken,
      },
      body: JSON.stringify({ returnUrl }),
    });

    if (response.status === 401 || response.status === 403) {
      return { success: false, error: 'Checkout is not authorized.' };
    }

    if (!response.ok) {
      return { success: false, error: 'Could not start checkout.' };
    }

    const payload = (await response.json()) as { url?: string };
    if (!payload.url) {
      return { success: false, error: 'Checkout URL missing from server.' };
    }

    window.location.assign(payload.url);
    return { success: true, url: payload.url };
  } catch (error) {
    console.error('Payment Error:', error);
    return { success: false, error: 'Failed to start checkout.' };
  }
};

/** @deprecated Use createServerCheckoutSession. */
export const initiateCheckout = async (): Promise<CheckoutSessionResult> => {
  return createServerCheckoutSession();
};

export const getFormattedPrice = () => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: APP_CONFIG.pricing.currency,
  }).format(APP_CONFIG.pricing.annualPrice);
};