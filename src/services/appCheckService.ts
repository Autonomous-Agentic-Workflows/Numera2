import { getToken } from 'firebase/app-check';
import { getAppCheckInstance } from '@/config/firebase';

export async function getAppCheckToken(): Promise<string | null> {
  const appCheck = getAppCheckInstance();
  if (!appCheck) {
    return null;
  }
  try {
    const result = await getToken(appCheck, false);
    return result.token;
  } catch {
    return null;
  }
}