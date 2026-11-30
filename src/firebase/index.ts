'use client';

import { getFirestore } from 'firebase/firestore';

const LOCAL_FIREBASE_APP: any = { name: '[DEFAULT]', options: {} };
const LOCAL_AUTH: any = { _localAuth: true };

export function initializeFirebase() {
  return {
    firebaseApp: LOCAL_FIREBASE_APP,
    auth: LOCAL_AUTH,
    firestore: getFirestore(LOCAL_FIREBASE_APP),
    messaging: null,
  };
}

export function getSdks(firebaseApp: any) {
  return {
    firebaseApp,
    auth: LOCAL_AUTH,
    firestore: getFirestore(firebaseApp),
    messaging: null,
  };
}

export * from './provider';
export * from './client-provider';
export * from './firestore/use-collection';
export * from './firestore/use-doc';
export * from './non-blocking-updates';
export * from './errors';
export * from './error-emitter';
export * from './auth/use-user';
export * from './auth/auth-provider';
