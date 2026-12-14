import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env?.VITE_FIREBASE_API_KEY || 'AIzaSyPlaceholderKeyForBuild',
  authDomain: import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN || 'sec-idealab.firebaseapp.com',
  projectId: import.meta.env?.VITE_FIREBASE_PROJECT_ID || 'sec-idealab',
  storageBucket: import.meta.env?.VITE_FIREBASE_STORAGE_BUCKET || 'sec-idealab.firebasestorage.app',
  messagingSenderId: import.meta.env?.VITE_FIREBASE_MESSAGING_SENDER_ID || '909326787280',
  appId: import.meta.env?.VITE_FIREBASE_APP_ID || '1:909326787280:web:335580df807a70474d34d5'
};

const apps = getApps();
export const app = !apps.length ? initializeApp(firebaseConfig) : getApp();
const authInstance = getAuth(app);

console.log('[Firebase Runtime Diagnostic]', {
  'getApp().options.projectId': app.options.projectId,
  'getApp().options.authDomain': app.options.authDomain,
  'getAuth().app.options.projectId': authInstance.app.options.projectId,
  'Firebase App Name': app.name,
  'Total Active Apps': apps.length,
  'VITE_FIREBASE_PROJECT_ID env': import.meta.env?.VITE_FIREBASE_PROJECT_ID || '(using default)'
});
