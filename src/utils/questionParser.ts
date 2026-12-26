import {
  OPTION_KEYS,
  type OptionKey,
  type ParseIssue,
  type ParseResult,
  type QuizQuestionDraft,
} from '../types';

function makeId(prefix = 'q'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

const QUESTION_START_RE = /^\s*(?:Q(?:uestion)?\s*)?(\d{1,5})\s*[.):\-–—]\s*(.*)$/i;
const OPTION_LINE_RE = /^\s*\(?([A-Da-d])\)?\s*[.):\-–—]\s*(.*)$/;
const ANSWER_LINE_RE = /^\s*(?:correct\s*)?(?:ans(?:wer)?|key)\s*[:=\-–—]\s*\(?([A-Da-d])\)?(?:\s|[.)]|$)/i;
const EXPLANATION_LINE_RE = /^\s*(?:exp(?:lanation)?|rationale|solution|note)\s*[:=\-–—]\s*(.*)$/i;
const HINT_LINE_RE = /^\s*(?:expert\s*)?hint\s*[:=\-–—]\s*(.*)$/i;

/**
 * Splits inline options on a single line like: "A. Iron   B. Copper   C. Gold   D. Silver"
 */
function tryExtractInlineOptions(line: string): Partial<Record<OptionKey, string>> | null {
  const inlinePattern = /(?:^|\s)\(?([A-Da-d])\)?[.)]\s+/g;
  const matches = [...line.matchAll(inlinePattern)];
  if (matches.length < 2) return null;

  const found: Partial<Record<OptionKey, string>> = {};
  for (let i = 0; i < matches.length; i++) {
    const key = matches[i][1].toUpperCase() as OptionKey;
    const start = (matches[i].index ?? 0) + matches[i][0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index ?? line.length : line.length;
    const value = line.slice(start, end).trim();
    if (value) {
      found[key] = value;
    }
  }

  return Object.keys(found).length >= 2 ? found : null;
}

/**
 * Deterministic question booklet parser.
 * Never invents missing answers or options — explicitly surfaces errors and warnings.
 * Supports 20, 50, 100, 200, 500+ pasted questions.
 */
export function parseQuestionBooklet(rawInput: string): ParseResult {
  const normalized = rawInput.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) {
    return {
      questions: [],
      issues: [
        {
          id: makeId('iss'),
          questionNumber: null,
          severity: 'error',
          message: 'No question text provided. Paste a booklet to parse.',
        },
      ],
      duplicateNumbers: [],
    };
  }

  const lines = normalized.split('\n');
  const blocks: Array<{ number: number; rawLines: string[] }> = [];
  let currentBlock: { number: number; rawLines: string[] } | null = null;
  const orphanLines: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      if (currentBlock) {
        currentBlock.rawLines.push('');
      }
      continue;
    }

    const qMatch = line.match(QUESTION_START_RE);
    const isInlineMatchListLine = /[·•|]\s*\d+\s*[.):\-–—]/.test(line);
    const blockHasOptions = currentBlock
      ? currentBlock.rawLines.filter((l) => OPTION_LINE_RE.test(l)).length >= 2
      : false;
    const blockHasAnswerOrExp = currentBlock
      ? currentBlock.rawLines.some((l) => ANSWER_LINE_RE.test(l) || EXPLANATION_LINE_RE.test(l))
      : false;
    const blockLooksLikeStructuredPrompt = currentBlock
      ? currentBlock.rawLines.some((l) => /match\b|statements?\b/i.test(l) || /[·•|]/.test(l))
      : false;

    // Avoid splitting on numbered sub-items (e.g. "1. Rock paintings · 2. Volcanic ash...")
    // or Match / "Consider the statements" rows before options/answer have appeared.
    const looksLikeNewQuestion =
      qMatch &&
      !isInlineMatchListLine &&
      (!currentBlock ||
        blockHasAnswerOrExp ||
        blockHasOptions ||
        (!blockLooksLikeStructuredPrompt &&
          parseInt(qMatch[1], 10) === currentBlock.number + 1));

    if (looksLikeNewQuestion && qMatch) {
      if (currentBlock) {
        blocks.push(currentBlock);
      }
      currentBlock = {
        number: parseInt(qMatch[1], 10),
        rawLines: [qMatch[2].trim()],
      };
    } else if (currentBlock) {
      currentBlock.rawLines.push(line);
    } else {
      orphanLines.push(trimmed);
    }
  }

  if (currentBlock) {
    blocks.push(currentBlock);
  }

  const issues: ParseIssue[] = [];
  const questions: QuizQuestionDraft[] = [];

  if (orphanLines.length > 0 && blocks.length > 0) {
    issues.push({
      id: makeId('iss'),
      questionNumber: null,
      severity: 'warning',
      message: `Ignored ${orphanLines.length} line(s) before the first numbered question.`,
      rawSnippet: orphanLines.slice(0, 2).join(' '),
    });
  }

  if (blocks.length === 0) {
    issues.push({
      id: makeId('iss'),
      questionNumber: null,
      severity: 'error',
      message: 'Could not detect numbered questions. Start each question with a number like "1. Your question text".',
      rawSnippet: normalized.slice(0, 140),
    });
    return { questions: [], issues, duplicateNumbers: [] };
  }

  const seenNumbers = new Map<number, number>();
  const duplicateNumbersSet = new Set<number>();

  blocks.forEach((block, index) => {
    const qNum = block.number;
    const count = (seenNumbers.get(qNum) ?? 0) + 1;
    seenNumbers.set(qNum, count);
    if (count > 1) {
      duplicateNumbersSet.add(qNum);
    }

    const questionTextParts: string[] = [];
    const options: { A: string; B: string; C: string; D: string } = {
      A: '',
      B: '',
      C: '',
      D: '',
    };
    let correctOption: OptionKey | '' = '';
    const explanationParts: string[] = [];
    const hintParts: string[] = [];

    type Section = 'question' | 'option' | 'answer' | 'explanation' | 'hint';
    let section: Section = 'question';
    let activeOption: OptionKey | null = null;

    for (const rawLine of block.rawLines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;

      const ansMatch = trimmed.match(ANSWER_LINE_RE);
      if (ansMatch) {
        correctOption = ansMatch[1].toUpperCase() as OptionKey;
        section = 'answer';
        activeOption = null;
        continue;
      }

      const expMatch = trimmed.match(EXPLANATION_LINE_RE);
      if (expMatch) {
        if (expMatch[1].trim()) explanationParts.push(expMatch[1].trim());
        section = 'explanation';
        activeOption = null;
        continue;
      }

      const hintMatch = trimmed.match(HINT_LINE_RE);
      if (hintMatch) {
        if (hintMatch[1].trim()) hintParts.push(hintMatch[1].trim());
        section = 'hint';
        activeOption = null;
        continue;
      }

      // Check inline multi-options first (e.g. "A. Iron  B. Copper  C. Gold  D. Silver")
      const inlineOpts = tryExtractInlineOptions(trimmed);
      if (inlineOpts && section !== 'explanation' && section !== 'hint') {
        for (const k of OPTION_KEYS) {
          if (inlineOpts[k]) {
            options[k] = inlineOpts[k]!;
          }
        }
        section = 'option';
        activeOption = null;
        continue;
      }

      const optMatch = trimmed.match(OPTION_LINE_RE);
      if (optMatch && section !== 'explanation' && section !== 'hint') {
        const key = optMatch[1].toUpperCase() as OptionKey;
        options[key] = optMatch[2].trim();
        section = 'option';
        activeOption = key;
        continue;
      }

      // Continuation lines
      if (section === 'question') {
        questionTextParts.push(trimmed);
      } else if (section === 'option' && activeOption) {
        options[activeOption] = `${options[activeOption]} ${trimmed}`.trim();
      } else if (section === 'explanation') {
        explanationParts.push(trimmed);
      } else if (section === 'hint') {
        hintParts.push(trimmed);
      } else if (section === 'answer') {
        // Sometimes text immediately after "Answer: B" is an unlabeled explanation
        if (/^[-–—:]/.test(trimmed)) {
          explanationParts.push(trimmed.replace(/^[-–—:]\s*/, ''));
          section = 'explanation';
        }
      }
    }

    // Preserve line breaks inside multi-line / Match / Assertion-Reason questions
    const questionText = questionTextParts
      .map((part) => part.replace(/[ \t]+/g, ' ').trim())
      .filter(Boolean)
      .join('\n')
      .trim();
    const explanation = explanationParts.join(' ').replace(/\s+/g, ' ').trim();
    const hint = hintParts.join(' ').replace(/\s+/g, ' ').trim();

    if (!questionText) {
      issues.push({
        id: makeId('iss'),
        questionNumber: qNum,
        severity: 'error',
        message: `Question ${qNum}: Question text is missing.`,
      });
    }

    const missingOptions = OPTION_KEYS.filter((k) => !options[k].trim());
    if (missingOptions.length > 0) {
      issues.push({
        id: makeId('iss'),
        questionNumber: qNum,
        severity: 'error',
        message: `Question ${qNum}: Missing option(s): ${missingOptions.join(', ')}.`,
      });
    }

    if (!correctOption) {
      issues.push({
        id: makeId('iss'),
        questionNumber: qNum,
        severity: 'error',
        message: `Question ${qNum}: Missing correct answer (expected "Answer: A/B/C/D"). No answer was invented.`,
      });
    }

    questions.push({
      id: makeId('q'),
      questionNumber: qNum,
      questionText,
      options: {
        A: options.A.trim(),
        B: options.B.trim(),
        C: options.C.trim(),
        D: options.D.trim(),
      },
      correctOption,
      explanation,
      hint,
      order: index,
    });
  });

  const duplicateNumbers = Array.from(duplicateNumbersSet).sort((a, b) => a - b);
  if (duplicateNumbers.length > 0) {
    issues.unshift({
      id: makeId('iss'),
      questionNumber: null,
      severity: 'warning',
      message: `Duplicate question number(s) detected: ${duplicateNumbers.join(', ')}.`,
    });
  }

  return { questions, issues, duplicateNumbers };
}

export function validateQuestionDrafts(questions: QuizQuestionDraft[]): ParseIssue[] {
  const issues: ParseIssue[] = [];
  if (questions.length === 0) {
    issues.push({
      id: makeId('iss'),
      questionNumber: null,
      severity: 'error',
      message: 'Add at least one question before publishing the quiz.',
    });
    return issues;
  }

  const seen = new Set<number>();
  const duplicates = new Set<number>();

  for (const q of questions) {
    if (seen.has(q.questionNumber)) duplicates.add(q.questionNumber);
    seen.add(q.questionNumber);

    if (!q.questionText.trim()) {
      issues.push({
        id: makeId('iss'),
        questionNumber: q.questionNumber,
        severity: 'error',
        message: `Question ${q.questionNumber}: Question text cannot be empty.`,
      });
    }

    const missing = OPTION_KEYS.filter((k) => !q.options[k].trim());
    if (missing.length > 0) {
      issues.push({
        id: makeId('iss'),
        questionNumber: q.questionNumber,
        severity: 'error',
        message: `Question ${q.questionNumber}: Option(s) ${missing.join(', ')} cannot be empty.`,
      });
    }

    if (!q.correctOption || !OPTION_KEYS.includes(q.correctOption)) {
      issues.push({
        id: makeId('iss'),
        questionNumber: q.questionNumber,
        severity: 'error',
        message: `Question ${q.questionNumber}: Select a valid correct answer (A, B, C, or D).`,
      });
    }
  }

  if (duplicates.size > 0) {
    issues.unshift({
      id: makeId('iss'),
      questionNumber: null,
      severity: 'warning',
      message: `Duplicate question number(s): ${Array.from(duplicates).sort((a, b) => a - b).join(', ')}. Consider renumbering for clarity.`,
    });
  }

  return issues;
}

export const SAMPLE_BOOKLET_PLACEHOLDER = `1. Which was the first metal used by humans?

A. Iron
B. Copper
C. Gold
D. Silver

Answer: B

Explanation: Copper was among the earliest metals used by humans.

2. Who founded the Mauryan Empire?

A. Ashoka
B. Chandragupta Maurya
C. Bindusara
D. Harsha

Answer: B

Explanation: Chandragupta Maurya established the Mauryan Empire in 322 BCE.`;
