import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { requireDb } from './firebase';
import type { AnswerSubmission, OptionKey } from '../types';

export async function submitAnswer(params: {
  roomId: string;
  questionId: string;
  questionNumber: number;
  userId: string;
  selectedOption: OptionKey;
  lockOnSubmit?: boolean;
}): Promise<void> {
  const db = requireDb();
  const subRef = doc(db, 'rooms', params.roomId, 'submissions', params.questionId);
  await setDoc(subRef, {
    questionId: params.questionId,
    questionNumber: params.questionNumber,
    userId: params.userId,
    selectedOption: params.selectedOption,
    submittedAt: serverTimestamp(),
    locked: params.lockOnSubmit ?? true,
  });
}

export async function resetSubmission(roomId: string, questionId: string): Promise<void> {
  const db = requireDb();
  await deleteDoc(doc(db, 'rooms', roomId, 'submissions', questionId));
  // Also unlock answer on the room so Contestant can resubmit
  await setDoc(doc(db, 'rooms', roomId), { answerLocked: false }, { merge: true });
}

export function subscribeToSubmission(
  roomId: string,
  questionId: string,
  onData: (submission: AnswerSubmission | null) => void
): Unsubscribe {
  const db = requireDb();
  return onSnapshot(
    doc(db, 'rooms', roomId, 'submissions', questionId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        questionId: String(d.questionId ?? snap.id),
        questionNumber: Number(d.questionNumber ?? 1),
        userId: String(d.userId ?? ''),
        selectedOption: (d.selectedOption as OptionKey) ?? 'A',
        submittedAt: (d.submittedAt as Timestamp) ?? null,
        locked: Boolean(d.locked ?? false),
      });
    },
    () => onData(null)
  );
}

export async function getAllRoomSubmissions(
  roomId: string
): Promise<Record<string, AnswerSubmission>> {
  const db = requireDb();
  const snap = await getDocs(collection(db, 'rooms', roomId, 'submissions'));
  const map: Record<string, AnswerSubmission> = {};
  snap.docs.forEach((docSnap) => {
    const d = docSnap.data();
    map[docSnap.id] = {
      questionId: String(d.questionId ?? docSnap.id),
      questionNumber: Number(d.questionNumber ?? 1),
      userId: String(d.userId ?? ''),
      selectedOption: (d.selectedOption as OptionKey) ?? 'A',
      submittedAt: (d.submittedAt as Timestamp) ?? null,
      locked: Boolean(d.locked ?? false),
    };
  });
  return map;
}
