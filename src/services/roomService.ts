import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { requireDb } from './firebase';
import { getQuizById, getQuizQuestions } from './quizService';
import {
  DEFAULT_LIFELINE_LIMITS,
  type AudiencePollDistribution,
  type HistoryEntry,
  type LifelineLimits,
  type LifelineType,
  OptionKey,
  PrizeStep,
  QuizResult,
  RevealedAnswer,
  Room,
  RoomAnswerKey,
  RoomLifelines,
  RoomParticipant,
  RoomQuestion,
  UserRole,
} from '../types';
import {
  generateRoomCode,
  normalizeEmail,
  normalizeRoomCode,
} from '../utils/validation';
import {
  calculateAccuracy,
  computeMekPrize,
  generateFallbackHint,
  generateSimulatedAudiencePoll,
  pickFiftyFiftyEliminations,
  type PrizeOutcome,
} from '../utils/scoring';

const BATCH_LIMIT = 400;

function buildInitialLifelines(limits?: Partial<LifelineLimits>): RoomLifelines {
  const clamp = (n: unknown, fallback: number) => {
    const num = typeof n === 'number' && Number.isFinite(n) ? Math.floor(n) : fallback;
    return Math.max(0, Math.min(50, num));
  };
  const fiftyFiftyLimit = clamp(limits?.fiftyFifty, DEFAULT_LIFELINE_LIMITS.fiftyFifty);
  const audiencePollLimit = clamp(limits?.audiencePoll, DEFAULT_LIFELINE_LIMITS.audiencePoll);
  const expertHintLimit = clamp(limits?.expertHint, DEFAULT_LIFELINE_LIMITS.expertHint);

  return {
    fiftyFiftyUsed: fiftyFiftyLimit === 0,
    fiftyFiftyLimit,
    fiftyFiftyUsedCount: 0,
    fiftyFiftyQuestionId: null,
    fiftyFiftyEliminated: [],
    audiencePollUsed: audiencePollLimit === 0,
    audiencePollLimit,
    audiencePollUsedCount: 0,
    audiencePollQuestionId: null,
    audiencePollData: null,
    expertHintUsed: expertHintLimit === 0,
    expertHintLimit,
    expertHintUsedCount: 0,
    expertHintQuestionId: null,
    expertHintText: null,
  };
}

export interface CreateRoomOptions {
  quizId: string;
  hostId: string;
  hostName: string;
  designatedContestantEmail?: string;
  lifelinesEnabled: boolean;
  strictMode: boolean;
  lifelineLimits?: LifelineLimits;
  prizeLadder?: PrizeStep[];
}

export async function createPrivateRoom(options: CreateRoomOptions): Promise<{
  roomId: string;
  roomCode: string;
}> {
  const db = requireDb();
  const quiz = await getQuizById(options.quizId);
  if (!quiz) throw new Error('Quiz not found.');
  if (quiz.hostId !== options.hostId) throw new Error('Only the quiz owner can create a room.');

  const questions = await getQuizQuestions(options.quizId);
  if (questions.length === 0) throw new Error('Cannot create a room for a quiz with no questions.');

  // Generate a unique short room code
  let roomCode = generateRoomCode(6);
  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = await getDoc(doc(db, 'roomCodes', roomCode));
    if (!existing.exists()) break;
    roomCode = generateRoomCode(6);
  }

  const roomRef = doc(collection(db, 'rooms'));
  const roomId = roomRef.id;
  const designatedEmail = options.designatedContestantEmail?.trim()
    ? normalizeEmail(options.designatedContestantEmail)
    : null;

  const questionOrderIds = questions.map((q) => q.id);
  const effectiveLadder =
    options.prizeLadder && options.prizeLadder.length === questions.length
      ? options.prizeLadder
      : quiz.prizeLadder;

  await setDoc(roomRef, {
    roomId,
    roomCode,
    quizId: quiz.id,
    quizTitle: quiz.title,
    hostId: options.hostId,
    hostName: options.hostName,
    contestantId: null,
    designatedContestantEmail: designatedEmail,
    contestantName: null,
    contestantReady: false,
    totalQuestions: questions.length,
    currentQuestionId: null,
    currentQuestionNumber: 0,
    currentQuestionOrder: -1,
    questionOrderIds,
    skippedQuestionIds: [],
    status: 'waiting',
    questionVisible: false,
    answerLocked: false,
    answerRevealed: false,
    explanationVisible: false,
    lifelinesEnabled: options.strictMode ? false : options.lifelinesEnabled,
    strictMode: options.strictMode,
    prizeLadder: effectiveLadder,
    lifelines: buildInitialLifelines(options.lifelineLimits ?? quiz.lifelineLimits),
    createdAt: serverTimestamp(),
    startedAt: null,
    endedAt: null,
  });

  // Lookup code document (get-only, no list allowed)
  await setDoc(doc(db, 'roomCodes', roomCode), {
    roomId,
    hostId: options.hostId,
    contestantId: null,
    designatedContestantEmail: designatedEmail,
    status: 'waiting',
    createdAt: serverTimestamp(),
  });

  // Host participant doc
  await setDoc(doc(db, 'rooms', roomId, 'participants', options.hostId), {
    uid: options.hostId,
    displayName: options.hostName,
    role: 'host',
    ready: true,
    online: true,
    lastSeenAt: serverTimestamp(),
    joinedAt: serverTimestamp(),
  });

  // Copy questions into public subcollection (NO answer keys!) AND answerKeys into HOST-ONLY subcollection
  for (let i = 0; i < questions.length; i += BATCH_LIMIT / 2) {
    const batch = writeBatch(db);
    const slice = questions.slice(i, i + BATCH_LIMIT / 2);
    slice.forEach((q, idx) => {
      const pubRef = doc(db, 'rooms', roomId, 'questions', q.id);
      batch.set(pubRef, {
        questionNumber: q.questionNumber,
        questionText: q.questionText,
        options: q.options,
        order: i + idx,
      });

      const keyRef = doc(db, 'rooms', roomId, 'answerKeys', q.id);
      batch.set(keyRef, {
        questionId: q.id,
        correctOption: q.correctOption,
        explanation: q.explanation,
        hint: q.hint,
      });
    });
    await batch.commit();
  }

  // Record in host's history index
  await setDoc(doc(db, 'history', options.hostId, 'rooms', roomId), {
    roomId,
    roomCode,
    quizTitle: quiz.title,
    role: 'host',
    hostId: options.hostId,
    hostName: options.hostName,
    contestantId: null,
    contestantName: null,
    totalQuestions: questions.length,
    correctAnswers: 0,
    incorrectAnswers: 0,
    unansweredQuestions: questions.length,
    accuracy: 0,
    virtualPrize: 0,
    status: 'waiting',
    createdAt: serverTimestamp(),
    endedAt: null,
  });

  return { roomId, roomCode };
}

export async function lookupRoomIdByCode(rawCode: string): Promise<string> {
  const db = requireDb();
  const code = normalizeRoomCode(rawCode);
  if (code.length < 4) throw new Error('Please enter a valid room code.');

  const snap = await getDoc(doc(db, 'roomCodes', code));
  if (!snap.exists()) {
    throw new Error('Room code not found. Double-check the code with your Host.');
  }
  return String(snap.data().roomId);
}

export async function joinPrivateRoom(params: {
  roomId: string;
  userId: string;
  userEmail: string;
  displayName: string;
}): Promise<{ role: UserRole; roomCode: string }> {
  const db = requireDb();
  const roomRef = doc(db, 'rooms', params.roomId);

  const joined = await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) {
      throw new Error('This quiz room does not exist or has been removed.');
    }

    const data = snap.data();
    const hostId = String(data.hostId);
    const contestantId = data.contestantId ? String(data.contestantId) : null;
    const designatedEmail = data.designatedContestantEmail
      ? normalizeEmail(String(data.designatedContestantEmail))
      : null;
    const roomCode = String(data.roomCode);

    // Host re-entering
    if (params.userId === hostId) {
      return { role: 'host' as UserRole, roomCode, alreadyMember: true, roomData: data };
    }

    // Designated Contestant re-entering
    if (contestantId === params.userId) {
      return { role: 'contestant' as UserRole, roomCode, alreadyMember: true, roomData: data };
    }

    // Third user blocked!
    if (contestantId && contestantId !== params.userId) {
      throw new Error(
        'This private room already has its designated Contestant. A third account cannot join.'
      );
    }

    if (data.status !== 'waiting') {
      throw new Error('This room is no longer accepting new participants.');
    }

    if (designatedEmail && normalizeEmail(params.userEmail) !== designatedEmail) {
      throw new Error(
        `This room is reserved for ${designatedEmail}. Please sign in with that invited account.`
      );
    }

    tx.update(roomRef, {
      contestantId: params.userId,
      contestantName: params.displayName,
      contestantReady: true,
    });

    const codeRef = doc(db, 'roomCodes', roomCode);
    tx.update(codeRef, {
      contestantId: params.userId,
    });

    return { role: 'contestant' as UserRole, roomCode, alreadyMember: false, roomData: data };
  });

  // Upsert participant presence doc
  await setDoc(
    doc(db, 'rooms', params.roomId, 'participants', params.userId),
    {
      uid: params.userId,
      displayName: params.displayName,
      role: joined.role,
      ready: true,
      online: true,
      lastSeenAt: serverTimestamp(),
      ...(joined.alreadyMember ? {} : { joinedAt: serverTimestamp() }),
    },
    { merge: true }
  );

  // Add Contestant's own history entry
  if (joined.role === 'contestant' && !joined.alreadyMember) {
    const rd = joined.roomData;
    await setDoc(doc(db, 'history', params.userId, 'rooms', params.roomId), {
      roomId: params.roomId,
      roomCode: joined.roomCode,
      quizTitle: String(rd.quizTitle ?? 'Quiz'),
      role: 'contestant',
      hostId: String(rd.hostId ?? ''),
      hostName: String(rd.hostName ?? 'Host'),
      contestantId: params.userId,
      contestantName: params.displayName,
      totalQuestions: Number(rd.totalQuestions ?? 0),
      correctAnswers: 0,
      incorrectAnswers: 0,
      unansweredQuestions: Number(rd.totalQuestions ?? 0),
      accuracy: 0,
      virtualPrize: 0,
      status: 'waiting',
      createdAt: serverTimestamp(),
      endedAt: null,
    });
  }

  return { role: joined.role, roomCode: joined.roomCode };
}

export async function setContestantReady(
  roomId: string,
  userId: string,
  ready: boolean
): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, 'rooms', roomId), { contestantReady: ready });
  await setDoc(
    doc(db, 'rooms', roomId, 'participants', userId),
    { ready, lastSeenAt: serverTimestamp() },
    { merge: true }
  );
}

export async function updateParticipantPresence(
  roomId: string,
  userId: string,
  role: UserRole,
  displayName: string,
  online: boolean
): Promise<void> {
  const db = requireDb();
  await setDoc(
    doc(db, 'rooms', roomId, 'participants', userId),
    {
      uid: userId,
      displayName,
      role,
      online,
      lastSeenAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export function subscribeToRoom(
  roomId: string,
  onData: (room: Room | null) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const db = requireDb();
  return onSnapshot(
    doc(db, 'rooms', roomId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapRoomDoc(snap.id, snap.data()));
    },
    (err) => onError(err)
  );
}

export function subscribeToParticipants(
  roomId: string,
  onData: (participants: RoomParticipant[]) => void
): Unsubscribe {
  const db = requireDb();
  return onSnapshot(collection(db, 'rooms', roomId, 'participants'), (snap) => {
    const items = snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid ?? d.id),
        displayName: String(data.displayName ?? 'Player'),
        role: (data.role === 'host' ? 'host' : 'contestant') as UserRole,
        ready: Boolean(data.ready ?? false),
        online: Boolean(data.online ?? false),
        lastSeenAt: (data.lastSeenAt as Timestamp) ?? null,
        joinedAt: (data.joinedAt as Timestamp) ?? null,
      };
    });
    onData(items);
  });
}

export async function getRoomQuestion(
  roomId: string,
  questionId: string
): Promise<RoomQuestion | null> {
  const db = requireDb();
  const snap = await getDoc(doc(db, 'rooms', roomId, 'questions', questionId));
  if (!snap.exists()) return null;
  const d = snap.data();
  return {
    id: snap.id,
    questionNumber: Number(d.questionNumber ?? 1),
    questionText: String(d.questionText ?? ''),
    options: {
      A: String(d.options?.A ?? ''),
      B: String(d.options?.B ?? ''),
      C: String(d.options?.C ?? ''),
      D: String(d.options?.D ?? ''),
    },
    order: Number(d.order ?? 0),
  };
}

export async function getAllRoomQuestions(roomId: string): Promise<RoomQuestion[]> {
  const db = requireDb();
  const q = query(
    collection(db, 'rooms', roomId, 'questions'),
    orderBy('order', 'asc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((docSnap) => {
    const d = docSnap.data();
    return {
      id: docSnap.id,
      questionNumber: Number(d.questionNumber ?? 1),
      questionText: String(d.questionText ?? ''),
      options: {
        A: String(d.options?.A ?? ''),
        B: String(d.options?.B ?? ''),
        C: String(d.options?.C ?? ''),
        D: String(d.options?.D ?? ''),
      },
      order: Number(d.order ?? 0),
    };
  });
}

/** HOST ONLY: read private answer key for a question */
export async function getRoomAnswerKey(
  roomId: string,
  questionId: string
): Promise<RoomAnswerKey | null> {
  const db = requireDb();
  const snap = await getDoc(doc(db, 'rooms', roomId, 'answerKeys', questionId));
  if (!snap.exists()) return null;
  const d = snap.data();
  return {
    questionId: snap.id,
    correctOption: (d.correctOption as OptionKey) ?? 'A',
    explanation: String(d.explanation ?? ''),
    hint: String(d.hint ?? ''),
  };
}

/** HOST ONLY: load all private answer keys for results calculation */
export async function getAllRoomAnswerKeys(
  roomId: string
): Promise<Record<string, RoomAnswerKey>> {
  const db = requireDb();
  const snap = await getDocs(collection(db, 'rooms', roomId, 'answerKeys'));
  const map: Record<string, RoomAnswerKey> = {};
  snap.docs.forEach((docSnap) => {
    const d = docSnap.data();
    map[docSnap.id] = {
      questionId: docSnap.id,
      correctOption: (d.correctOption as OptionKey) ?? 'A',
      explanation: String(d.explanation ?? ''),
      hint: String(d.hint ?? ''),
    };
  });
  return map;
}

export function subscribeToRevealedAnswer(
  roomId: string,
  questionId: string,
  onData: (revealed: RevealedAnswer | null) => void
): Unsubscribe {
  const db = requireDb();
  return onSnapshot(
    doc(db, 'rooms', roomId, 'revealedAnswers', questionId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        questionId: snap.id,
        questionNumber: Number(d.questionNumber ?? 1),
        correctOption: (d.correctOption as OptionKey) ?? 'A',
        explanation: d.explanation ? String(d.explanation) : null,
        showExplanation: Boolean(d.showExplanation ?? false),
        selectedOption: (d.selectedOption as OptionKey | null) ?? null,
        isCorrect: Boolean(d.isCorrect ?? false),
        revealedAt: (d.revealedAt as Timestamp) ?? null,
      });
    },
    () => onData(null)
  );
}

export function subscribeToAllRevealedAnswers(
  roomId: string,
  onData: (revealed: RevealedAnswer[]) => void
): Unsubscribe {
  const db = requireDb();
  return onSnapshot(
    collection(db, 'rooms', roomId, 'revealedAnswers'),
    (snap) => {
      const items = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          questionId: docSnap.id,
          questionNumber: Number(d.questionNumber ?? 1),
          correctOption: (d.correctOption as OptionKey) ?? 'A',
          explanation: d.explanation ? String(d.explanation) : null,
          showExplanation: Boolean(d.showExplanation ?? false),
          selectedOption: (d.selectedOption as OptionKey | null) ?? null,
          isCorrect: Boolean(d.isCorrect ?? false),
          revealedAt: (d.revealedAt as Timestamp) ?? null,
        };
      });
      onData(items);
    },
    () => onData([])
  );
}

export async function getAllRevealedAnswers(
  roomId: string
): Promise<Record<string, RevealedAnswer>> {
  const db = requireDb();
  const snap = await getDocs(collection(db, 'rooms', roomId, 'revealedAnswers'));
  const map: Record<string, RevealedAnswer> = {};
  snap.docs.forEach((docSnap) => {
    const d = docSnap.data();
    map[docSnap.id] = {
      questionId: docSnap.id,
      questionNumber: Number(d.questionNumber ?? 1),
      correctOption: (d.correctOption as OptionKey) ?? 'A',
      explanation: d.explanation ? String(d.explanation) : null,
      showExplanation: Boolean(d.showExplanation ?? false),
      selectedOption: (d.selectedOption as OptionKey | null) ?? null,
      isCorrect: Boolean(d.isCorrect ?? false),
      revealedAt: (d.revealedAt as Timestamp) ?? null,
    };
  });
  return map;
}

// ---------------------------------------------------------------------------
// HOST CONTROLS
// ---------------------------------------------------------------------------

export async function startQuizRoom(room: Room): Promise<void> {
  const db = requireDb();
  if (!room.contestantId) {
    throw new Error('Wait for the designated Contestant to join before starting the quiz.');
  }
  const firstQuestionId = room.questionOrderIds[0];
  if (!firstQuestionId) throw new Error('No questions found in this room.');

  const firstQuestion = await getRoomQuestion(room.roomId, firstQuestionId);
  await updateDoc(doc(db, 'rooms', room.roomId), {
    status: 'active',
    currentQuestionId: firstQuestionId,
    currentQuestionNumber: firstQuestion?.questionNumber ?? 1,
    currentQuestionOrder: 0,
    questionVisible: true,
    answerLocked: false,
    answerRevealed: false,
    explanationVisible: false,
    startedAt: serverTimestamp(),
  });

  await updateDoc(doc(db, 'roomCodes', room.roomCode), { status: 'active' });
  await setDoc(
    doc(db, 'history', room.hostId, 'rooms', room.roomId),
    {
      contestantId: room.contestantId,
      contestantName: room.contestantName,
      status: 'active',
    },
    { merge: true }
  );
  if (room.contestantId) {
    await setDoc(
      doc(db, 'history', room.contestantId, 'rooms', room.roomId),
      { status: 'active' },
      { merge: true }
    );
  }
}

export async function setQuestionVisibility(roomId: string, visible: boolean): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, 'rooms', roomId), { questionVisible: visible });
}

export async function pauseOrResumeRoom(
  roomId: string,
  roomCode: string,
  nextStatus: 'paused' | 'active'
): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, 'rooms', roomId), { status: nextStatus });
  await updateDoc(doc(db, 'roomCodes', roomCode), { status: nextStatus });
}

export async function setAnswerLock(
  roomId: string,
  questionId: string | null,
  locked: boolean
): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, 'rooms', roomId), { answerLocked: locked });
  if (questionId) {
    const subRef = doc(db, 'rooms', roomId, 'submissions', questionId);
    const snap = await getDoc(subRef);
    if (snap.exists()) {
      await updateDoc(subRef, { locked });
    }
  }
}

export async function revealCorrectAnswer(params: {
  roomId: string;
  questionId: string;
  questionNumber: number;
  selectedOption: OptionKey | null;
  includeExplanation: boolean;
}): Promise<RevealedAnswer> {
  const db = requireDb();
  const key = await getRoomAnswerKey(params.roomId, params.questionId);
  if (!key) throw new Error('Private answer key not found.');

  const isCorrect = params.selectedOption !== null && params.selectedOption === key.correctOption;

  await setDoc(doc(db, 'rooms', params.roomId, 'revealedAnswers', params.questionId), {
    questionId: params.questionId,
    questionNumber: params.questionNumber,
    correctOption: key.correctOption,
    explanation: params.includeExplanation ? key.explanation || null : null,
    showExplanation: params.includeExplanation,
    selectedOption: params.selectedOption,
    isCorrect,
    revealedAt: serverTimestamp(),
  });

  await updateDoc(doc(db, 'rooms', params.roomId), {
    answerLocked: true,
    answerRevealed: true,
    explanationVisible: params.includeExplanation,
  });

  return {
    questionId: params.questionId,
    questionNumber: params.questionNumber,
    correctOption: key.correctOption,
    explanation: params.includeExplanation ? key.explanation || null : null,
    showExplanation: params.includeExplanation,
    selectedOption: params.selectedOption,
    isCorrect,
    revealedAt: null,
  };
}

export async function showExplanationForQuestion(
  roomId: string,
  questionId: string
): Promise<void> {
  const db = requireDb();
  const key = await getRoomAnswerKey(roomId, questionId);
  if (!key) throw new Error('Answer key not found.');

  await setDoc(
    doc(db, 'rooms', roomId, 'revealedAnswers', questionId),
    {
      explanation: key.explanation || 'No explanation provided for this question.',
      showExplanation: true,
    },
    { merge: true }
  );

  await updateDoc(doc(db, 'rooms', roomId), {
    explanationVisible: true,
  });
}

export async function navigateToQuestionOrder(
  room: Room,
  targetOrder: number,
  markSkippedCurrent = false
): Promise<void> {
  const db = requireDb();
  if (targetOrder < 0 || targetOrder >= room.questionOrderIds.length) return;

  const targetId = room.questionOrderIds[targetOrder];
  const targetQ = await getRoomQuestion(room.roomId, targetId);
  const revealedSnap = await getDoc(doc(db, 'rooms', room.roomId, 'revealedAnswers', targetId));
  const subSnap = await getDoc(doc(db, 'rooms', room.roomId, 'submissions', targetId));

  const skipped = new Set(room.skippedQuestionIds);
  if (markSkippedCurrent && room.currentQuestionId && !room.answerRevealed) {
    skipped.add(room.currentQuestionId);
  }
  skipped.delete(targetId);

  const isRevealed = revealedSnap.exists();
  const isLocked = isRevealed || Boolean(subSnap.exists() && subSnap.data().locked);
  const showExp = isRevealed && Boolean(revealedSnap.data().showExplanation);

  await updateDoc(doc(db, 'rooms', room.roomId), {
    currentQuestionId: targetId,
    currentQuestionNumber: targetQ?.questionNumber ?? targetOrder + 1,
    currentQuestionOrder: targetOrder,
    questionVisible: true,
    answerLocked: isLocked,
    answerRevealed: isRevealed,
    explanationVisible: showExp,
    skippedQuestionIds: Array.from(skipped),
  });
}

export async function endQuizRoom(room: Room): Promise<QuizResult> {
  const db = requireDb();

  // Compute authoritative results from Host-only answer keys + submissions + existing reveals
  const [answerKeys, subSnap, existingRevealsSnap] = await Promise.all([
    getAllRoomAnswerKeys(room.roomId),
    getDocs(collection(db, 'rooms', room.roomId, 'submissions')),
    getDocs(collection(db, 'rooms', room.roomId, 'revealedAnswers')),
  ]);

  const submissionsMap: Record<string, { option: OptionKey; submittedAtMs?: number }> = {};
  subSnap.docs.forEach((d) => {
    const data = d.data();
    const opt = data.selectedOption as OptionKey | undefined;
    const ts = data.submittedAt as Timestamp | undefined;
    if (opt) {
      submissionsMap[d.id] = {
        option: opt,
        submittedAtMs: ts ? ts.toMillis() : undefined,
      };
    }
  });

  const existingRevealsMap: Record<string, { revealedAtMs?: number }> = {};
  existingRevealsSnap.docs.forEach((d) => {
    const ts = d.data().revealedAt as Timestamp | undefined;
    existingRevealsMap[d.id] = {
      revealedAtMs: ts ? ts.toMillis() : undefined,
    };
  });

  let correctAnswers = 0;
  let incorrectAnswers = 0;
  let unansweredQuestions = 0;
  const prizeOutcomes: PrizeOutcome[] = [];

  // Publish only unrevealed answers so existing revealedAt chronology stays intact
  const revealBatch = writeBatch(db);
  let hasNewReveals = false;
  for (let i = 0; i < room.questionOrderIds.length; i++) {
    const qId = room.questionOrderIds[i];
    const key = answerKeys[qId];
    const sub = submissionsMap[qId];
    const selected = sub?.option ?? null;
    const isCorrect = selected !== null && Boolean(key && selected === key.correctOption);

    if (!selected) {
      unansweredQuestions++;
    } else if (isCorrect) {
      correctAnswers++;
    } else {
      incorrectAnswers++;
    }

    prizeOutcomes.push({
      answered: selected !== null,
      isCorrect,
      timestampMs: existingRevealsMap[qId]?.revealedAtMs ?? sub?.submittedAtMs,
      order: i,
    });

    if (key) {
      const existingRev = existingRevealsMap[qId];
      if (!existingRev) {
        hasNewReveals = true;
        revealBatch.set(doc(db, 'rooms', room.roomId, 'revealedAnswers', qId), {
          questionId: qId,
          questionNumber: i + 1,
          correctOption: key.correctOption,
          explanation: key.explanation || null,
          showExplanation: true,
          selectedOption: selected,
          isCorrect,
          revealedAt: serverTimestamp(),
        });
      } else {
        // Ensure explanation is visible on review without overwriting revealedAt
        revealBatch.set(
          doc(db, 'rooms', room.roomId, 'revealedAnswers', qId),
          {
            explanation: key.explanation || null,
            showExplanation: true,
            selectedOption: selected,
            isCorrect,
          },
          { merge: true }
        );
        hasNewReveals = true;
      }
    }
  }
  if (hasNewReveals) {
    await revealBatch.commit();
  }

  const answered = correctAnswers + incorrectAnswers;
  const accuracy = calculateAccuracy(correctAnswers, answered);
  // MEK / KBC deduction rule: wrong answer drops back to last locked safe level (or ₹0)
  const mekState = computeMekPrize(prizeOutcomes, room.prizeLadder);
  const virtualPrize = mekState.currentPrize;
  const startedMs = room.startedAt ? room.startedAt.toMillis() : Date.now();
  const durationSeconds = Math.max(0, Math.round((Date.now() - startedMs) / 1000));

  const baseResult = {
    roomId: room.roomId,
    quizTitle: room.quizTitle,
    hostId: room.hostId,
    hostName: room.hostName,
    contestantId: room.contestantId,
    contestantName: room.contestantName,
    totalQuestions: room.totalQuestions,
    correctAnswers,
    incorrectAnswers,
    unansweredQuestions,
    accuracy,
    virtualPrize,
    durationSeconds,
    endedAt: serverTimestamp(),
  };

  // CRITICAL: Write results & history BEFORE setting room status = 'ended'
  // so both Host & Contestant see results IMMEDIATELY upon auto-redirect!
  const writePromises: Promise<void>[] = [
    setDoc(doc(db, 'rooms', room.roomId, 'results', room.hostId), {
      ...baseResult,
      userId: room.hostId,
      role: 'host',
    }),
    setDoc(
      doc(db, 'history', room.hostId, 'rooms', room.roomId),
      {
        roomId: room.roomId,
        roomCode: room.roomCode,
        quizTitle: room.quizTitle,
        role: 'host',
        hostId: room.hostId,
        hostName: room.hostName,
        contestantId: room.contestantId,
        contestantName: room.contestantName,
        totalQuestions: room.totalQuestions,
        correctAnswers,
        incorrectAnswers,
        unansweredQuestions,
        accuracy,
        virtualPrize,
        status: 'ended',
        endedAt: serverTimestamp(),
      },
      { merge: true }
    ),
  ];

  if (room.contestantId) {
    writePromises.push(
      setDoc(doc(db, 'rooms', room.roomId, 'results', room.contestantId), {
        ...baseResult,
        userId: room.contestantId,
        role: 'contestant',
      }),
      setDoc(
        doc(db, 'history', room.contestantId, 'rooms', room.roomId),
        {
          roomId: room.roomId,
          roomCode: room.roomCode,
          quizTitle: room.quizTitle,
          role: 'contestant',
          hostId: room.hostId,
          hostName: room.hostName,
          contestantId: room.contestantId,
          contestantName: room.contestantName,
          totalQuestions: room.totalQuestions,
          correctAnswers,
          incorrectAnswers,
          unansweredQuestions,
          accuracy,
          virtualPrize,
          status: 'ended',
          endedAt: serverTimestamp(),
        },
        { merge: true }
      )
    );
  }

  await Promise.all(writePromises);

  // Now flip room status to 'ended' — listeners navigate straight to ready results!
  await updateDoc(doc(db, 'rooms', room.roomId), {
    status: 'ended',
    answerLocked: true,
    answerRevealed: true,
    explanationVisible: true,
    endedAt: serverTimestamp(),
  });
  await updateDoc(doc(db, 'roomCodes', room.roomCode), { status: 'ended' });

  return {
    ...baseResult,
    userId: room.hostId,
    role: 'host',
    endedAt: null,
  };
}

// ---------------------------------------------------------------------------
// LIFELINES (Host-controlled only — uses private answerKeys directly)
// ---------------------------------------------------------------------------

/** HOST ONLY: Directly activate a lifeline for the current question */
export async function activateLifeline(
  room: Room,
  type: LifelineType
): Promise<void> {
  const db = requireDb();
  if (!room.lifelinesEnabled || room.strictMode) {
    throw new Error('Lifelines are disabled for this room.');
  }
  const questionId = room.currentQuestionId;
  if (!questionId) {
    throw new Error('No active question to apply a lifeline to.');
  }
  if (room.answerRevealed) {
    throw new Error('Cannot activate a lifeline after the answer has been revealed.');
  }

  const key = await getRoomAnswerKey(room.roomId, questionId);
  const question = await getRoomQuestion(room.roomId, questionId);
  if (!key || !question) {
    throw new Error('Question or answer key not found.');
  }

  const nextLifelines: RoomLifelines = { ...room.lifelines };

  if (type === 'fiftyFifty') {
    if (room.lifelines.fiftyFiftyUsedCount >= room.lifelines.fiftyFiftyLimit) {
      throw new Error('No 50:50 uses remaining for this quiz.');
    }
    if (room.lifelines.fiftyFiftyQuestionId === questionId) {
      throw new Error('50:50 is already active on this question.');
    }
    const nextCount = room.lifelines.fiftyFiftyUsedCount + 1;
    nextLifelines.fiftyFiftyUsedCount = nextCount;
    nextLifelines.fiftyFiftyUsed = nextCount >= room.lifelines.fiftyFiftyLimit;
    nextLifelines.fiftyFiftyQuestionId = questionId;
    nextLifelines.fiftyFiftyEliminated = pickFiftyFiftyEliminations(key.correctOption);
  } else if (type === 'audiencePoll') {
    if (room.lifelines.audiencePollUsedCount >= room.lifelines.audiencePollLimit) {
      throw new Error('No Audience Poll uses remaining for this quiz.');
    }
    if (room.lifelines.audiencePollQuestionId === questionId) {
      throw new Error('Audience Poll is already active on this question.');
    }
    const eliminatedForQ =
      room.lifelines.fiftyFiftyQuestionId === questionId
        ? room.lifelines.fiftyFiftyEliminated
        : [];
    const nextCount = room.lifelines.audiencePollUsedCount + 1;
    nextLifelines.audiencePollUsedCount = nextCount;
    nextLifelines.audiencePollUsed = nextCount >= room.lifelines.audiencePollLimit;
    nextLifelines.audiencePollQuestionId = questionId;
    nextLifelines.audiencePollData = generateSimulatedAudiencePoll(
      key.correctOption,
      eliminatedForQ
    );
  } else if (type === 'expertHint') {
    if (room.lifelines.expertHintUsedCount >= room.lifelines.expertHintLimit) {
      throw new Error('No Expert Hint uses remaining for this quiz.');
    }
    if (room.lifelines.expertHintQuestionId === questionId) {
      throw new Error('Expert Hint is already active on this question.');
    }
    const nextCount = room.lifelines.expertHintUsedCount + 1;
    nextLifelines.expertHintUsedCount = nextCount;
    nextLifelines.expertHintUsed = nextCount >= room.lifelines.expertHintLimit;
    nextLifelines.expertHintQuestionId = questionId;
    nextLifelines.expertHintText =
      key.hint.trim() ||
      generateFallbackHint(key.correctOption, question.options, key.explanation);
  }

  await updateDoc(doc(db, 'rooms', room.roomId), { lifelines: nextLifelines });
}

// ---------------------------------------------------------------------------
// RESULTS & HISTORY
// ---------------------------------------------------------------------------

export function subscribeToRoomResults(
  roomId: string,
  userId: string,
  onData: (result: QuizResult | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const db = requireDb();
  return onSnapshot(
    doc(db, 'rooms', roomId, 'results', userId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        roomId: String(d.roomId ?? roomId),
        quizTitle: String(d.quizTitle ?? 'Quiz'),
        userId: String(d.userId ?? userId),
        role: (d.role === 'host' ? 'host' : 'contestant') as UserRole,
        hostId: String(d.hostId ?? ''),
        hostName: String(d.hostName ?? 'Host'),
        contestantId: d.contestantId ? String(d.contestantId) : null,
        contestantName: d.contestantName ? String(d.contestantName) : null,
        totalQuestions: Number(d.totalQuestions ?? 0),
        correctAnswers: Number(d.correctAnswers ?? 0),
        incorrectAnswers: Number(d.incorrectAnswers ?? 0),
        unansweredQuestions: Number(d.unansweredQuestions ?? 0),
        accuracy: Number(d.accuracy ?? 0),
        virtualPrize: Number(d.virtualPrize ?? 0),
        durationSeconds: Number(d.durationSeconds ?? 0),
        endedAt: (d.endedAt as Timestamp) ?? null,
      });
    },
    (err) => onError?.(err)
  );
}

export async function getRoomResults(roomId: string, userId: string): Promise<QuizResult | null> {
  const db = requireDb();
  const snap = await getDoc(doc(db, 'rooms', roomId, 'results', userId));
  if (!snap.exists()) return null;
  const d = snap.data();
  return {
    roomId: String(d.roomId ?? roomId),
    quizTitle: String(d.quizTitle ?? 'Quiz'),
    userId: String(d.userId ?? userId),
    role: (d.role === 'host' ? 'host' : 'contestant') as UserRole,
    hostId: String(d.hostId ?? ''),
    hostName: String(d.hostName ?? 'Host'),
    contestantId: d.contestantId ? String(d.contestantId) : null,
    contestantName: d.contestantName ? String(d.contestantName) : null,
    totalQuestions: Number(d.totalQuestions ?? 0),
    correctAnswers: Number(d.correctAnswers ?? 0),
    incorrectAnswers: Number(d.incorrectAnswers ?? 0),
    unansweredQuestions: Number(d.unansweredQuestions ?? 0),
    accuracy: Number(d.accuracy ?? 0),
    virtualPrize: Number(d.virtualPrize ?? 0),
    durationSeconds: Number(d.durationSeconds ?? 0),
    endedAt: (d.endedAt as Timestamp) ?? null,
  };
}

export function subscribeToUserHistory(
  userId: string,
  onData: (entries: HistoryEntry[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const db = requireDb();
  const q = query(
    collection(db, 'history', userId, 'rooms'),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          roomId: String(d.roomId ?? docSnap.id),
          roomCode: String(d.roomCode ?? ''),
          quizTitle: String(d.quizTitle ?? 'Quiz'),
          role: (d.role === 'host' ? 'host' : 'contestant') as UserRole,
          hostId: String(d.hostId ?? ''),
          hostName: String(d.hostName ?? 'Host'),
          contestantId: d.contestantId ? String(d.contestantId) : null,
          contestantName: d.contestantName ? String(d.contestantName) : null,
          totalQuestions: Number(d.totalQuestions ?? 0),
          correctAnswers: Number(d.correctAnswers ?? 0),
          incorrectAnswers: Number(d.incorrectAnswers ?? 0),
          unansweredQuestions: Number(d.unansweredQuestions ?? 0),
          accuracy: Number(d.accuracy ?? 0),
          virtualPrize: Number(d.virtualPrize ?? 0),
          status: (d.status as Room['status']) ?? 'waiting',
          createdAt: (d.createdAt as Timestamp) ?? null,
          endedAt: (d.endedAt as Timestamp) ?? null,
        };
      });
      onData(items);
    },
    (err) => onError?.(err)
  );
}

function mapRoomDoc(id: string, data: Record<string, unknown>): Room {
  const ll = (data.lifelines as Record<string, unknown>) || {};
  return {
    roomId: id,
    roomCode: String(data.roomCode ?? ''),
    quizId: String(data.quizId ?? ''),
    quizTitle: String(data.quizTitle ?? 'Untitled Quiz'),
    hostId: String(data.hostId ?? ''),
    hostName: String(data.hostName ?? 'Host'),
    contestantId: data.contestantId ? String(data.contestantId) : null,
    designatedContestantEmail: data.designatedContestantEmail
      ? String(data.designatedContestantEmail)
      : null,
    contestantName: data.contestantName ? String(data.contestantName) : null,
    contestantReady: Boolean(data.contestantReady ?? false),
    totalQuestions: Number(data.totalQuestions ?? 0),
    currentQuestionId: data.currentQuestionId ? String(data.currentQuestionId) : null,
    currentQuestionNumber: Number(data.currentQuestionNumber ?? 0),
    currentQuestionOrder: Number(data.currentQuestionOrder ?? -1),
    questionOrderIds: Array.isArray(data.questionOrderIds)
      ? data.questionOrderIds.map(String)
      : [],
    skippedQuestionIds: Array.isArray(data.skippedQuestionIds)
      ? data.skippedQuestionIds.map(String)
      : [],
    status: (data.status as Room['status']) ?? 'waiting',
    questionVisible: Boolean(data.questionVisible ?? false),
    answerLocked: Boolean(data.answerLocked ?? false),
    answerRevealed: Boolean(data.answerRevealed ?? false),
    explanationVisible: Boolean(data.explanationVisible ?? false),
    lifelinesEnabled: Boolean(data.lifelinesEnabled ?? true),
    strictMode: Boolean(data.strictMode ?? false),
    prizeLadder: Array.isArray(data.prizeLadder) ? (data.prizeLadder as PrizeStep[]) : [],
    lifelines: {
      fiftyFiftyUsed: Boolean(ll.fiftyFiftyUsed ?? false),
      fiftyFiftyLimit:
        typeof ll.fiftyFiftyLimit === 'number'
          ? Math.max(0, Math.min(50, Math.floor(ll.fiftyFiftyLimit)))
          : 1,
      fiftyFiftyUsedCount:
        typeof ll.fiftyFiftyUsedCount === 'number'
          ? Math.max(0, Math.floor(ll.fiftyFiftyUsedCount))
          : ll.fiftyFiftyUsed
          ? 1
          : 0,
      fiftyFiftyQuestionId: ll.fiftyFiftyQuestionId ? String(ll.fiftyFiftyQuestionId) : null,
      fiftyFiftyEliminated: Array.isArray(ll.fiftyFiftyEliminated)
        ? (ll.fiftyFiftyEliminated as OptionKey[])
        : [],
      audiencePollUsed: Boolean(ll.audiencePollUsed ?? false),
      audiencePollLimit:
        typeof ll.audiencePollLimit === 'number'
          ? Math.max(0, Math.min(50, Math.floor(ll.audiencePollLimit)))
          : 1,
      audiencePollUsedCount:
        typeof ll.audiencePollUsedCount === 'number'
          ? Math.max(0, Math.floor(ll.audiencePollUsedCount))
          : ll.audiencePollUsed
          ? 1
          : 0,
      audiencePollQuestionId: ll.audiencePollQuestionId
        ? String(ll.audiencePollQuestionId)
        : null,
      audiencePollData: (ll.audiencePollData as AudiencePollDistribution | null) ?? null,
      expertHintUsed: Boolean(ll.expertHintUsed ?? false),
      expertHintLimit:
        typeof ll.expertHintLimit === 'number'
          ? Math.max(0, Math.min(50, Math.floor(ll.expertHintLimit)))
          : 1,
      expertHintUsedCount:
        typeof ll.expertHintUsedCount === 'number'
          ? Math.max(0, Math.floor(ll.expertHintUsedCount))
          : ll.expertHintUsed
          ? 1
          : 0,
      expertHintQuestionId: ll.expertHintQuestionId ? String(ll.expertHintQuestionId) : null,
      expertHintText: ll.expertHintText ? String(ll.expertHintText) : null,
    },
    createdAt: (data.createdAt as Timestamp) ?? null,
    startedAt: (data.startedAt as Timestamp) ?? null,
    endedAt: (data.endedAt as Timestamp) ?? null,
  };
}
