// Firebase setup for GlowBridge AI.
// Reads the web-app config from Vite environment variables (see .env.example).
// If the config is missing, the app still runs: data is kept in the browser instead.
import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'firebase/auth';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyCRlmJKmNbvfTXpSE5ktzAI-rcosR3U94I',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'glowbrige-ai.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'glowbrige-ai',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'glowbrige-ai.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '394088580568',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:394088580568:web:6422ff4ac9838f72d75ead',
};

export const firebaseEnabled = Boolean(config.apiKey && config.projectId);

let app = null;
export let db = null;
export let auth = null;

if (firebaseEnabled) {
  app = initializeApp(config);
  db = getFirestore(app);
  auth = getAuth(app);
}

export function signIn() {
  if (!auth) return Promise.reject(new Error('Firebase is not configured.'));
  return signInWithPopup(auth, new GoogleAuthProvider());
}

export function signOutUser() {
  return auth ? signOut(auth) : Promise.resolve();
}

/** Calls cb(user | null) now and whenever the signed-in user changes. */
export function onUser(cb) {
  if (!auth) { cb(null); return () => {}; }
  return onAuthStateChanged(auth, cb);
}
