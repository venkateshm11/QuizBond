import { describe, expect, it } from 'vitest';
import { parseQuestionBooklet, validateQuestionDrafts } from './questionParser';
import { parseQuestionForDisplay } from '../components/quiz/FormattedQuestionText';

describe('parseQuestionBooklet', () => {
  it('parses standard multi-question booklet with explanations', () => {
    const input = `
1. Which was the first metal used by humans?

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

Explanation: Chandragupta Maurya established the Mauryan Empire.
`;
    const result = parseQuestionBooklet(input);
    expect(result.questions).toHaveLength(2);
    expect(result.issues).toHaveLength(0);
    expect(result.questions[0].questionNumber).toBe(1);
    expect(result.questions[0].options.B).toBe('Copper');
    expect(result.questions[0].correctOption).toBe('B');
    expect(result.questions[0].explanation).toContain('Copper');
    expect(result.questions[1].questionNumber).toBe(2);
    expect(result.questions[1].options.B).toBe('Chandragupta Maurya');
  });

  it('handles inline options and messy spacing', () => {
    const input = `
10)   What is the capital of Japan?
(A) Seoul   (B) Beijing   (C) Tokyo   (D) Bangkok
Ans: C
Hint: Famous for Mount Fuji nearby.
`;
    const result = parseQuestionBooklet(input);
    expect(result.questions).toHaveLength(1);
    expect(result.issues).toHaveLength(0);
    expect(result.questions[0].questionNumber).toBe(10);
    expect(result.questions[0].options.C).toBe('Tokyo');
    expect(result.questions[0].correctOption).toBe('C');
    expect(result.questions[0].hint).toContain('Mount Fuji');
  });

  it('never invents missing answers and reports errors clearly', () => {
    const input = `
1. Which planet is closest to the Sun?
A. Venus
B. Mercury
C. Mars
D. Earth
`;
    const result = parseQuestionBooklet(input);
    expect(result.questions).toHaveLength(1);
    expect(result.questions[0].correctOption).toBe('');
    expect(result.issues.some((i) => i.severity === 'error' && i.message.includes('Missing correct answer'))).toBe(true);
  });

  it('detects missing options and duplicate question numbers', () => {
    const input = `
1. First question?
A. One
B. Two
Answer: A

1. Duplicate question?
A. Red
B. Blue
C. Green
D. Yellow
Answer: D
`;
    const result = parseQuestionBooklet(input);
    expect(result.questions).toHaveLength(2);
    expect(result.duplicateNumbers).toEqual([1]);
    expect(result.issues.some((i) => i.message.includes('Duplicate question number'))).toBe(true);
    expect(result.issues.some((i) => i.message.includes('Missing option(s): C, D'))).toBe(true);
  });

  it('scales cleanly to 500 questions', () => {
    const chunks: string[] = [];
    for (let i = 1; i <= 500; i++) {
      chunks.push(
        `${i}. Sample question number ${i}?\nA. Alpha ${i}\nB. Beta ${i}\nC. Gamma ${i}\nD. Delta ${i}\nAnswer: ${['A', 'B', 'C', 'D'][i % 4]}\nExplanation: Explanation for ${i}.`
      );
    }
    const result = parseQuestionBooklet(chunks.join('\n\n'));
    expect(result.questions).toHaveLength(500);
    expect(result.issues).toHaveLength(0);
    expect(result.questions[499].questionNumber).toBe(500);
  });

  it('parses Match-the-Following and Assertion-Reason questions with preserved line breaks', () => {
    const input = `
2. Match the Andhra sites with their features.
P. Jwalapuram · Q. Muchchatla Chintamanu Gavi · R. Ketavaram · S. Palavoy
1. Rock paintings · 2. Volcanic ash of the Toba eruption · 3. Neolithic settlement in Anantapur region · 4. Cave with Upper Palaeolithic bone tools
A. P-2, Q-4, R-1, S-3
B. P-4, Q-2, R-3, S-1
C. P-2, Q-1, R-4, S-3
D. P-3, Q-4, R-1, S-2
Answer: A
Explanation: Jwalapuram preserves Toba ash (about 74,000 years ago). Muchchatla has bone tools, Ketavaram rock art and Palavoy a Neolithic settlement.

3. Assertion (A): Many microliths are too small to have been used singly.
Reason (R): They were commonly hafted into wood or bone to make composite tools.
A. Both A and R are true, and R explains A
B. Both A and R are true, but R does not explain A
C. A is true, R is false
D. A is false, R is true
Answer: A
Explanation: Hafting turned tiny blades into arrows, sickles and harpoons, which is why such small pieces were useful.
`;
    const result = parseQuestionBooklet(input);
    expect(result.questions).toHaveLength(2);
    expect(result.issues).toHaveLength(0);

    // Match question preserves all 3 lines and does not split on "1. Rock paintings..."
    const q2 = result.questions[0];
    expect(q2.questionNumber).toBe(2);
    expect(q2.questionText.split('\n')).toHaveLength(3);
    const q2Display = parseQuestionForDisplay(q2.questionText);
    expect(q2Display.kind).toBe('match');
    if (q2Display.kind === 'match') {
      expect(q2Display.intro).toBe('Match the Andhra sites with their features.');
      expect(q2Display.leftItems).toHaveLength(4);
      expect(q2Display.rightItems).toHaveLength(4);
      expect(q2Display.leftItems[0]).toEqual({ label: 'P', text: 'Jwalapuram' });
      expect(q2Display.rightItems[1]).toEqual({ label: '2', text: 'Volcanic ash of the Toba eruption' });
    }

    // Assertion-Reason parses into structured gold/blue blocks
    const q3 = result.questions[1];
    expect(q3.questionNumber).toBe(3);
    const q3Display = parseQuestionForDisplay(q3.questionText);
    expect(q3Display.kind).toBe('statements');
    if (q3Display.kind === 'statements') {
      expect(q3Display.items).toHaveLength(2);
      expect(q3Display.items[0].label).toBe('Assertion (A)');
      expect(q3Display.items[1].label).toBe('Reason (R)');
    }
  });

  it('structures previously flattened Match and Assertion-Reason strings', () => {
    const flatMatch =
      'Match the Andhra sites with their features. P. Jwalapuram · Q. Muchchatla · R. Ketavaram · S. Palavoy 1. Rock paintings · 2. Volcanic ash · 3. Neolithic · 4. Cave';
    const m = parseQuestionForDisplay(flatMatch);
    expect(m.kind).toBe('match');

    const flatAR =
      'Assertion (A): Many microliths are too small to have been used singly. Reason (R): They were commonly hafted into wood or bone.';
    const ar = parseQuestionForDisplay(flatAR);
    expect(ar.kind).toBe('statements');
  });

  it('structures flattened numbered statements (Bhimbetka example) without breaking years', () => {
    const flatStatements =
      'Consider the statements on Bhimbetka. 1. V. S. Wakankar brought it to scholarly notice in 1957. 2. It was inscribed as a UNESCO World Heritage Site in 2003. 3. All its paintings belong to the Chalcolithic age. Which are correct?';
    const parsed = parseQuestionForDisplay(flatStatements);
    expect(parsed.kind).toBe('numbered');
    if (parsed.kind === 'numbered') {
      expect(parsed.intro).toBe('Consider the statements on Bhimbetka.');
      expect(parsed.items).toHaveLength(3);
      expect(parsed.items[0]).toEqual({
        label: '1',
        text: 'V. S. Wakankar brought it to scholarly notice in 1957.',
      });
      expect(parsed.items[1]).toEqual({
        label: '2',
        text: 'It was inscribed as a UNESCO World Heritage Site in 2003.',
      });
      expect(parsed.items[2]).toEqual({
        label: '3',
        text: 'All its paintings belong to the Chalcolithic age.',
      });
      expect(parsed.outro).toBe('Which are correct?');
    }
  });

  it('validateQuestionDrafts blocks publishing incomplete drafts', () => {
    const issues = validateQuestionDrafts([
      {
        id: 'q1',
        questionNumber: 1,
        questionText: 'Valid text?',
        options: { A: '1', B: '2', C: '', D: '4' },
        correctOption: '',
        explanation: '',
        hint: '',
        order: 0,
      },
    ]);
    expect(issues.filter((i) => i.severity === 'error').length).toBe(2);
  });
});
