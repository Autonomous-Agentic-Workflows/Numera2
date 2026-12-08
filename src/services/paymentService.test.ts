import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { openStripePaymentLink } from './paymentService';

describe('openStripePaymentLink', () => {
  const originalOpen = globalThis.open;

  afterEach(() => {
    globalThis.open = originalOpen;
  });

  it('reports opened when popup window is created', () => {
    const fakePopup = {
      closed: false,
      opener: globalThis as unknown as Window | null,
      location: { href: '' },
    };
    globalThis.open = (() => fakePopup) as typeof window.open;

    const result = openStripePaymentLink();
    assert.equal(result.opened, true);
    assert.equal(fakePopup.opener, null);
    assert.equal(
      fakePopup.location.href,
      'https://buy.stripe.com/3cI28saXW5BS6SoaOT1RC02',
    );
  });

  it('reports blocked when popup is null', () => {
    globalThis.open = (() => null) as typeof window.open;
    const result = openStripePaymentLink();
    assert.equal(result.opened, false);
    assert.ok(result.error);
  });
});