import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID?.trim() || 'vastra-64329';

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      // verifyIdToken() validates signatures against Google's public certs over HTTPS (needs zero IAM)
      projectId: FIREBASE_PROJECT_ID,
    });

export const firebaseAdminAuth = getAuth(adminApp);
