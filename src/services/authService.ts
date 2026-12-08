import {
  getAuth,
  onAuthStateChanged,
  signInAnonymously,
  type User,
} from 'firebase/auth';
import { firebaseApp } from '@/config/firebase';

const auth = getAuth(firebaseApp);

export function subscribeToAuthState(
  listener: (user: User | null) => void,
): () => void {
  return onAuthStateChanged(auth, listener);
}

export async function ensureFirebaseUser(): Promise<User> {
  if (auth.currentUser) {
    return auth.currentUser;
  }
  const credential = await signInAnonymously(auth);
  return credential.user;
}

export async function getIdToken(forceRefresh = false): Promise<string | null> {
  const user = await ensureFirebaseUser();
  return user.getIdToken(forceRefresh);
}

export { auth };