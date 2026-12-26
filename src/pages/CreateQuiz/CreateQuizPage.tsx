import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  FileText,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Eye,
  Save,
  Send,
  ArrowLeft,
  Shield,
  Sliders,
} from 'lucide-react';
import { AppShell } from '../../components/common/AppShell';
import { PrizeLadderEditor } from '../../components/quiz/PrizeLadderEditor';
import { LifelineLimitsEditor } from '../../components/quiz/LifelineLimitsEditor';
import { FormattedQuestionText } from '../../components/quiz/FormattedQuestionText';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getQuizById, getQuizQuestions, saveQuiz } from '../../services/quizService';
import {
  DEFAULT_LIFELINE_LIMITS,
  OPTION_KEYS,
  type LifelineLimits,
  type OptionKey,
  type ParseIssue,
  type PrizeStep,
  type QuizQuestionDraft,
} from '../../types';
import {
  parseQuestionBooklet,
  SAMPLE_BOOKLET_PLACEHOLDER,
  validateQuestionDrafts,
} from '../../utils/questionParser';
import { generatePrizeLadder } from '../../utils/scoring';
import { getFirebaseErrorMessage } from '../../utils/validation';

type Step = 'import' | 'review' | 'settings';

export const CreateQuizPage: React.FC = () => {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editQuizId = searchParams.get('edit');

  const [step, setStep] = useState<Step>('import');
  const [loadingExisting, setLoadingExisting] = useState<boolean>(Boolean(editQuizId));

  // Metadata
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [lifelinesEnabled, setLifelinesEnabled] = useState(true);
  const [strictMode, setStrictMode] = useState(false);
  const [lifelineLimits, setLifelineLimits] = useState<LifelineLimits>({
    ...DEFAULT_LIFELINE_LIMITS,
  });

  // Booklet paste
  const [rawBooklet, setRawBooklet] = useState('');
  const [parseIssues, setParseIssues] = useState<ParseIssue[]>([]);
  const [questions, setQuestions] = useState<QuizQuestionDraft[]>([]);
  const [prizeLadder, setPrizeLadder] = useState<PrizeStep[]>([]);
  const [previewQuestion, setPreviewQuestion] = useState<QuizQuestionDraft | null>(null);
  const [searchFilter, setSearchFilter] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editQuizId || !user) return;
    let mounted = true;
    setLoadingExisting(true);
    Promise.all([getQuizById(editQuizId), getQuizQuestions(editQuizId)])
      .then(([quiz, qs]) => {
        if (!mounted || !quiz) return;
        if (quiz.hostId !== user.uid) {
          showToast('Only the quiz owner can edit this quiz.', 'error');
          navigate('/');
          return;
        }
        setTitle(quiz.title);
        setDescription(quiz.description);
        setLifelinesEnabled(quiz.lifelinesEnabled);
        setStrictMode(quiz.strictMode);
        setLifelineLimits(quiz.lifelineLimits ?? { ...DEFAULT_LIFELINE_LIMITS });
        setPrizeLadder(quiz.prizeLadder);
        setQuestions(
          qs.map((q) => ({
            id: q.id,
            questionNumber: q.questionNumber,
            questionText: q.questionText,
            options: q.options,
            correctOption: q.correctOption,
            explanation: q.explanation,
            hint: q.hint,
            order: q.order,
          }))
        );
        setStep('review');
      })
      .catch((err) => {
        showToast(getFirebaseErrorMessage(err), 'error');
      })
      .finally(() => {
        if (mounted) setLoadingExisting(false);
      });
    return () => {
      mounted = false;
    };
  }, [editQuizId, user, navigate, showToast]);

  const handleParse = () => {
    const result = parseQuestionBooklet(rawBooklet);
    setParseIssues(result.issues);
    if (result.questions.length === 0) {
      showToast('No questions detected. Check the booklet format.', 'warning');
      return;
    }
    setQuestions(result.questions);
    setPrizeLadder(generatePrizeLadder(result.questions.length));
    const errCount = result.issues.filter((i) => i.severity === 'error').length;
    if (errCount > 0) {
      showToast(
        `Parsed ${result.questions.length} question(s) with ${errCount} error(s) to fix.`,
        'warning'
      );
    } else {
      showToast(`Parsed ${result.questions.length} question(s) cleanly!`, 'success');
    }
    setStep('review');
  };

  const handleAddEmptyQuestion = () => {
    const nextNum =
      questions.length > 0 ? Math.max(...questions.map((q) => q.questionNumber)) + 1 : 1;
    const newQ: QuizQuestionDraft = {
      id: `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      questionNumber: nextNum,
      questionText: '',
      options: { A: '', B: '', C: '', D: '' },
      correctOption: '',
      explanation: '',
      hint: '',
      order: questions.length,
    };
    const next = [...questions, newQ];
    setQuestions(next);
    setPrizeLadder(generatePrizeLadder(next.length));
    setStep('review');
  };

  const updateQuestion = (id: string, patch: Partial<QuizQuestionDraft>) => {
    setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  };

  const updateOption = (id: string, key: OptionKey, val: string) => {
    setQuestions((prev) =>
      prev.map((q) => (q.id === id ? { ...q, options: { ...q.options, [key]: val } } : q))
    );
  };

  const deleteQuestion = (id: string) => {
    setQuestions((prev) => {
      const next = prev.filter((q) => q.id !== id).map((q, i) => ({ ...q, order: i }));
      setPrizeLadder(generatePrizeLadder(Math.max(1, next.length)));
      return next;
    });
  };

  const moveQuestion = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= questions.length) return;
    setQuestions((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[target];
      copy[target] = temp;
      return copy.map((q, i) => ({ ...q, order: i }));
    });
  };

  const renumberSequentially = () => {
    setQuestions((prev) =>
      prev.map((q, idx) => ({ ...q, questionNumber: idx + 1, order: idx }))
    );
    showToast('Questions renumbered sequentially (1…' + questions.length + ').', 'info');
  };

  const liveValidationIssues = useMemo(() => validateQuestionDrafts(questions), [questions]);
  const errorIssues = liveValidationIssues.filter((i) => i.severity === 'error');
  const warningIssues = liveValidationIssues.filter((i) => i.severity === 'warning');

  const filteredQuestions = useMemo(() => {
    const term = searchFilter.trim().toLowerCase();
    if (!term) return questions;
    return questions.filter(
      (q) =>
        String(q.questionNumber).includes(term) ||
        q.questionText.toLowerCase().includes(term) ||
        q.options.A.toLowerCase().includes(term) ||
        q.options.B.toLowerCase().includes(term) ||
        q.options.C.toLowerCase().includes(term) ||
        q.options.D.toLowerCase().includes(term)
    );
  }, [questions, searchFilter]);

  const handleSave = async (status: 'draft' | 'published') => {
    if (!user || !profile) return;
    if (!title.trim()) {
      showToast('Please enter a quiz title.', 'warning');
      return;
    }

    if (status === 'published') {
      if (questions.length === 0) {
        showToast('Add at least one question before publishing.', 'error');
        return;
      }
      if (errorIssues.length > 0) {
        showToast(
          `Fix ${errorIssues.length} validation error(s) before publishing.`,
          'error'
        );
        setStep('review');
        return;
      }
    }

    setSaving(true);
    try {
      await saveQuiz({
        quizId: editQuizId || undefined,
        hostId: user.uid,
        hostName: profile.displayName,
        title,
        description,
        status,
        lifelinesEnabled: strictMode ? false : lifelinesEnabled,
        strictMode,
        lifelineLimits,
        prizeLadder:
          prizeLadder.length === questions.length
            ? prizeLadder
            : generatePrizeLadder(Math.max(1, questions.length)),
        questions,
      });
      showToast(
        status === 'published'
          ? 'Quiz published! Create a private room from your Dashboard.'
          : 'Quiz saved as draft.',
        'success'
      );
      navigate('/');
    } catch (err) {
      showToast(getFirebaseErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loadingExisting) {
    return (
      <AppShell>
        <div className="qb-card rounded-2xl p-10 text-center text-slate-300">
          Loading quiz editor…
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      {/* Top Bar */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
          </button>
          <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
            {editQuizId ? 'Edit Quiz' : 'Create Quiz & Import Booklet'}
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Paste 20, 50, 100, 200, 500+ questions at once, review every item, then publish.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleSave('draft')}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-400/35 bg-blue-500/15 px-4 py-2.5 text-xs font-bold text-blue-100 hover:bg-blue-500/25 disabled:opacity-50"
          >
            <Save className="h-4 w-4" /> Save Draft
          </button>
          <button
            type="button"
            onClick={() => void handleSave('published')}
            disabled={saving}
            className="qb-btn-gold inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold"
          >
            <Send className="h-4 w-4" /> {saving ? 'Publishing…' : 'Publish Quiz'}
          </button>
        </div>
      </div>

      {/* Quiz Metadata Bar */}
      <div className="qb-card mb-6 grid gap-4 rounded-2xl p-5 md:grid-cols-2">
        <div>
          <label htmlFor="quiz-title" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-amber-200/90">
            Quiz Title *
          </label>
          <input
            id="quiz-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={140}
            placeholder="e.g. Ancient History Championship"
            className="w-full rounded-xl border border-blue-400/30 bg-[#060f2b] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/25"
          />
        </div>
        <div>
          <label htmlFor="quiz-desc" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-amber-200/90">
            Description (Optional)
          </label>
          <input
            id="quiz-desc"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={300}
            placeholder="Short note about topics or difficulty"
            className="w-full rounded-xl border border-blue-400/30 bg-[#060f2b] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/25"
          />
        </div>
      </div>

      {/* Stepper Tabs */}
      <div className="mb-6 flex flex-wrap gap-2" role="tablist" aria-label="Quiz creation steps">
        {[
          { id: 'import' as Step, label: '1. Paste Booklet', Icon: FileText },
          {
            id: 'review' as Step,
            label: `2. Review & Edit (${questions.length})`,
            Icon: CheckCircle2,
          },
          { id: 'settings' as Step, label: '3. Prize Ladder & Rules', Icon: Sliders },
        ].map((tab) => {
          const active = step === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStep(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                active
                  ? 'border-amber-400/70 bg-amber-500/20 text-amber-200 shadow-lg shadow-amber-900/20'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <tab.Icon className="h-4 w-4" aria-hidden="true" />
              {tab.label}
              {tab.id === 'review' && errorIssues.length > 0 && (
                <span className="rounded-full bg-red-500/25 px-1.5 py-0.5 text-[10px] font-bold text-red-200">
                  {errorIssues.length} err
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* STEP 1: PASTE BOOKLET */}
      {step === 'import' && (
        <section className="qb-card rounded-2xl p-5 sm:p-6 animate-qb-enter">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-white">Paste Full Question Booklet</h2>
              <p className="text-xs text-slate-300">
                Supports numbered questions, A–D options, <code className="text-amber-200">Answer: B</code>, optional <code className="text-amber-200">Explanation:</code> and <code className="text-amber-200">Hint:</code>. Missing answers are flagged, never invented.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRawBooklet(SAMPLE_BOOKLET_PLACEHOLDER)}
              className="rounded-lg border border-blue-400/35 bg-blue-500/15 px-3 py-1.5 text-xs font-semibold text-blue-100 hover:bg-blue-500/25"
            >
              Insert Format Example
            </button>
          </div>

          <textarea
            value={rawBooklet}
            onChange={(e) => setRawBooklet(e.target.value)}
            placeholder={SAMPLE_BOOKLET_PLACEHOLDER}
            rows={16}
            aria-label="Paste question booklet text"
            className="qb-scroll w-full rounded-2xl border border-blue-400/30 bg-[#040a1d] p-4 font-mono text-sm leading-relaxed text-slate-100 placeholder-slate-500 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/25"
          />

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleAddEmptyQuestion}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-500/40 bg-white/5 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-white/10"
            >
              <Plus className="h-4 w-4" /> Add Question Manually
            </button>

            <button
              type="button"
              onClick={handleParse}
              disabled={!rawBooklet.trim()}
              className="qb-btn-gold inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold"
            >
              <Sparkles className="h-4 w-4" /> Parse Booklet &amp; Review
            </button>
          </div>

          {parseIssues.length > 0 && questions.length === 0 && (
            <div className="mt-4 space-y-2 rounded-xl border border-red-400/35 bg-red-500/10 p-4 text-sm text-red-100">
              {parseIssues.map((iss) => (
                <div key={iss.id} className="flex items-start gap-2">
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                  <span>{iss.message}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* STEP 2: REVIEW & EDIT */}
      {step === 'review' && (
        <section className="space-y-4 animate-qb-enter">
          {/* Validation Summary */}
          {(errorIssues.length > 0 || warningIssues.length > 0) && (
            <div className="qb-card rounded-2xl border-amber-400/40 p-4">
              <div className="flex flex-wrap items-center gap-3 text-sm font-bold">
                {errorIssues.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-red-300">
                    <XCircle className="h-4 w-4" /> {errorIssues.length} error(s) — must fix before publishing
                  </span>
                )}
                {warningIssues.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-amber-300">
                    <AlertTriangle className="h-4 w-4" /> {warningIssues.length} warning(s)
                  </span>
                )}
              </div>
              <ul className="mt-2 max-h-36 overflow-y-auto space-y-1 text-xs text-slate-200 qb-scroll">
                {[...errorIssues, ...warningIssues].slice(0, 20).map((iss) => (
                  <li key={iss.id} className={iss.severity === 'error' ? 'text-red-200' : 'text-amber-200'}>
                    &bull; {iss.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Review toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="search"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder={`Search ${questions.length} question(s)…`}
              className="w-full max-w-xs rounded-xl border border-blue-400/30 bg-[#060f2b] px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-400"
            />
            <div className="flex flex-wrap gap-2">
              {questions.length > 1 && (
                <button
                  type="button"
                  onClick={renumberSequentially}
                  className="rounded-xl border border-slate-500/40 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
                >
                  Renumber 1…{questions.length}
                </button>
              )}
              <button
                type="button"
                onClick={handleAddEmptyQuestion}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
              >
                <Plus className="h-4 w-4" /> Add Question
              </button>
            </div>
          </div>

          {filteredQuestions.length === 0 ? (
            <div className="qb-card rounded-2xl p-8 text-center text-sm text-slate-300">
              No questions to review yet. Paste a booklet or click &ldquo;Add Question&rdquo;.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredQuestions.map((q) => {
                const actualIdx = questions.findIndex((item) => item.id === q.id);
                const missingAnswer = !q.correctOption;
                const missingOpts = OPTION_KEYS.some((k) => !q.options[k].trim());
                const hasError = !q.questionText.trim() || missingAnswer || missingOpts;

                return (
                  <article
                    key={q.id}
                    className={`qb-card rounded-2xl p-4 sm:p-5 ${
                      hasError ? 'border-red-400/60' : 'border-amber-400/25'
                    }`}
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <label className="text-xs font-semibold text-slate-400" htmlFor={`qnum-${q.id}`}>
                          #
                        </label>
                        <input
                          id={`qnum-${q.id}`}
                          type="number"
                          min={1}
                          value={q.questionNumber}
                          onChange={(e) =>
                            updateQuestion(q.id, {
                              questionNumber: Math.max(1, parseInt(e.target.value, 10) || 1),
                            })
                          }
                          className="w-16 rounded-lg border border-blue-400/30 bg-[#050b20] px-2 py-1 text-center text-xs font-bold text-amber-200 outline-none focus:border-amber-400"
                        />
                        {hasError ? (
                          <span className="rounded-full bg-red-500/20 px-2.5 py-0.5 text-[11px] font-bold text-red-200">
                            Needs Attention
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                            Valid
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPreviewQuestion(q)}
                          title="Preview question"
                          className="rounded-lg border border-blue-400/30 bg-blue-500/10 p-1.5 text-blue-200 hover:bg-blue-500/25"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveQuestion(actualIdx, -1)}
                          disabled={actualIdx === 0}
                          title="Move up"
                          className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/15 disabled:opacity-30"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveQuestion(actualIdx, 1)}
                          disabled={actualIdx === questions.length - 1}
                          title="Move down"
                          className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/15 disabled:opacity-30"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteQuestion(q.id)}
                          title="Delete question"
                          className="rounded-lg border border-red-400/30 bg-red-500/10 p-1.5 text-red-300 hover:bg-red-500/25"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <textarea
                      value={q.questionText}
                      onChange={(e) => updateQuestion(q.id, { questionText: e.target.value })}
                      rows={q.questionText.includes('\n') ? 4 : 2}
                      placeholder="Question text…"
                      aria-label={`Question ${q.questionNumber} text`}
                      className="w-full rounded-xl border border-blue-400/25 bg-[#050b20] px-3.5 py-2.5 text-sm font-medium text-white placeholder-slate-500 outline-none focus:border-amber-400"
                    />

                    <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                      {OPTION_KEYS.map((key) => {
                        const isCorrect = q.correctOption === key;
                        return (
                          <div
                            key={key}
                            className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 ${
                              isCorrect
                                ? 'border-emerald-400/60 bg-emerald-500/12'
                                : 'border-blue-400/20 bg-[#050b20]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => updateQuestion(q.id, { correctOption: key })}
                              title={`Mark option ${key} as correct answer`}
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold transition ${
                                isCorrect
                                  ? 'bg-emerald-500 text-[#050b20]'
                                  : 'bg-white/10 text-amber-200 hover:bg-amber-400/25'
                              }`}
                            >
                              {key}
                            </button>
                            <input
                              type="text"
                              value={q.options[key]}
                              onChange={(e) => updateOption(q.id, key, e.target.value)}
                              placeholder={`Option ${key}`}
                              aria-label={`Question ${q.questionNumber} option ${key}`}
                              className="w-full bg-transparent text-sm text-white placeholder-slate-500 outline-none"
                            />
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-3 grid gap-2.5 md:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-400">
                          Correct Answer *
                        </label>
                        <select
                          value={q.correctOption}
                          onChange={(e) =>
                            updateQuestion(q.id, {
                              correctOption: e.target.value as OptionKey | '',
                            })
                          }
                          aria-label={`Question ${q.questionNumber} correct answer`}
                          className={`w-full rounded-xl border bg-[#050b20] px-3 py-2 text-sm font-semibold outline-none ${
                            missingAnswer
                              ? 'border-red-400/60 text-red-200'
                              : 'border-emerald-400/40 text-emerald-200'
                          }`}
                        >
                          <option value="">-- Select --</option>
                          {OPTION_KEYS.map((k) => (
                            <option key={k} value={k}>
                              Option {k}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-400">
                          Explanation
                        </label>
                        <input
                          type="text"
                          value={q.explanation}
                          onChange={(e) => updateQuestion(q.id, { explanation: e.target.value })}
                          placeholder="Shown only after Host reveals explanation"
                          className="w-full rounded-xl border border-blue-400/20 bg-[#050b20] px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-400"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-400">
                          Expert Hint (Optional)
                        </label>
                        <input
                          type="text"
                          value={q.hint}
                          onChange={(e) => updateQuestion(q.id, { hint: e.target.value })}
                          placeholder="Custom clue for Expert Hint lifeline"
                          className="w-full rounded-xl border border-blue-400/20 bg-[#050b20] px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-400"
                        />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* STEP 3: PRIZE LADDER & LIFELINE SETTINGS */}
      {step === 'settings' && (
        <section className="space-y-5 animate-qb-enter">
          <div className="qb-card rounded-2xl p-5 space-y-4">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white">
              <Shield className="h-5 w-5 text-amber-300" />
              Lifelines &amp; Examination Mode
            </h2>

            <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-white/10 bg-[#060f2b]/70 p-4">
              <div>
                <span className="block text-sm font-bold text-white">Enable Lifelines</span>
                <span className="text-xs text-slate-300">
                  Allow the Host to activate 50:50, Simulated Audience Poll, and Expert Hint during the quiz.
                </span>
              </div>
              <input
                type="checkbox"
                checked={lifelinesEnabled && !strictMode}
                disabled={strictMode}
                onChange={(e) => setLifelinesEnabled(e.target.checked)}
                className="mt-1 h-5 w-5 accent-amber-400"
              />
            </label>

            <LifelineLimitsEditor
              limits={lifelineLimits}
              disabled={strictMode || !lifelinesEnabled}
              onChange={setLifelineLimits}
            />

            <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-rose-400/25 bg-rose-500/5 p-4">
              <div>
                <span className="block text-sm font-bold text-rose-200">
                  Strict Examination Mode
                </span>
                <span className="text-xs text-slate-300">
                  Disables all lifelines for a pure exam-style challenge.
                </span>
              </div>
              <input
                type="checkbox"
                checked={strictMode}
                onChange={(e) => {
                  setStrictMode(e.target.checked);
                  if (e.target.checked) setLifelinesEnabled(false);
                }}
                className="mt-1 h-5 w-5 accent-rose-400"
              />
            </label>
          </div>

          <PrizeLadderEditor
            totalQuestions={Math.max(1, questions.length)}
            ladder={prizeLadder}
            onChange={setPrizeLadder}
          />
        </section>
      )}

      {/* Preview Question Modal */}
      {previewQuestion && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewQuestion(null)}
        >
          <div
            className="qb-card w-full max-w-2xl rounded-3xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-200">
                Preview &bull; Question {previewQuestion.questionNumber}
              </span>
              <button
                type="button"
                onClick={() => setPreviewQuestion(null)}
                className="rounded-lg bg-white/10 px-3 py-1 text-xs font-semibold text-white hover:bg-white/20"
              >
                Close
              </button>
            </div>
            <div className="rounded-2xl border border-amber-400/35 bg-[#08153d] p-5">
              <FormattedQuestionText text={previewQuestion.questionText || '(Empty question text)'} />
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {OPTION_KEYS.map((k) => (
                <div
                  key={k}
                  className="qb-option-btn"
                  data-state={previewQuestion.correctOption === k ? 'correct' : undefined}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400/20 text-sm font-extrabold text-amber-300">
                    {k}
                  </span>
                  <span className="text-sm font-semibold">{previewQuestion.options[k] || '—'}</span>
                </div>
              ))}
            </div>
            {previewQuestion.explanation && (
              <p className="mt-4 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs text-emerald-100">
                <strong>Explanation:</strong> {previewQuestion.explanation}
              </p>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
};
