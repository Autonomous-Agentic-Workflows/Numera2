import { getFirestore, type Firestore } from 'firebase/firestore';
import { firebaseApp } from '@/config/firebase';

let db: Firestore | null = null;

export function getFirestoreDb(): Firestore {
  if (!db) {
    db = getFirestore(firebaseApp);
  }
  return db;
}