import React from 'react';

interface PairItem {
  label: string;
  text: string;
}

interface StructuredMatch {
  kind: 'match';
  intro: string;
  leftItems: PairItem[];
  rightItems: PairItem[];
  outro: string;
}

interface StructuredStatements {
  kind: 'statements';
  intro: string;
  items: Array<{ label: string; text: string; tone: 'gold' | 'blue' }>;
  outro: string;
}

interface StructuredNumberedList {
  kind: 'numbered';
  intro: string;
  items: PairItem[];
  outro: string;
}

interface StructuredMultiline {
  kind: 'multiline';
  lines: string[];
}

interface StructuredPlain {
  kind: 'plain';
  text: string;
}

type ParsedQuestionDisplay =
  | StructuredMatch
  | StructuredStatements
  | StructuredNumberedList
  | StructuredMultiline
  | StructuredPlain;

function parseDelimitedPairs(segment: string, pattern: RegExp): PairItem[] {
  const parts = segment
    .split(/\s*[·•|]\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length < 2) return [];

  const items: PairItem[] = [];
  for (const part of parts) {
    const m = part.match(pattern);
    if (!m) return [];
    items.push({ label: m[1].trim(), text: m[2].trim() });
  }
  return items;
}

/**
 * Detects Match-the-Following questions like:
 *   Match the Andhra sites with their features.
 *   P. Jwalapuram · Q. Muchchatla Chintamanu Gavi · R. Ketavaram · S. Palavoy
 *   1. Rock paintings · 2. Volcanic ash... · 3. Neolithic... · 4. Cave...
 * Works even if previously flattened onto one single line.
 */
function tryParseMatch(raw: string): StructuredMatch | null {
  const hasSeparator = /[·•|]/.test(raw);
  if (!hasSeparator) return null;

  // Normalize single-line flattened match questions onto separate logical segments
  const lines = raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const leftLineRe = /^(?:List\s*(?:I|1)\s*[:\-–—]?\s*)?([P-S]|[A-D]|I|II|III|IV)\s*[.)]\s+/i;
  const rightLineRe = /^(?:List\s*(?:II|2)\s*[:\-–—]?\s*)?(\d+)\s*[.)]\s+/i;

  const parseLeftSegment = (seg: string) => {
    const cleaned = seg.replace(/^List\s*(?:I|1)\s*[:\-–—]\s*/i, '').trim();
    return parseDelimitedPairs(cleaned, /^([P-Z]|[A-D]|I{1,3}|IV|V)\s*[.)]\s*(.+)$/i);
  };
  const parseRightSegment = (seg: string) => {
    const cleaned = seg.replace(/^List\s*(?:II|2)\s*[:\-–—]\s*/i, '').trim();
    return parseDelimitedPairs(cleaned, /^(\d+)\s*[.)]\s*(.+)$/);
  };

  let leftIdx = -1;
  let rightIdx = -1;
  let leftItems: PairItem[] = [];
  let rightItems: PairItem[] = [];

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/[·•|]/.test(l)) {
      const candidateLeft = parseLeftSegment(l);
      if (candidateLeft.length >= 2 && leftIdx === -1 && leftLineRe.test(l)) {
        leftItems = candidateLeft;
        leftIdx = i;
        continue;
      }
      const candidateRight = parseRightSegment(l);
      if (candidateRight.length >= 2 && rightIdx === -1 && rightLineRe.test(l)) {
        rightItems = candidateRight;
        rightIdx = i;
      }
    }
  }

  // Fallback for previously saved single-line flattened text:
  // "...features. P. Jwalapuram · Q. ... · S. Palavoy 1. Rock... · 2. ..."
  if (leftItems.length < 2 || rightItems.length < 2) {
    const flat = raw.replace(/\s+/g, ' ').trim();
    const flatMatch = flat.match(
      /^(.*?)\s+((?:P|I)\.\s+.+?[·•|].+?)\s+(1\.\s+.+?[·•|].+)$/
    );
    if (flatMatch) {
      const cLeft = parseLeftSegment(flatMatch[2]);
      const cRight = parseRightSegment(flatMatch[3]);
      if (cLeft.length >= 2 && cRight.length >= 2) {
        return {
          kind: 'match',
          intro: flatMatch[1].trim(),
          leftItems: cLeft,
          rightItems: cRight,
          outro: '',
        };
      }
    }
    return null;
  }

  const introLines = lines.slice(0, Math.min(leftIdx, rightIdx));
  const outroLines = lines.slice(Math.max(leftIdx, rightIdx) + 1);

  return {
    kind: 'match',
    intro: introLines.join(' ').trim(),
    leftItems,
    rightItems,
    outro: outroLines.join(' ').trim(),
  };
}

/**
 * Detects Assertion-Reason and Statement I / Statement II questions:
 *   Assertion (A): ...
 *   Reason (R): ...
 * Works even when flattened onto a single line.
 */
function tryParseStatements(raw: string): StructuredStatements | null {
  const flat = raw.replace(/\r\n/g, '\n');

  // Assertion (A) + Reason (R)
  const arMatch = flat.match(
    /^([\s\S]*?)(Assertion\s*(?:\(\s*A\s*\))?\s*[:\-–—]\s*)([\s\S]+?)\s*(Reason\s*(?:\(\s*R\s*\))?\s*[:\-–—]\s*)([\s\S]+)$/i
  );
  if (arMatch) {
    const intro = arMatch[1].trim();
    const aText = arMatch[3].trim();
    const rFull = arMatch[5].trim();
    // Split optional trailing prompt like "Which of the following is correct?"
    const rParts = rFull.split(/\n(?=(?:Which|Select|Choose|Identify)\b)/i);
    return {
      kind: 'statements',
      intro,
      items: [
        { label: 'Assertion (A)', text: aText.replace(/\s+/g, ' '), tone: 'gold' },
        { label: 'Reason (R)', text: rParts[0].replace(/\s+/g, ' ').trim(), tone: 'blue' },
      ],
      outro: rParts.slice(1).join(' ').trim(),
    };
  }

  // Statement I / II (or Statement 1 / 2)
  const stMatch = flat.match(
    /^([\s\S]*?)(Statement\s*(?:I|1)\s*[:\-–—]\s*)([\s\S]+?)\s*(Statement\s*(?:II|2)\s*[:\-–—]\s*)([\s\S]+)$/i
  );
  if (stMatch) {
    const intro = stMatch[1].trim();
    const s1 = stMatch[3].trim();
    const s2Full = stMatch[5].trim();
    const s2Parts = s2Full.split(/\n(?=(?:Which|Select|Choose|Identify)\b)/i);
    return {
      kind: 'statements',
      intro,
      items: [
        { label: 'Statement I', text: s1.replace(/\s+/g, ' '), tone: 'gold' },
        { label: 'Statement II', text: s2Parts[0].replace(/\s+/g, ' ').trim(), tone: 'blue' },
      ],
      outro: s2Parts.slice(1).join(' ').trim(),
    };
  }

  return null;
}

/**
 * Detects numbered statement questions (both multi-line and flattened single-line):
 *   Consider the statements on Bhimbetka.
 *   1. V. S. Wakankar brought it to scholarly notice in 1957.
 *   2. It was inscribed as a UNESCO World Heritage Site in 2003.
 *   3. All its paintings belong to the Chalcolithic age.
 *   Which are correct?
 */
function tryParseNumberedStatements(raw: string): StructuredNumberedList | null {
  const flat = raw.replace(/\s+/g, ' ').trim();

  // Locate sequential markers: " 1. ", " 2. ", " 3. " (never matching years like "1957." or "2003.")
  const marker1 = flat.match(/(?:^|\s)(1\.\s+)(?=[A-Z0-9])/);
  if (!marker1 || marker1.index === undefined) return null;

  const startOf1 = marker1.index + (marker1[0].startsWith(' ') ? 1 : 0);
  const intro = flat.slice(0, startOf1).trim();

  // Scan sequentially for 1., 2., 3., ...
  const markers: Array<{ num: number; start: number; contentStart: number }> = [
    { num: 1, start: startOf1, contentStart: startOf1 + marker1[1].length },
  ];

  let expectedNum = 2;
  let searchFrom = startOf1 + marker1[1].length;

  while (expectedNum <= 10) {
    const rest = flat.slice(searchFrom);
    const re = new RegExp(`(?:^|\\s)(${expectedNum}\\.\\s+)(?=[A-Z0-9])`);
    const m = rest.match(re);
    if (!m || m.index === undefined) break;

    const leadingSpace = m[0].startsWith(' ') ? 1 : 0;
    const absStart = searchFrom + m.index + leadingSpace;
    const contentStart = absStart + m[1].length;
    markers.push({ num: expectedNum, start: absStart, contentStart });
    searchFrom = contentStart;
    expectedNum++;
  }

  // Require at least 2 sequential numbered statements (1. and 2.)
  if (markers.length < 2) return null;

  const items: PairItem[] = [];
  let outro = '';

  for (let i = 0; i < markers.length; i++) {
    const cur = markers[i];
    const end = i + 1 < markers.length ? markers[i + 1].start : flat.length;
    let body = flat.slice(cur.contentStart, end).trim();

    if (i === markers.length - 1) {
      // Pull off trailing question prompt like "Which are correct?", "Which of the above statements..."
      const outroMatch = body.match(
        /([.?!])\s+((?:Which|Select|Choose|Identify|How many|Code|Arrange|Find)\b.+)$/i
      );
      if (outroMatch && outroMatch.index !== undefined) {
        outro = outroMatch[2].trim();
        body = body.slice(0, outroMatch.index + 1).trim();
      }
    }

    items.push({ label: String(cur.num), text: body });
  }

  // Sanity check: avoid false positives if any item is empty
  if (items.some((it) => !it.text)) return null;

  return { kind: 'numbered', intro, items, outro };
}

export function parseQuestionForDisplay(text: string): ParsedQuestionDisplay {
  const cleaned = (text || '').replace(/\r\n/g, '\n').trim();
  if (!cleaned) return { kind: 'plain', text: '' };

  const matchParsed = tryParseMatch(cleaned);
  if (matchParsed) return matchParsed;

  const stmtParsed = tryParseStatements(cleaned);
  if (stmtParsed) return stmtParsed;

  const numberedParsed = tryParseNumberedStatements(cleaned);
  if (numberedParsed) return numberedParsed;

  const lines = cleaned
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length > 1) {
    return { kind: 'multiline', lines };
  }

  return { kind: 'plain', text: cleaned };
}

interface FormattedQuestionTextProps {
  text: string;
  compact?: boolean;
  className?: string;
}

export const FormattedQuestionText: React.FC<FormattedQuestionTextProps> = ({
  text,
  compact = false,
  className = '',
}) => {
  const parsed = parseQuestionForDisplay(text);

  if (parsed.kind === 'match') {
    const rowCount = Math.max(parsed.leftItems.length, parsed.rightItems.length);
    return (
      <div className={`space-y-3 text-left ${className}`}>
        {parsed.intro && (
          <p
            className={`font-bold leading-snug text-white ${
              compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg lg:text-xl'
            }`}
          >
            {parsed.intro}
          </p>
        )}

        <div className="overflow-hidden rounded-xl border border-amber-400/35 bg-[#050d26]/90">
          <div className="grid grid-cols-1 divide-y divide-white/10 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            {/* Left Column (List I) */}
            <div className="p-3 space-y-2">
              <div className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300/90">
                List I
              </div>
              <ul className="space-y-1.5">
                {Array.from({ length: rowCount }).map((_, idx) => {
                  const item = parsed.leftItems[idx];
                  if (!item) return null;
                  return (
                    <li
                      key={item.label}
                      className={`flex items-start gap-2 rounded-lg border border-amber-400/20 bg-amber-500/8 px-2.5 py-1.5 ${
                        compact ? 'text-xs' : 'text-xs sm:text-sm'
                      }`}
                    >
                      <span className="mt-0.5 inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded bg-amber-400/25 px-1 text-[11px] font-extrabold text-amber-200">
                        {item.label}
                      </span>
                      <span className="font-semibold leading-snug text-slate-100">
                        {item.text}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Right Column (List II) */}
            <div className="p-3 space-y-2">
              <div className="text-[10px] font-extrabold uppercase tracking-widest text-blue-300/90">
                List II
              </div>
              <ul className="space-y-1.5">
                {Array.from({ length: rowCount }).map((_, idx) => {
                  const item = parsed.rightItems[idx];
                  if (!item) return null;
                  return (
                    <li
                      key={item.label}
                      className={`flex items-start gap-2 rounded-lg border border-blue-400/20 bg-blue-500/10 px-2.5 py-1.5 ${
                        compact ? 'text-xs' : 'text-xs sm:text-sm'
                      }`}
                    >
                      <span className="mt-0.5 inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded bg-blue-400/25 px-1 text-[11px] font-extrabold text-blue-100">
                        {item.label}
                      </span>
                      <span className="font-semibold leading-snug text-slate-100">
                        {item.text}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>

        {parsed.outro && (
          <p className="text-xs font-semibold text-amber-200/90 sm:text-sm">{parsed.outro}</p>
        )}
      </div>
    );
  }

  if (parsed.kind === 'statements') {
    return (
      <div className={`space-y-2.5 text-left ${className}`}>
        {parsed.intro && (
          <p
            className={`font-bold leading-snug text-white ${
              compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
            }`}
          >
            {parsed.intro}
          </p>
        )}

        <div className="space-y-2">
          {parsed.items.map((item) => (
            <div
              key={item.label}
              className={`rounded-xl border p-3 ${
                item.tone === 'gold'
                  ? 'border-amber-400/35 bg-amber-500/10'
                  : 'border-blue-400/35 bg-blue-500/12'
              }`}
            >
              <span
                className={`mb-1 inline-block rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                  item.tone === 'gold'
                    ? 'bg-amber-400/25 text-amber-200'
                    : 'bg-blue-400/25 text-blue-100'
                }`}
              >
                {item.label}
              </span>
              <p
                className={`font-semibold leading-snug text-white ${
                  compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base lg:text-lg'
                }`}
              >
                {item.text}
              </p>
            </div>
          ))}
        </div>

        {parsed.outro && (
          <p className="text-xs font-semibold text-amber-200/90 sm:text-sm">{parsed.outro}</p>
        )}
      </div>
    );
  }

  if (parsed.kind === 'numbered') {
    return (
      <div className={`space-y-3 text-left ${className}`}>
        {parsed.intro && (
          <p
            className={`font-bold leading-snug text-white ${
              compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg lg:text-xl'
            }`}
          >
            {parsed.intro}
          </p>
        )}

        <ol className="space-y-2">
          {parsed.items.map((item) => (
            <li
              key={item.label}
              className={`flex items-start gap-2.5 rounded-xl border border-blue-400/30 bg-[#050d26]/90 px-3 py-2.5 ${
                compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'
              }`}
            >
              <span className="mt-0.5 inline-flex h-6 min-w-[24px] shrink-0 items-center justify-center rounded-lg bg-amber-400/25 px-1.5 text-xs font-extrabold text-amber-200">
                {item.label}
              </span>
              <span className="font-semibold leading-snug text-slate-100">
                {item.text}
              </span>
            </li>
          ))}
        </ol>

        {parsed.outro && (
          <p
            className={`font-bold text-amber-200 ${
              compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'
            }`}
          >
            {parsed.outro}
          </p>
        )}
      </div>
    );
  }

  if (parsed.kind === 'multiline') {
    return (
      <div className={`space-y-2 text-left ${className}`}>
        {parsed.lines.map((line, i) => (
          <p
            key={i}
            className={`leading-snug ${
              i === 0
                ? compact
                  ? 'text-sm font-bold text-white sm:text-base'
                  : 'text-base font-bold text-white sm:text-lg lg:text-xl'
                : compact
                ? 'text-xs font-medium text-slate-100 sm:text-sm'
                : 'text-sm font-medium text-slate-100 sm:text-base'
            }`}
          >
            {line}
          </p>
        ))}
      </div>
    );
  }

  return (
    <p
      className={`font-bold leading-snug text-white ${
        compact
          ? 'text-sm sm:text-base'
          : 'text-center text-base sm:text-xl lg:text-2xl'
      } ${className}`}
    >
      {parsed.text}
    </p>
  );
};
