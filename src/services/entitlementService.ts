import { doc, getDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { firebaseApp } from '@/config/firebase';
import { ensureFirebaseUser } from '@/services/authService';
import { getFirestoreDb } from '@/services/firestoreService';

export interface ServerEntitlement {
  isPro: boolean;
  status: string;
}

let firestoreEntitlement: ServerEntitlement = { isPro: false, status: 'inactive' };

export function getCachedServerEntitlement(): ServerEntitlement {
  return firestoreEntitlement;
}

async function readEntitlementFromFirestore(uid: string): Promise<ServerEntitlement> {
  const db = getFirestoreDb();
  const snap = await getDoc(doc(db, 'entitlements', uid));
  if (!snap.exists()) {
    return { isPro: false, status: 'inactive' };
  }
  const data = snap.data();
  return {
    isPro: Boolean(data.isPro),
    status: typeof data.status === 'string' ? data.status : 'inactive',
  };
}

async function readEntitlementCallable(): Promise<ServerEntitlement> {
  const functions = getFunctions(firebaseApp);
  const getEntitlement = httpsCallable(functions, 'getEntitlement');
  const result = await getEntitlement();
  const data = result.data as { isPro?: boolean; status?: string };
  return {
    isPro: Boolean(data.isPro),
    status: typeof data.status === 'string' ? data.status : 'inactive',
  };
}

/**
 * Server-verified Pro entitlement (Firestore or callable). Never uses URL params for grants.
 */
export async function fetchServerProEntitlement(): Promise<boolean> {
  const user = await ensureFirebaseUser();

  let entitlement: ServerEntitlement;
  try {
    entitlement = await readEntitlementFromFirestore(user.uid);
  } catch {
    entitlement = await readEntitlementCallable();
  }

  firestoreEntitlement = entitlement;
  return entitlement.isPro;
}