import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import firebaseAppletConfig from '../../firebase-applet-config.json';
import { normalizeColorHex, type WardrobeEntry, type WardrobeTagData } from './aiGrounding';

const AI_APP_NAME = 'vastra-ai';
const CONSENT_POLICY_VERSION = '2026-12-v1';
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

let aiAppInstance: FirebaseApp | null = null;
let aiAuthInstance: Auth | null = null;
let aiDbInstance: Firestore | null = null;
let connectionTested = false;

function getAiFirebaseServices(): { app: FirebaseApp; auth: Auth; db: Firestore } {
  if (!aiAppInstance) {
    const existing = getApps().find((a) => a.name === AI_APP_NAME);
    aiAppInstance = existing ?? initializeApp(firebaseAppletConfig, AI_APP_NAME);
  }
  if (!aiAuthInstance) {
    aiAuthInstance = getAuth(aiAppInstance);
  }
  if (!aiDbInstance) {
    aiDbInstance = getFirestore(aiAppInstance, firebaseAppletConfig.firestoreDatabaseId);
  }
  return { app: aiAppInstance, auth: aiAuthInstance, db: aiDbInstance };
}

export function getAiFirestoreAppInfo(): { projectId: string; databaseId: string } {
  return {
    projectId: firebaseAppletConfig.projectId,
    databaseId: firebaseAppletConfig.firestoreDatabaseId,
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const { auth } = getAiFirebaseServices();
  const currentUser = auth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  if (typeof window === 'undefined' || connectionTested) return;
  connectionTested = true;
  try {
    const { db } = getAiFirebaseServices();
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function subscribeAiFirestoreAuth(
  callback: (state: { ready: boolean; user: User | null }) => void,
): () => void {
  const { auth } = getAiFirebaseServices();
  return onAuthStateChanged(auth, (user) => {
    callback({ ready: true, user });
  });
}

export function getCurrentAiFirestoreUser(): User | null {
  if (typeof window === 'undefined') return null;
  return getAiFirebaseServices().auth.currentUser;
}

export async function signInWithGoogleForFirestoreSync(): Promise<User> {
  const { auth } = getAiFirebaseServices();
  const provider = new GoogleAuthProvider();
  const credential = await signInWithPopup(auth, provider);
  return credential.user;
}

export async function signOutFirestoreSync(): Promise<void> {
  const { auth } = getAiFirebaseServices();
  await signOut(auth);
}

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  if (SAFE_ID_PATTERN.test(cleaned)) return cleaned;
  return `doc_${Date.now().toString(36)}`;
}

function clampStr(val: string | undefined | null, fallback: string, max: number): string {
  const trimmed = (val ?? '').trim();
  const chosen = trimmed.length > 0 ? trimmed : fallback;
  return chosen.slice(0, max);
}

export async function recordAiConsentInFirestore(
  purpose: 'visual_search' | 'wardrobe_tag',
): Promise<boolean> {
  const { auth, db } = getAiFirebaseServices();
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  const uid = sanitizeDocId(user.uid);
  const consentId = sanitizeDocId(`c_${purpose}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`);
  const path = `users/${uid}/aiConsents/${consentId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'aiConsents', consentId), {
      ownerId: uid,
      purpose,
      granted: true,
      policyVersion: CONSENT_POLICY_VERSION,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listWardrobeItemsFromFirestore(userId: string): Promise<WardrobeEntry[]> {
  const { auth, db } = getAiFirebaseServices();
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.uid !== userId) return [];
  const uid = sanitizeDocId(userId);
  const colPath = `users/${uid}/wardrobeItems`;
  try {
    const q = query(
      collection(db, 'users', uid, 'wardrobeItems'),
      where('ownerId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const createdRaw = data.createdAt as { toDate?: () => Date } | undefined;
      return {
        id: d.id,
        previewUrl: '',
        fileName: typeof data.fileName === 'string' ? data.fileName : 'Wardrobe item',
        detectedType: typeof data.detectedType === 'string' ? data.detectedType : 'Garment',
        detectedColorName: typeof data.detectedColorName === 'string' ? data.detectedColorName : 'Neutral',
        clothingType: typeof data.clothingType === 'string' ? data.clothingType : 'Garment',
        colorName: typeof data.colorName === 'string' ? data.colorName : 'Neutral',
        colorHex: normalizeColorHex(typeof data.colorHex === 'string' ? data.colorHex : '#2C2B29'),
        pattern: typeof data.pattern === 'string' ? data.pattern : 'Solid',
        season: typeof data.season === 'string' ? data.season : 'All-season',
        materialHint: typeof data.materialHint === 'string' ? data.materialHint : '',
        styleNotes: typeof data.styleNotes === 'string' ? data.styleNotes : '',
        userCorrected: Boolean(data.userCorrected),
        cached: false,
        createdAt: createdRaw?.toDate ? createdRaw.toDate().toISOString() : new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveWardrobeItemInFirestore(entry: WardrobeEntry): Promise<string | null> {
  const { auth, db } = getAiFirebaseServices();
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  const uid = sanitizeDocId(user.uid);
  const itemId = sanitizeDocId(entry.id);
  const path = `users/${uid}/wardrobeItems/${itemId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'wardrobeItems', itemId), {
      ownerId: uid,
      fileName: clampStr(entry.fileName, 'garment.jpg', 120),
      detectedType: clampStr(entry.detectedType, 'Garment', 60),
      detectedColorName: clampStr(entry.detectedColorName, 'Neutral', 40),
      clothingType: clampStr(entry.clothingType, 'Garment', 60),
      colorName: clampStr(entry.colorName, 'Neutral', 40),
      colorHex: normalizeColorHex(entry.colorHex),
      pattern: clampStr(entry.pattern, 'Solid', 40),
      season: clampStr(entry.season, 'All-season', 32),
      materialHint: (entry.materialHint ?? '').trim().slice(0, 80),
      styleNotes: (entry.styleNotes ?? '').trim().slice(0, 240),
      userCorrected: Boolean(entry.userCorrected),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return itemId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWardrobeItemInFirestore(
  itemId: string,
  tags: Omit<WardrobeTagData, 'materialHint'>,
): Promise<boolean> {
  const { auth, db } = getAiFirebaseServices();
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  const uid = sanitizeDocId(user.uid);
  const safeItemId = sanitizeDocId(itemId);
  const path = `users/${uid}/wardrobeItems/${safeItemId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'wardrobeItems', safeItemId), {
      clothingType: clampStr(tags.clothingType, 'Garment', 60),
      colorName: clampStr(tags.colorName, 'Neutral', 40),
      colorHex: normalizeColorHex(tags.colorHex),
      pattern: clampStr(tags.pattern, 'Solid', 40),
      season: clampStr(tags.season, 'All-season', 32),
      styleNotes: (tags.styleNotes ?? '').trim().slice(0, 240),
      userCorrected: true,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWardrobeItemFromFirestore(itemId: string): Promise<boolean> {
  const { auth, db } = getAiFirebaseServices();
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  const uid = sanitizeDocId(user.uid);
  const safeItemId = sanitizeDocId(itemId);
  const path = `users/${uid}/wardrobeItems/${safeItemId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'wardrobeItems', safeItemId));
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
