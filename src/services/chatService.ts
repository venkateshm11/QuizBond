import {
  addDoc,
  collection,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { requireDb } from './firebase';
import type { ChatMessage, UserRole } from '../types';
import { sanitizeChatMessage } from '../utils/validation';

export interface SendMessageInput {
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  message: string;
  questionId: string | null;
  questionNumber: number | null;
  replyTo?: ChatMessage | null;
  isQuickMessage?: boolean;
}

export async function sendChatMessage(input: SendMessageInput): Promise<void> {
  const db = requireDb();
  const clean = sanitizeChatMessage(input.message);
  if (!clean) {
    throw new Error('Message cannot be empty.');
  }

  await addDoc(collection(db, 'rooms', input.roomId, 'chat'), {
    senderId: input.senderId,
    senderName: input.senderName,
    senderRole: input.senderRole,
    message: clean,
    createdAt: serverTimestamp(),
    questionId: input.questionId,
    questionNumber: input.questionNumber,
    replyToMessageId: input.replyTo?.id ?? null,
    replyToPreview: input.replyTo ? input.replyTo.message.slice(0, 80) : null,
    replyToSenderName: input.replyTo?.senderName ?? null,
    isQuickMessage: Boolean(input.isQuickMessage),
  });
}

export function subscribeToChat(
  roomId: string,
  options: {
    questionIdFilter?: string | null;
    maxMessages?: number;
  },
  onData: (messages: ChatMessage[], fromCache: boolean) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const db = requireDb();
  const col = collection(db, 'rooms', roomId, 'chat');
  const maxMsgs = options.maxMessages ?? 150;

  const q = options.questionIdFilter
    ? query(
        col,
        where('questionId', '==', options.questionIdFilter),
        orderBy('createdAt', 'asc'),
        limitToLast(maxMsgs)
      )
    : query(col, orderBy('createdAt', 'asc'), limitToLast(maxMsgs));

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const messages = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          senderId: String(d.senderId ?? ''),
          senderName: String(d.senderName ?? 'Player'),
          senderRole: (d.senderRole === 'host' ? 'host' : 'contestant') as UserRole,
          message: String(d.message ?? ''),
          createdAt: (d.createdAt as Timestamp) ?? null,
          questionId: d.questionId ? String(d.questionId) : null,
          questionNumber: typeof d.questionNumber === 'number' ? d.questionNumber : null,
          replyToMessageId: d.replyToMessageId ? String(d.replyToMessageId) : null,
          replyToPreview: d.replyToPreview ? String(d.replyToPreview) : null,
          replyToSenderName: d.replyToSenderName ? String(d.replyToSenderName) : null,
          isQuickMessage: Boolean(d.isQuickMessage ?? false),
        };
      });
      onData(messages, snap.metadata.fromCache);
    },
    (err) => onError?.(err)
  );
}

export const QUICK_CHAT_MESSAGES: readonly string[] = [
  '😂 Too easy!',
  '🤔 Think again!',
  '🔥 Interesting question!',
  '😎 I know this!',
  '👀 Waiting for your answer!',
  '❤️ Good game!',
] as const;

export const QUICK_EMOJIS: readonly string[] = [
  '😂',
  '🤔',
  '🔥',
  '😎',
  '👀',
  '❤️',
  '👏',
  '🎉',
  '😱',
  '💡',
  '🏆',
  '✨',
] as const;
