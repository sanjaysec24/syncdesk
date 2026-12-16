import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore
} from 'firebase/firestore';
import { app } from './config';

export const db = (() => {
  try {
    return initializeFirestore(app, {
      experimentalForceLongPolling: true
    });
  } catch {
    return getFirestore(app);
  }
})();

let connectionChecked = false;

export async function testConnection(): Promise<void> {
  if (connectionChecked) return;
  connectionChecked = true;
  try {
    const connectionCheckPromise = getDocFromServer(doc(db, 'test', 'connection'));
    const timeoutPromise = new Promise<never>((_, reject) => {
      const timer = setTimeout(() => reject(new Error('the client is offline: connection check timed out')), 5000);
      if (typeof timer.unref === 'function') timer.unref();
    });
    await Promise.race([connectionCheckPromise, timeoutPromise]);
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('[Firebase] Firestore is operating in offline mode. Local persistence/cache is active.');
    }
  }
}

void testConnection();


