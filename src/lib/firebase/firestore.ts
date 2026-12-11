import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { app } from './config';

export const db = getFirestore(app);

let connectionChecked = false;

export async function testConnection(): Promise<void> {
  if (connectionChecked) return;
  connectionChecked = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration or network connectivity.');
    }
  }
}

void testConnection();

