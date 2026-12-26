import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
  type Timestamp,
} from 'firebase/firestore';
import { requireAuth, requireDb } from './firebase';
import type { UserProfile } from '../types';
import { normalizeEmail, sanitizeDisplayName } from '../utils/validation';

export async function registerUser(
  displayName: string,
  email: string,
  password: string
): Promise<UserProfile> {
  const auth = requireAuth();
  const db = requireDb();

  const cleanName = sanitizeDisplayName(displayName);
  const cleanEmail = normalizeEmail(email);

  if (!cleanName) throw new Error('Display name is required.');

  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  await updateProfile(cred.user, { displayName: cleanName });

  const profileData = {
    uid: cred.user.uid,
    displayName: cleanName,
    email: cleanEmail,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    stats: {
      quizzesHosted: 0,
      quizzesParticipated: 0,
      totalQuestionsAnswered: 0,
      correctAnswers: 0,
    },
  };

  await setDoc(doc(db, 'users', cred.user.uid), profileData);

  return {
    ...profileData,
    createdAt: null,
    updatedAt: null,
  };
}

export async function loginUser(email: string, password: string): Promise<User> {
  const auth = requireAuth();
  const cred = await signInWithEmailAndPassword(auth, normalizeEmail(email), password);
  return cred.user;
}

export async function logoutUser(): Promise<void> {
  const auth = requireAuth();
  await signOut(auth);
}

export async function resetUserPassword(email: string): Promise<void> {
  const auth = requireAuth();
  await sendPasswordResetEmail(auth, normalizeEmail(email));
}

export async function getOrCreateUserProfile(user: User): Promise<UserProfile> {
  const db = requireDb();
  const userRef = doc(db, 'users', user.uid);
  const snap = await getDoc(userRef);

  if (snap.exists()) {
    const data = snap.data();
    return {
      uid: user.uid,
      displayName: String(data.displayName || user.displayName || 'Player'),
      email: String(data.email || user.email || ''),
      createdAt: (data.createdAt as Timestamp) ?? null,
      updatedAt: (data.updatedAt as Timestamp) ?? null,
      stats: {
        quizzesHosted: Number(data.stats?.quizzesHosted ?? 0),
        quizzesParticipated: Number(data.stats?.quizzesParticipated ?? 0),
        totalQuestionsAnswered: Number(data.stats?.totalQuestionsAnswered ?? 0),
        correctAnswers: Number(data.stats?.correctAnswers ?? 0),
      },
    };
  }

  const fallbackName = sanitizeDisplayName(
    user.displayName || user.email?.split('@')[0] || 'Player'
  );
  const fallback = {
    uid: user.uid,
    displayName: fallbackName,
    email: normalizeEmail(user.email || ''),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    stats: {
      quizzesHosted: 0,
      quizzesParticipated: 0,
      totalQuestionsAnswered: 0,
      correctAnswers: 0,
    },
  };
  await setDoc(userRef, fallback);
  return {
    ...fallback,
    createdAt: null,
    updatedAt: null,
  };
}

export async function updateUserDisplayName(uid: string, newName: string): Promise<string> {
  const auth = requireAuth();
  const db = requireDb();
  const cleanName = sanitizeDisplayName(newName);
  if (!cleanName) throw new Error('Display name cannot be empty.');

  if (auth.currentUser && auth.currentUser.uid === uid) {
    await updateProfile(auth.currentUser, { displayName: cleanName });
  }

  await updateDoc(doc(db, 'users', uid), {
    displayName: cleanName,
    updatedAt: serverTimestamp(),
  });
  return cleanName;
}
