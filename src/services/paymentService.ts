import { APP_CONFIG } from '@/config/constants';

const STRIPE_PAYMENT_LINK = 'https://buy.stripe.com/3cI28saXW5BS6SoaOT1RC02';

export interface PaymentResult {
  success: boolean;
  transactionId?: string;
  error?: string;
}

/**
 * Opens the Stripe payment link in a new tab so the current app state is preserved.
 */
export const initiateCheckout = async (
  amount: number,
  currency: string = 'USD',
): Promise<PaymentResult> => {
  void amount;
  void currency;
  console.log('[PaymentService] Opening Stripe payment link in new tab');

  try {
    window.open(STRIPE_PAYMENT_LINK, '_blank');
    return { success: true };
  } catch (error) {
    console.error('Payment Error:', error);
    return { success: false, error: 'Failed to open payment window.' };
  }
};

export const getFormattedPrice = () => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: APP_CONFIG.pricing.currency,
  }).format(APP_CONFIG.pricing.annualPrice);
};