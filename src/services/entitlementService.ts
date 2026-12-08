/**
 * Server-verified Pro entitlement.
 *
 * TODO(security): Wire this to a backend entitlement document (e.g. Firestore)
 * written only by a verified Stripe webhook before any production deploy.
 * Until then, the client must not unlock Pro from localStorage, URL params, or window.open.
 */
export async function fetchServerProEntitlement(): Promise<boolean> {
  return false;
}