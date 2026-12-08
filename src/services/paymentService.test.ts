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
    assert.ok(fakePopup.location.href.includes('stripe.com'));
  });

  it('reports blocked when popup is null', () => {
    globalThis.open = (() => null) as typeof window.open;
    const result = openStripePaymentLink();
    assert.equal(result.opened, false);
    assert.ok(result.error);
  });
});