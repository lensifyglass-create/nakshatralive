import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  type Auth,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { LanguageMode, UserEntitlement, UserSubscription } from './nakshatraData';
import type { IdeologyArticle } from './ideologyEngine';

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

try {
  if (firebaseConfig?.apiKey && firebaseConfig?.projectId) {
    app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    authInstance = getAuth(app);
    dbInstance = FIRESTORE_DATABASE_ID
      ? getFirestore(app, FIRESTORE_DATABASE_ID)
      : getFirestore(app);
  }
} catch (err) {
  console.warn('Firebase initialization skipped (fallback to local mode):', err);
}

export const auth = authInstance;
export const db = dbInstance;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = auth?.currentUser;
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

async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export interface FirestoreUserRecord {
  userId: string;
  name: string;
  email?: string;
  photoUrl?: string;
  dob: string;
  birthTime: string;
  birthPlace: string;
  birthCityLat: number;
  birthCityLon: number;
  birthTzOffset: number;
  language: 'Hindi' | 'English' | 'Hinglish';
  goal: 'Paisa' | 'Career' | 'Love' | 'Health' | 'Study';
  janmaNakshatra: string;
  pada: number;
  rashi: string;
  naamAkshar: string;
  reminderEnabled?: boolean;
  reminderTime?: '07:00' | '08:00' | '09:00';
  voiceGender?: 'female' | 'male';
  audioEngine?: 'webspeech' | 'gemini';
  beadsCompleted?: number;
  streak?: number;
  subscription?: UserSubscription;
}

export interface FirestoreProgressRecord {
  userId: string;
  date: string;
  beadNumber: number;
  beadCompleted: boolean;
  completedBeads: number[];
  streak: number;
  tara: string;
}

export async function loadUserFromFirestore(uid: string): Promise<{
  userDoc: FirestoreUserRecord | null;
  progressDocs: FirestoreProgressRecord[];
  entitlementDoc: UserEntitlement | null;
}> {
  if (!db) return { userDoc: null, progressDocs: [], entitlementDoc: null };

  const userPath = `users/${uid}`;
  let userDoc: FirestoreUserRecord | null = null;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      userDoc = snap.data() as FirestoreUserRecord;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  let entitlementDoc: UserEntitlement | null = null;
  if (userDoc) {
    const entPath = `users/${uid}/entitlements/pdf`;
    try {
      const entSnap = await getDoc(doc(db, 'users', uid, 'entitlements', 'pdf'));
      if (entSnap.exists()) {
        entitlementDoc = entSnap.data() as UserEntitlement;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, entPath);
    }
  }

  const progressPath = 'progress';
  const progressDocs: FirestoreProgressRecord[] = [];
  try {
    const q = query(collection(db, progressPath), where('userId', '==', uid), limit(120));
    const snaps = await getDocs(q);
    snaps.forEach((d) => {
      progressDocs.push(d.data() as FirestoreProgressRecord);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, progressPath);
  }

  return { userDoc, progressDocs, entitlementDoc };
}

export async function saveUserProfileToFirestore(
  uid: string,
  payload: Omit<FirestoreUserRecord, 'userId'>
): Promise<void> {
  if (!db) return;
  const userPath = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  const cleanName = payload.name.trim().slice(0, 80);
  if (!cleanName) return;

  const sanitized: Record<string, unknown> = {
    userId: uid,
    name: cleanName,
    dob: payload.dob,
    birthTime: payload.birthTime,
    birthPlace: payload.birthPlace.slice(0, 120),
    birthCityLat: Number(payload.birthCityLat),
    birthCityLon: Number(payload.birthCityLon),
    birthTzOffset: Number(payload.birthTzOffset),
    language: payload.language,
    goal: payload.goal,
    janmaNakshatra: payload.janmaNakshatra.slice(0, 40),
    pada: Math.min(4, Math.max(1, Math.trunc(payload.pada))),
    rashi: payload.rashi.slice(0, 40),
    naamAkshar: payload.naamAkshar.slice(0, 10),
  };

  if (payload.email && payload.email.trim()) {
    sanitized.email = payload.email.trim().slice(0, 160);
  }
  if (payload.photoUrl && payload.photoUrl.trim()) {
    sanitized.photoUrl = payload.photoUrl.trim().slice(0, 512);
  }

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ...sanitized,
        ...(typeof payload.reminderEnabled === 'boolean'
          ? { reminderEnabled: payload.reminderEnabled }
          : {}),
        ...(payload.reminderTime ? { reminderTime: payload.reminderTime } : {}),
        ...(payload.voiceGender ? { voiceGender: payload.voiceGender } : {}),
        ...(payload.audioEngine ? { audioEngine: payload.audioEngine } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const updateFields: Record<string, unknown> = {
        name: sanitized.name,
        dob: sanitized.dob,
        birthTime: sanitized.birthTime,
        birthPlace: sanitized.birthPlace,
        birthCityLat: sanitized.birthCityLat,
        birthCityLon: sanitized.birthCityLon,
        birthTzOffset: sanitized.birthTzOffset,
        language: sanitized.language,
        goal: sanitized.goal,
        janmaNakshatra: sanitized.janmaNakshatra,
        pada: sanitized.pada,
        rashi: sanitized.rashi,
        naamAkshar: sanitized.naamAkshar,
        updatedAt: serverTimestamp(),
      };
      if (sanitized.email) updateFields.email = sanitized.email;
      if (sanitized.photoUrl) updateFields.photoUrl = sanitized.photoUrl;
      await updateDoc(ref, updateFields);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function saveSignedEntitlementToFirestore(
  uid: string,
  entitlement: UserEntitlement
): Promise<void> {
  if (!db) throw new Error('Firestore is not configured');
  if (entitlement.userId !== uid || entitlement.paymentStatus !== 'SUCCESS') {
    throw new Error('Signed entitlement does not match the authenticated user');
  }

  const userRef = doc(db, 'users', uid);
  const entitlementRef = doc(db, 'users', uid, 'entitlements', 'pdf');
  const [userSnap, entitlementSnap] = await Promise.all([getDoc(userRef), getDoc(entitlementRef)]);
  if (!userSnap.exists()) throw new Error('User profile must exist before saving an entitlement');

  const batch = writeBatch(db);
  batch.set(
    entitlementRef,
    {
      ...entitlement,
      createdAt: entitlementSnap.exists() ? entitlementSnap.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  batch.update(userRef, {
    subscription: {
      planId: entitlement.planId,
      status: entitlement.expiresAt && Date.now() >= Date.parse(entitlement.expiresAt) ? 'expired' : 'active',
      paidAmountInr: entitlement.paidAmountInr,
      purchasedAt: entitlement.verifiedAt,
      expiresAt: entitlement.expiresAt ?? null,
      orderId: entitlement.txnid,
      paymentId: entitlement.mihpayid,
      paymentMethod: 'payu',
      oneTimeDownloadsUsed: 0,
      serverProof: entitlement.saltProof,
    },
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function saveUserPreferencesToFirestore(
  uid: string,
  prefs: {
    language?: 'Hindi' | 'English' | 'Hinglish';
    goal?: 'Paisa' | 'Career' | 'Love' | 'Health' | 'Study';
    reminderEnabled?: boolean;
    reminderTime?: '07:00' | '08:00' | '09:00';
    voiceGender?: 'female' | 'male';
    audioEngine?: 'webspeech' | 'gemini';
  }
): Promise<void> {
  if (!db) return;
  const userPath = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) return;
    await updateDoc(ref, {
      ...prefs,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function saveUserBeadStatsToFirestore(
  uid: string,
  beadsCompleted: number,
  streak: number
): Promise<void> {
  if (!db) return;
  const userPath = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) return;
    await updateDoc(ref, {
      beadsCompleted: Math.min(108, Math.max(0, Math.trunc(beadsCompleted))),
      streak: Math.min(10000, Math.max(0, Math.trunc(streak))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function saveProgressToFirestore(
  uid: string,
  progress: Omit<FirestoreProgressRecord, 'userId'>
): Promise<void> {
  if (!db) return;
  const progressId = `${uid}_${progress.date}`;
  const progressPath = `progress/${progressId}`;
  const ref = doc(db, 'progress', progressId);

  const cleanBeads = Array.from(
    new Set(
      progress.completedBeads
        .map((n) => Math.trunc(n))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= 108)
    )
  ).slice(0, 108);

  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (!userSnap.exists()) return;

    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        userId: uid,
        date: progress.date,
        beadNumber: Math.min(108, Math.max(1, Math.trunc(progress.beadNumber))),
        beadCompleted: Boolean(progress.beadCompleted),
        completedBeads: cleanBeads,
        streak: Math.min(10000, Math.max(0, Math.trunc(progress.streak))),
        tara: progress.tara.slice(0, 40),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        beadNumber: Math.min(108, Math.max(1, Math.trunc(progress.beadNumber))),
        beadCompleted: Boolean(progress.beadCompleted),
        completedBeads: cleanBeads,
        streak: Math.min(10000, Math.max(0, Math.trunc(progress.streak))),
        tara: progress.tara.slice(0, 40),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, progressPath);
  }
}

export async function deleteAllUserDataFromFirestore(uid: string): Promise<void> {
  if (!db) return;

  const progressPath = 'progress';
  try {
    const q = query(collection(db, progressPath), where('userId', '==', uid), limit(120));
    const snaps = await getDocs(q);
    for (const d of snaps.docs) {
      await deleteDoc(doc(db, progressPath, d.id));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, progressPath);
  }

  const savedPath = `users/${uid}/ideology_saved`;
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      const sq = query(collection(db, savedPath), where('userId', '==', uid), limit(120));
      const savedSnaps = await getDocs(sq);
      for (const d of savedSnaps.docs) {
        await deleteDoc(doc(db, savedPath, d.id));
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, savedPath);
  }

  const entPath = `users/${uid}/entitlements/pdf`;
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      const entSnap = await getDoc(doc(db, 'users', uid, 'entitlements', 'pdf'));
      if (entSnap.exists()) {
        await deleteDoc(doc(db, 'users', uid, 'entitlements', 'pdf'));
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, entPath);
  }

  const userPath = `users/${uid}`;
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      await deleteDoc(doc(db, 'users', uid));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, userPath);
  }
}

export interface IdeologySavedRecord {
  userId: string;
  articleId: string;
  weekNumber: number;
  topic: string;
  title: string;
  liked: boolean;
  saved: boolean;
}

export async function fetchIdeologyArticleFromFirestore(
  articleId: string
): Promise<IdeologyArticle | null> {
  if (!db) return null;
  const articlePath = `ideology_articles/${articleId}`;
  try {
    const snap = await getDoc(doc(db, 'ideology_articles', articleId));
    if (!snap.exists()) return null;
    const data = snap.data() as {
      title: string;
      topic: IdeologyArticle['topic'];
      content: string;
      publishDate: string;
      weekNumber: number;
      language: LanguageMode;
      readTime: string;
    };
    return {
      id: snap.id,
      title: data.title,
      topic: data.topic,
      content: data.content,
      publishDate: data.publishDate,
      weekNumber: data.weekNumber,
      language: data.language,
      readTime: data.readTime,
      preview: data.content.slice(0, 145).replace(/\s+/g, ' ').trim() + '...',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, articlePath);
  }
}

export async function seed52IdeologyArticlesToFirestore(
  articles: IdeologyArticle[]
): Promise<number> {
  if (!db || articles.length === 0) return 0;
  const colPath = 'ideology_articles';
  try {
    const existingIds = new Set<string>();
    const existingSnaps = await getDocs(
      query(collection(db, colPath), where('weekNumber', '>=', 1), limit(200))
    );
    existingSnaps.forEach((d) => existingIds.add(d.id));

    let written = 0;
    const chunkSize = 25;
    for (let i = 0; i < articles.length; i += chunkSize) {
      const slice = articles.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const art of slice) {
        const ref = doc(db, colPath, art.id);
        if (existingIds.has(art.id)) {
          batch.update(ref, {
            title: art.title.slice(0, 160),
            topic: art.topic,
            content: art.content.slice(0, 20000),
            publishDate: art.publishDate,
            weekNumber: art.weekNumber,
            language: art.language,
            readTime: art.readTime.slice(0, 30),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(ref, {
            title: art.title.slice(0, 160),
            topic: art.topic,
            content: art.content.slice(0, 20000),
            publishDate: art.publishDate,
            weekNumber: art.weekNumber,
            language: art.language,
            readTime: art.readTime.slice(0, 30),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        written += 1;
      }
      await batch.commit();
    }
    return written;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function loadUserIdeologyInteractions(
  uid: string
): Promise<IdeologySavedRecord[]> {
  if (!db) return [];
  const subPath = `users/${uid}/ideology_saved`;
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (!userSnap.exists()) return [];
    const q = query(collection(db, subPath), where('userId', '==', uid), limit(120));
    const snaps = await getDocs(q);
    return snaps.docs.map((d) => d.data() as IdeologySavedRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, subPath);
  }
}

export async function saveUserIdeologyInteraction(
  uid: string,
  item: Omit<IdeologySavedRecord, 'userId'>
): Promise<boolean> {
  if (!db) return false;
  const itemPath = `users/${uid}/ideology_saved/${item.articleId}`;
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (!userSnap.exists()) return false;

    const ref = doc(db, 'users', uid, 'ideology_saved', item.articleId);
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        userId: uid,
        articleId: item.articleId,
        weekNumber: Math.min(52, Math.max(1, Math.trunc(item.weekNumber))),
        topic: item.topic.slice(0, 80),
        title: item.title.slice(0, 160),
        liked: Boolean(item.liked),
        saved: Boolean(item.saved),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        liked: Boolean(item.liked),
        saved: Boolean(item.saved),
        topic: item.topic.slice(0, 80),
        title: item.title.slice(0, 160),
        weekNumber: Math.min(52, Math.max(1, Math.trunc(item.weekNumber))),
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, itemPath);
  }
}
