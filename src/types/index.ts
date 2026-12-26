import type { Timestamp } from 'firebase/firestore';

export type OptionKey = 'A' | 'B' | 'C' | 'D';

export const OPTION_KEYS: readonly OptionKey[] = ['A', 'B', 'C', 'D'] as const;

export type RoomStatus = 'waiting' | 'active' | 'paused' | 'ended';
export type UserRole = 'host' | 'contestant';
export type LifelineType = 'fiftyFifty' | 'audiencePoll' | 'expertHint';
export type ConnectionState = 'connected' | 'reconnecting' | 'offline';

export interface UserStats {
  quizzesHosted: number;
  quizzesParticipated: number;
  totalQuestionsAnswered: number;
  correctAnswers: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  stats: UserStats;
}

export interface QuestionOptions {
  A: string;
  B: string;
  C: string;
  D: string;
}

export interface PrizeStep {
  questionNumber: number;
  amount: number;
  isSafeLevel: boolean;
}

/** Used during authoring, parsing, review, and Host's quiz library */
export interface QuizQuestionDraft {
  id: string;
  questionNumber: number;
  questionText: string;
  options: QuestionOptions;
  correctOption: OptionKey | '';
  explanation: string;
  hint: string;
  order: number;
}

export interface LifelineLimits {
  fiftyFifty: number;
  audiencePoll: number;
  expertHint: number;
}

export const DEFAULT_LIFELINE_LIMITS: LifelineLimits = {
  fiftyFifty: 1,
  audiencePoll: 1,
  expertHint: 1,
};

export interface Quiz {
  id: string;
  hostId: string;
  hostName: string;
  title: string;
  description: string;
  totalQuestions: number;
  status: 'draft' | 'published';
  lifelinesEnabled: boolean;
  strictMode: boolean;
  lifelineLimits: LifelineLimits;
  prizeLadder: PrizeStep[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface QuizQuestion {
  id: string;
  questionNumber: number;
  questionText: string;
  options: QuestionOptions;
  correctOption: OptionKey;
  explanation: string;
  hint: string;
  order: number;
}

/** Stored in rooms/{roomId}/questions/{questionId} — safe for Contestant */
export interface RoomQuestion {
  id: string;
  questionNumber: number;
  questionText: string;
  options: QuestionOptions;
  order: number;
}

/** Stored in rooms/{roomId}/answerKeys/{questionId} — HOST ONLY */
export interface RoomAnswerKey {
  questionId: string;
  correctOption: OptionKey;
  explanation: string;
  hint: string;
}

/** Stored in rooms/{roomId}/submissions/{questionId} */
export interface AnswerSubmission {
  questionId: string;
  questionNumber: number;
  userId: string;
  selectedOption: OptionKey;
  submittedAt: Timestamp | null;
  locked: boolean;
}

/** Stored in rooms/{roomId}/revealedAnswers/{questionId} */
export interface RevealedAnswer {
  questionId: string;
  questionNumber: number;
  correctOption: OptionKey;
  explanation: string | null;
  showExplanation: boolean;
  selectedOption: OptionKey | null;
  isCorrect: boolean;
  revealedAt: Timestamp | null;
}

export interface AudiencePollDistribution {
  A: number;
  B: number;
  C: number;
  D: number;
}

export interface RoomLifelines {
  fiftyFiftyUsed: boolean;
  fiftyFiftyLimit: number;
  fiftyFiftyUsedCount: number;
  fiftyFiftyQuestionId: string | null;
  fiftyFiftyEliminated: OptionKey[];
  audiencePollUsed: boolean;
  audiencePollLimit: number;
  audiencePollUsedCount: number;
  audiencePollQuestionId: string | null;
  audiencePollData: AudiencePollDistribution | null;
  expertHintUsed: boolean;
  expertHintLimit: number;
  expertHintUsedCount: number;
  expertHintQuestionId: string | null;
  expertHintText: string | null;
}

export interface LifelineRequest {
  id: string;
  questionId: string;
  type: LifelineType;
  requestedBy: string;
  status: 'pending' | 'fulfilled' | 'rejected';
  requestedAt: Timestamp | null;
  fulfilledAt: Timestamp | null;
}

export interface Room {
  roomId: string;
  roomCode: string;
  quizId: string;
  quizTitle: string;
  hostId: string;
  hostName: string;
  contestantId: string | null;
  designatedContestantEmail: string | null;
  contestantName: string | null;
  contestantReady: boolean;
  totalQuestions: number;
  currentQuestionId: string | null;
  currentQuestionNumber: number;
  currentQuestionOrder: number;
  questionOrderIds: string[];
  skippedQuestionIds: string[];
  status: RoomStatus;
  questionVisible: boolean;
  answerLocked: boolean;
  answerRevealed: boolean;
  explanationVisible: boolean;
  lifelinesEnabled: boolean;
  strictMode: boolean;
  prizeLadder: PrizeStep[];
  lifelines: RoomLifelines;
  createdAt: Timestamp | null;
  startedAt: Timestamp | null;
  endedAt: Timestamp | null;
}

export interface RoomParticipant {
  uid: string;
  displayName: string;
  role: UserRole;
  ready: boolean;
  online: boolean;
  lastSeenAt: Timestamp | null;
  joinedAt: Timestamp | null;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  message: string;
  createdAt: Timestamp | null;
  questionId: string | null;
  questionNumber: number | null;
  replyToMessageId: string | null;
  replyToPreview: string | null;
  replyToSenderName: string | null;
  isQuickMessage: boolean;
}

export interface QuizResult {
  roomId: string;
  quizTitle: string;
  userId: string;
  role: UserRole;
  hostId: string;
  hostName: string;
  contestantId: string | null;
  contestantName: string | null;
  totalQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  unansweredQuestions: number;
  accuracy: number;
  virtualPrize: number;
  durationSeconds: number;
  endedAt: Timestamp | null;
}

export interface HistoryEntry {
  roomId: string;
  roomCode: string;
  quizTitle: string;
  role: UserRole;
  hostId: string;
  hostName: string;
  contestantId: string | null;
  contestantName: string | null;
  totalQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  unansweredQuestions: number;
  accuracy: number;
  virtualPrize: number;
  status: RoomStatus;
  createdAt: Timestamp | null;
  endedAt: Timestamp | null;
}

export interface ParseIssue {
  id: string;
  questionNumber: number | null;
  severity: 'error' | 'warning';
  message: string;
  rawSnippet?: string;
}

export interface ParseResult {
  questions: QuizQuestionDraft[];
  issues: ParseIssue[];
  duplicateNumbers: number[];
}
