import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  deleteDoc,
  type Timestamp,
} from 'firebase/firestore';
import { requireDb } from './firebase';
import {
  DEFAULT_LIFELINE_LIMITS,
  type LifelineLimits,
  type OptionKey,
  type PrizeStep,
  type Quiz,
  type QuizQuestion,
  type QuizQuestionDraft,
} from '../types';
import { generatePrizeLadder } from '../utils/scoring';

function sanitizeLifelineLimits(limits?: Partial<LifelineLimits>): LifelineLimits {
  const clamp = (n: unknown, fallback: number) => {
    const num = typeof n === 'number' && Number.isFinite(n) ? Math.floor(n) : fallback;
    return Math.max(0, Math.min(50, num));
  };
  return {
    fiftyFifty: clamp(limits?.fiftyFifty, DEFAULT_LIFELINE_LIMITS.fiftyFifty),
    audiencePoll: clamp(limits?.audiencePoll, DEFAULT_LIFELINE_LIMITS.audiencePoll),
    expertHint: clamp(limits?.expertHint, DEFAULT_LIFELINE_LIMITS.expertHint),
  };
}

const BATCH_LIMIT = 400;

export interface SaveQuizInput {
  quizId?: string;
  hostId: string;
  hostName: string;
  title: string;
  description: string;
  status: 'draft' | 'published';
  lifelinesEnabled: boolean;
  strictMode: boolean;
  lifelineLimits?: LifelineLimits;
  prizeLadder?: PrizeStep[];
  questions: QuizQuestionDraft[];
}

export async function saveQuiz(input: SaveQuizInput): Promise<string> {
  const db = requireDb();
  const quizRef = input.quizId
    ? doc(db, 'quizzes', input.quizId)
    : doc(collection(db, 'quizzes'));

  const totalQuestions = input.questions.length;
  const prizeLadder =
    input.prizeLadder && input.prizeLadder.length === totalQuestions
      ? input.prizeLadder
      : generatePrizeLadder(Math.max(1, totalQuestions));

  const payload = {
    hostId: input.hostId,
    hostName: input.hostName,
    title: input.title.trim().slice(0, 140),
    description: input.description.trim().slice(0, 500),
    totalQuestions,
    status: input.status,
    lifelinesEnabled: input.strictMode ? false : input.lifelinesEnabled,
    strictMode: input.strictMode,
    lifelineLimits: sanitizeLifelineLimits(input.lifelineLimits),
    prizeLadder,
    updatedAt: serverTimestamp(),
    ...(input.quizId ? {} : { createdAt: serverTimestamp() }),
  };

  await setDoc(quizRef, payload, { merge: true });

  // Delete removed question docs if editing an existing quiz
  const questionsCol = collection(db, 'quizzes', quizRef.id, 'questions');
  if (input.quizId) {
    const existingSnap = await getDocs(questionsCol);
    const keepIds = new Set(input.questions.map((q) => q.id));
    const toDelete = existingSnap.docs.filter((d) => !keepIds.has(d.id));
    for (let i = 0; i < toDelete.length; i += BATCH_LIMIT) {
      const batch = writeBatch(db);
      toDelete.slice(i, i + BATCH_LIMIT).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }

  // Write each question individually in batches (supports 20, 50, 100, 200, 500+)
  for (let i = 0; i < input.questions.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    const slice = input.questions.slice(i, i + BATCH_LIMIT);
    slice.forEach((q, sliceIdx) => {
      const qRef = doc(questionsCol, q.id);
      batch.set(qRef, {
        questionNumber: q.questionNumber,
        questionText: q.questionText.trim(),
        options: {
          A: q.options.A.trim(),
          B: q.options.B.trim(),
          C: q.options.C.trim(),
          D: q.options.D.trim(),
        },
        correctOption: (q.correctOption || 'A') as OptionKey,
        explanation: q.explanation.trim(),
        hint: q.hint.trim(),
        order: i + sliceIdx,
      });
    });
    await batch.commit();
  }

  return quizRef.id;
}

export async function getHostQuizzes(hostId: string): Promise<Quiz[]> {
  const db = requireDb();
  const q = query(
    collection(db, 'quizzes'),
    where('hostId', '==', hostId),
    orderBy('updatedAt', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => mapQuizDoc(d.id, d.data()));
}

export async function getQuizById(quizId: string): Promise<Quiz | null> {
  const db = requireDb();
  const snap = await getDoc(doc(db, 'quizzes', quizId));
  if (!snap.exists()) return null;
  return mapQuizDoc(snap.id, snap.data());
}

export async function getQuizQuestions(quizId: string): Promise<QuizQuestion[]> {
  const db = requireDb();
  const q = query(
    collection(db, 'quizzes', quizId, 'questions'),
    orderBy('order', 'asc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      questionNumber: Number(data.questionNumber ?? 1),
      questionText: String(data.questionText ?? ''),
      options: {
        A: String(data.options?.A ?? ''),
        B: String(data.options?.B ?? ''),
        C: String(data.options?.C ?? ''),
        D: String(data.options?.D ?? ''),
      },
      correctOption: (data.correctOption as OptionKey) ?? 'A',
      explanation: String(data.explanation ?? ''),
      hint: String(data.hint ?? ''),
      order: Number(data.order ?? 0),
    };
  });
}

export async function deleteQuiz(quizId: string): Promise<void> {
  const db = requireDb();
  const questionsCol = collection(db, 'quizzes', quizId, 'questions');
  const existing = await getDocs(questionsCol);
  for (let i = 0; i < existing.docs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    existing.docs.slice(i, i + BATCH_LIMIT).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
  await deleteDoc(doc(db, 'quizzes', quizId));
}

function mapQuizDoc(id: string, data: Record<string, unknown>): Quiz {
  return {
    id,
    hostId: String(data.hostId ?? ''),
    hostName: String(data.hostName ?? 'Host'),
    title: String(data.title ?? 'Untitled Quiz'),
    description: String(data.description ?? ''),
    totalQuestions: Number(data.totalQuestions ?? 0),
    status: data.status === 'published' ? 'published' : 'draft',
    lifelinesEnabled: Boolean(data.lifelinesEnabled ?? true),
    strictMode: Boolean(data.strictMode ?? false),
    lifelineLimits: sanitizeLifelineLimits(data.lifelineLimits as Partial<LifelineLimits> | undefined),
    prizeLadder: Array.isArray(data.prizeLadder) ? (data.prizeLadder as PrizeStep[]) : [],
    createdAt: (data.createdAt as Timestamp) ?? null,
    updatedAt: (data.updatedAt as Timestamp) ?? null,
  };
}
