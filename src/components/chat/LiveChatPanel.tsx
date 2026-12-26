import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MessageSquare,
  Send,
  Reply,
  X,
  Smile,
  Filter,
  ArrowDown,
  Crown,
  User,
} from 'lucide-react';
import {
  QUICK_CHAT_MESSAGES,
  QUICK_EMOJIS,
  sendChatMessage,
  subscribeToChat,
} from '../../services/chatService';
import { ConnectionBadge } from '../common/ConnectionBadge';
import { useConnectionStatus, useSound } from '../../hooks/useAppHooks';
import { useToast } from '../../context/ToastContext';
import type { ChatMessage, UserRole } from '../../types';
import { formatRelativeTime, getFirebaseErrorMessage } from '../../utils/validation';

interface LiveChatPanelProps {
  roomId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  currentQuestionId: string | null;
  currentQuestionNumber: number | null;
  /** Optional class override for height/flex container */
  className?: string;
}

export const LiveChatPanel: React.FC<LiveChatPanelProps> = ({
  roomId,
  userId,
  userName,
  userRole,
  currentQuestionId,
  currentQuestionNumber,
  className = '',
}) => {
  const { showToast } = useToast();
  const { play } = useSound();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [fromCache, setFromCache] = useState(false);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [filterCurrentQ, setFilterCurrentQ] = useState(false);
  const [questionJumpFilter, setQuestionJumpFilter] = useState<number | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isNearBottom, setIsNearBottom] = useState(true);

  const connection = useConnectionStatus(fromCache);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const prevCountRef = useRef(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeToChat(
      roomId,
      { maxMessages: 200 },
      (items, cached) => {
        setFromCache(cached);
        setLoading(false);

        const prevLen = prevCountRef.current;
        if (items.length > prevLen && prevLen > 0) {
          const newest = items[items.length - 1];
          if (newest.senderId !== userId) {
            play('message');
            if (!isNearBottom) {
              setUnreadCount((c) => c + (items.length - prevLen));
            }
          }
        }
        prevCountRef.current = items.length;
        setMessages(items);
      },
      (err) => {
        console.error('Chat listener error:', err);
        setLoading(false);
      }
    );

    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, userId]);

  const scrollToBottom = (smooth = true) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
    setUnreadCount(0);
    setIsNearBottom(true);
  };

  useEffect(() => {
    if (isNearBottom) {
      scrollToBottom(messages.length > 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distanceFromBottom < 80;
    setIsNearBottom(near);
    if (near) setUnreadCount(0);
  };

  const uniqueQuestionNumbers = useMemo(() => {
    const set = new Set<number>();
    messages.forEach((m) => {
      if (m.questionNumber !== null && m.questionNumber > 0) {
        set.add(m.questionNumber);
      }
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [messages]);

  const visibleMessages = useMemo(() => {
    if (questionJumpFilter !== null) {
      return messages.filter((m) => m.questionNumber === questionJumpFilter);
    }
    if (filterCurrentQ && currentQuestionId) {
      return messages.filter((m) => m.questionId === currentQuestionId);
    }
    return messages;
  }, [messages, filterCurrentQ, currentQuestionId, questionJumpFilter]);

  const handleSend = async (rawMessage: string, isQuick = false) => {
    const trimmed = rawMessage.trim();
    if (!trimmed) {
      showToast('Type a message before sending.', 'warning');
      return;
    }

    setSending(true);
    try {
      await sendChatMessage({
        roomId,
        senderId: userId,
        senderName: userName,
        senderRole: userRole,
        message: trimmed,
        questionId: currentQuestionId,
        questionNumber: currentQuestionNumber && currentQuestionNumber > 0 ? currentQuestionNumber : null,
        replyTo,
        isQuickMessage: isQuick,
      });
      if (!isQuick) setText('');
      setReplyTo(null);
      setShowEmojiPicker(false);
      scrollToBottom(true);
    } catch (err) {
      showToast(getFirebaseErrorMessage(err), 'error');
    } finally {
      setSending(false);
    }
  };

  const onFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void handleSend(text, false);
  };

  return (
    <aside
      aria-label="Live room chat"
      className={`qb-card flex flex-col overflow-hidden rounded-2xl ${className}`}
    >
      {/* Chat Header */}
      <div className="shrink-0 border-b border-amber-400/20 bg-[#050d26]/90 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <MessageSquare className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
            <h2 className="truncate text-sm font-bold text-white">Live Chat</h2>
            {unreadCount > 0 && (
              <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold text-[#050c22]">
                {unreadCount} new
              </span>
            )}
          </div>
          <ConnectionBadge status={connection} compact />
        </div>

        {/* Question filter bar */}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setFilterCurrentQ(false);
              setQuestionJumpFilter(null);
            }}
            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
              !filterCurrentQ && questionJumpFilter === null
                ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                : 'bg-white/5 text-slate-400 border border-white/10 hover:text-white'
            }`}
          >
            All ({messages.length})
          </button>

          {currentQuestionNumber && currentQuestionNumber > 0 && (
            <button
              type="button"
              onClick={() => {
                setQuestionJumpFilter(null);
                setFilterCurrentQ((prev) => !prev);
              }}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                filterCurrentQ && questionJumpFilter === null
                  ? 'bg-blue-500/25 text-blue-100 border border-blue-400/45'
                  : 'bg-white/5 text-slate-400 border border-white/10 hover:text-white'
              }`}
            >
              <Filter className="h-3 w-3" /> Q{currentQuestionNumber} Only
            </button>
          )}

          {uniqueQuestionNumbers.length > 1 && (
            <select
              aria-label="Filter chat by question number"
              value={questionJumpFilter ?? ''}
              onChange={(e) => {
                const v = e.target.value;
                setQuestionJumpFilter(v ? parseInt(v, 10) : null);
                setFilterCurrentQ(false);
              }}
              className="ml-auto rounded-md border border-white/10 bg-[#071235] px-1.5 py-0.5 text-[11px] text-slate-200 outline-none focus:border-amber-400"
            >
              <option value="">Jump Q#</option>
              {uniqueQuestionNumbers.map((num) => (
                <option key={num} value={num}>
                  Q{num}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Scrollable Messages Stream */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="qb-scroll relative flex-1 overflow-y-auto px-3 py-3 space-y-2.5 min-h-[220px]"
      >
        {loading ? (
          <p className="py-10 text-center text-xs text-slate-400">Restoring chat history…</p>
        ) : visibleMessages.length === 0 ? (
          <div className="py-10 text-center">
            <MessageSquare className="mx-auto mb-2 h-8 w-8 text-amber-300/35" />
            <p className="text-xs text-slate-400">
              {filterCurrentQ || questionJumpFilter !== null
                ? 'No messages for this question yet.'
                : 'No messages yet. Say hi or tap a quick reaction below!'}
            </p>
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const isMine = msg.senderId === userId;
            return (
              <div
                key={msg.id}
                className={`group flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div className="mb-0.5 flex items-center gap-1.5 px-1 text-[10px] text-slate-400">
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-300">
                    {msg.senderRole === 'host' ? (
                      <Crown className="h-2.5 w-2.5 text-amber-300" aria-hidden="true" />
                    ) : (
                      <User className="h-2.5 w-2.5 text-blue-300" aria-hidden="true" />
                    )}
                    {isMine ? 'You' : msg.senderName}
                  </span>
                  {msg.questionNumber !== null && msg.questionNumber > 0 && (
                    <span className="rounded bg-white/10 px-1 py-0.2 font-mono text-[9px] text-amber-200/90">
                      Q{msg.questionNumber}
                    </span>
                  )}
                  <span>{formatRelativeTime(msg.createdAt?.toDate() ?? null)}</span>
                </div>

                <div
                  className={`relative max-w-[88%] rounded-2xl px-3 py-2 text-sm leading-snug ${
                    isMine
                      ? 'rounded-tr-sm border border-amber-400/40 bg-gradient-to-br from-amber-500/25 to-amber-700/20 text-amber-50'
                      : 'rounded-tl-sm border border-blue-400/30 bg-[#0d1f52] text-slate-100'
                  }`}
                >
                  {msg.replyToMessageId && (
                    <div className="mb-1.5 rounded-lg border-l-2 border-amber-300/70 bg-black/25 px-2 py-1 text-[11px] text-slate-300">
                      <span className="font-semibold text-amber-200">
                        {msg.replyToSenderName || 'Reply'}:
                      </span>{' '}
                      <span className="line-clamp-1">{msg.replyToPreview}</span>
                    </div>
                  )}

                  <div className="flex items-start justify-between gap-2">
                    <p className="break-words">{msg.message}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setReplyTo(msg);
                        inputRef.current?.focus();
                      }}
                      title="Reply to message"
                      aria-label={`Reply to message from ${msg.senderName}`}
                      className="mt-0.5 shrink-0 rounded p-0.5 opacity-40 transition hover:bg-white/10 hover:opacity-100 group-hover:opacity-80"
                    >
                      <Reply className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}

        {!isNearBottom && unreadCount > 0 && (
          <button
            type="button"
            onClick={() => scrollToBottom(true)}
            className="sticky bottom-1 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full border border-amber-300/60 bg-amber-500 px-3 py-1 text-xs font-bold text-[#050c22] shadow-lg"
          >
            <ArrowDown className="h-3.5 w-3.5" /> {unreadCount} new
          </button>
        )}
      </div>

      {/* Quick Preset Funny Messages */}
      <div className="shrink-0 border-t border-white/10 bg-[#050b20]/80 px-2.5 py-1.5">
        <div className="qb-scroll flex gap-1.5 overflow-x-auto pb-0.5">
          {QUICK_CHAT_MESSAGES.map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={sending}
              onClick={() => void handleSend(preset, true)}
              className="shrink-0 rounded-full border border-blue-400/25 bg-blue-500/10 px-2.5 py-1 text-[11px] font-medium text-blue-100 hover:border-amber-400/45 hover:bg-amber-500/15 hover:text-amber-100 disabled:opacity-50"
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      {/* Reply Preview */}
      {replyTo && (
        <div className="shrink-0 flex items-center justify-between gap-2 border-t border-amber-400/25 bg-amber-500/10 px-3 py-1.5 text-xs">
          <div className="min-w-0 truncate text-amber-100">
            <span className="font-bold">Replying to {replyTo.senderName}:</span>{' '}
            <span className="text-slate-300">{replyTo.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setReplyTo(null)}
            aria-label="Cancel reply"
            className="rounded p-0.5 text-amber-200 hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Emoji Strip */}
      {showEmojiPicker && (
        <div className="shrink-0 flex flex-wrap gap-1 border-t border-white/10 bg-[#071235] px-3 py-2">
          {QUICK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                setText((prev) => `${prev}${emoji}`);
                inputRef.current?.focus();
              }}
              className="rounded-lg p-1.5 text-lg hover:bg-white/10"
              aria-label={`Insert emoji ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={onFormSubmit}
        className="shrink-0 flex items-center gap-2 border-t border-amber-400/20 bg-[#050d26] p-2.5"
      >
        <button
          type="button"
          onClick={() => setShowEmojiPicker((v) => !v)}
          aria-label="Toggle emoji picker"
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
            showEmojiPicker
              ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
              : 'border-white/10 bg-white/5 text-slate-300 hover:text-amber-200'
          }`}
        >
          <Smile className="h-4 w-4" />
        </button>

        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={500}
          placeholder="Message during quiz…"
          aria-label="Chat message"
          className="min-w-0 flex-1 rounded-xl border border-blue-400/25 bg-[#08153b] px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
        />

        <button
          type="submit"
          disabled={sending || !text.trim()}
          aria-label="Send message"
          className="qb-btn-gold flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </aside>
  );
};
