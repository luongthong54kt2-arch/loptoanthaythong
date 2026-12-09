// @ts-nocheck
// services/mergeExamsService.ts
import { ExamData, ExamPointsConfig, Question, QuestionOption } from '../types';

// ─── Shuffle helper ────────────────────────────────────────────────────────
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ─── Đồng bộ chữ cái đáp án trong lời giải (hỗ trợ cả LaTeX $C$, \textbf{C}, <b>C</b>) ────
export function syncMCQSolutionLetter(solution: unknown, newLetter?: string): any {
  if (typeof solution !== 'string' || !newLetter) return solution;
  const target = newLetter.trim().toUpperCase();
  if (!/^[A-D]$/.test(target)) return solution;
  return solution
    .replace(
      /((?:Chọn|Đáp\s+án(?:\s+đúng)?)\s*(?:đáp\s+án|phương\s+án)?\s*(?::\s*)?(?:\$|\\textbf\{|<b>|<strong>)*\s*)([A-D])(?=(?:\s*(?:\$|\}|<\/b>|<\/strong>)?(?:\b|\.|\s|<|$)))/gi,
      `$1${target}`
    )
    .replace(
      /(\bphương\s+án\s+(?:\$|\\textbf\{|<b>|<strong>)*\s*)([A-D])(?=(?:\s*(?:\$|\}|<\/b>|<\/strong>)?\s+là\s+(?:đúng|sai|khẳng\s+định)))/gi,
      `$1${target}`
    );
}

// ─── Chuẩn hóa options & correctAnswer tránh crash khi dữ liệu variant không đồng nhất ────
function recoverSpreadString(obj: Record<string, any>): string | null {
  if (obj.text !== undefined || obj.letter !== undefined) return null;
  const numKeys = Object.keys(obj).filter((k) => /^\d+$/.test(k));
  if (numKeys.length === 0) return null;
  return numKeys.sort((a, b) => Number(a) - Number(b)).map((k) => String(obj[k])).join('');
}

export function normalizeQuestionOptions(
  rawOptions: any,
  qType?: string,
  rawCorrectAnswer?: any
): { options: QuestionOption[]; correctAnswer: string } {
  const caRaw = rawCorrectAnswer != null ? String(rawCorrectAnswer).trim() : '';

  if (qType === 'short_answer' || qType === 'writing') {
    return { options: [], correctAnswer: caRaw };
  }

  if (!Array.isArray(rawOptions) || rawOptions.length === 0) {
    return { options: [], correctAnswer: caRaw };
  }

  const isTF = qType === 'true_false';
  const defaultLetters = isTF ? ['a', 'b', 'c', 'd', 'e', 'f'] : ['A', 'B', 'C', 'D', 'E', 'F'];

  const options: QuestionOption[] = rawOptions
    .map((o: any, i: number) => {
      const fallbackLetter = defaultLetters[i] ?? String.fromCharCode((isTF ? 97 : 65) + i);
      if (typeof o === 'string') {
        return { letter: fallbackLetter, text: o, isCorrect: false };
      }
      if (o && typeof o === 'object') {
        const recovered = recoverSpreadString(o);
        if (recovered !== null) {
          return { letter: fallbackLetter, text: recovered, isCorrect: false };
        }
        const rawLetter = o.letter != null && String(o.letter).trim() !== '' ? String(o.letter).trim() : fallbackLetter;
        return {
          ...o,
          letter: isTF ? rawLetter.toLowerCase() : rawLetter.toUpperCase(),
          text: o.text != null ? String(o.text) : '',
          isCorrect: !!o.isCorrect,
        };
      }
      return null;
    })
    .filter(Boolean) as QuestionOption[];

  if (isTF) {
    return { options, correctAnswer: caRaw };
  }

  // Multiple choice: đồng bộ correctAnswer về chữ cái A/B/C/D nếu bị lưu dưới dạng nội dung text
  let resolvedCA = caRaw.toUpperCase();
  const hasLetterMatch = options.some((o) => o.letter.toUpperCase() === resolvedCA);
  if (!hasLetterMatch && caRaw) {
    const stripLatex = (s: string) => s.replace(/\$|\\text\{|\}/g, '').replace(/\s+/g, ' ').trim();
    const matchedByText = options.find(
      (o) => o.text.trim() === caRaw || stripLatex(o.text) === stripLatex(caRaw)
    );
    if (matchedByText) {
      resolvedCA = matchedByText.letter.toUpperCase();
    } else {
      const matchedByFlag = options.find((o) => o.isCorrect);
      if (matchedByFlag) resolvedCA = matchedByFlag.letter.toUpperCase();
    }
  } else if (!resolvedCA) {
    const matchedByFlag = options.find((o) => o.isCorrect);
    if (matchedByFlag) resolvedCA = matchedByFlag.letter.toUpperCase();
  }

  const syncedOptions = options.map((o) => ({
    ...o,
    isCorrect: resolvedCA ? o.letter.toUpperCase() === resolvedCA : !!o.isCorrect,
  }));

  return { options: syncedOptions, correctAnswer: resolvedCA || caRaw };
}

// ─── Xáo trộn phương án trắc nghiệm (A/B/C/D), cập nhật correctAnswer ────
function shuffleMCOptions(question: Question): Question {
  if (!question.options || question.options.length === 0) return question;

  const LETTERS = ['A', 'B', 'C', 'D'];
  const normalized = normalizeQuestionOptions(question.options, 'multiple_choice', question.correctAnswer);
  const safeOptions = normalized.options;
  const correctUpper = String(normalized.correctAnswer ?? '').trim().toUpperCase();

  // Lưu text của đáp án đúng trước khi xáo
  const correctText = safeOptions.find(
    (o) => String(o?.letter ?? '').trim().toUpperCase() === correctUpper
  )?.text;

  const shuffledOpts: QuestionOption[] = shuffle(safeOptions).map((opt, i) => ({
    ...opt,
    letter: LETTERS[i] ?? String(opt?.letter ?? String.fromCharCode(65 + i)),
    isCorrect: false, // sẽ cập nhật bên dưới
  }));

  // Tìm vị trí mới của đáp án đúng
  let newCorrectAnswer = normalized.correctAnswer || question.correctAnswer;
  if (correctText !== undefined) {
    const newIdx = shuffledOpts.findIndex((o) => o.text === correctText);
    if (newIdx >= 0) {
      newCorrectAnswer = LETTERS[newIdx];
      shuffledOpts[newIdx] = { ...shuffledOpts[newIdx], isCorrect: true };
    }
  }

  // ✅ Cập nhật dòng "Chọn đáp án X" (kể cả dạng $X$) trong lời giải cho khớp chữ cái mới sau khi xáo
  const updatedSolution = syncMCQSolutionLetter(question.solution, newCorrectAnswer);

  return { ...question, options: shuffledOpts, correctAnswer: newCorrectAnswer, solution: updatedSolution };
}

// ─── Xáo trộn mệnh đề Đúng/Sai (a, b, c); d giữ nguyên ──────────────────
// Định dạng correctAnswer: "a,c" → các mệnh đề có đáp án ĐÚNG
function shuffleTFStatements(question: Question): Question {
  if (!question.tfStatements) return question;

  const stmts = question.tfStatements;
  const correctLetters = new Set(
    String(question.correctAnswer ?? '')
      .toLowerCase()
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

  // Chỉ xáo trộn a, b, c — d cố định
  const movableKeys = (['a', 'b', 'c'] as const).filter((k) => stmts[k] !== undefined);

  // Tạo mảng {text, isCorrect} rồi shuffle
  const pairs = movableKeys.map((k) => ({
    text: stmts[k],
    isCorrect: correctLetters.has(k),
  }));
  const shuffledPairs = shuffle(pairs);

  // Gán lại tfStatements
  const newStmts = { ...stmts };
  movableKeys.forEach((k, i) => {
    newStmts[k] = shuffledPairs[i].text;
  });

  // Xây dựng correctAnswer mới
  const newCorrect: string[] = [];
  movableKeys.forEach((k, i) => {
    if (shuffledPairs[i].isCorrect) newCorrect.push(k);
  });
  if (stmts['d'] !== undefined && correctLetters.has('d')) newCorrect.push('d');

  return {
    ...question,
    tfStatements: newStmts,
    correctAnswer: newCorrect.join(',') || '',
  };
}

// ─── Apply shuffle tùy loại câu hỏi ──────────────────────────────────────
function applyOptionShuffle(question: Question): Question {
  if (question.type === 'multiple_choice') return shuffleMCOptions(question);
  if (question.type === 'true_false')      return shuffleTFStatements(question);
  return question;
}

// ─── Public types ─────────────────────────────────────────────────────────

export interface ExamSource {
  filename: string;
  data: ExamData;
}

export interface MergeConfig {
  targetMC?: number;
  targetTF?: number;
  targetSA?: number;
  timeLimit?: number;
  /** Xáo trộn thứ tự phương án khi trộn đề. Mặc định: true */
  shuffleOptions?: boolean;
}

export interface MergeStats {
  format: { mc: number; tf: number; sa: number };
  poolSize: { mc: number; tf: number; sa: number };
  selected: { mc: number; tf: number; sa: number };
  sourceFiles: string[];
  warnings: string[];
}

export interface MergeResult {
  mergedExam: ExamData;
  stats: MergeStats;
  /** Config điểm sẵn sàng để đưa vào PointsConfigEditor */
  pointsConfig: ExamPointsConfig;
}

// ─── Variant (mã đề) ──────────────────────────────────────────────────────
export interface VariantResult {
  variantNumber: number;
  /** VD: "001", "002" */
  variantCode: string;
  mergeResult: MergeResult;
  /** Tiêu đề đã gắn mã đề */
  title: string;
}

// ─── Build ExamPointsConfig đúng theo loại câu hỏi ───────────────────────
export const buildPointsConfigFromQuestions = (
  questions: Question[],
  maxScore = 10
): ExamPointsConfig => {
  const SECTION_INFO: Record<
    string,
    { id: string; name: string; order: number }
  > = {
    multiple_choice: {
      id: 'mc',
      name: 'Phần 1. Trắc nghiệm nhiều lựa chọn',
      order: 1,
    },
    true_false: {
      id: 'tf',
      name: 'Phần 2. Đúng / Sai',
      order: 2,
    },
    short_answer: {
      id: 'sa',
      name: 'Phần 3. Trả lời ngắn',
      order: 3,
    },
  };

  const countByType: Record<string, number> = {};
  for (const q of questions) {
    countByType[q.type] = (countByType[q.type] ?? 0) + 1;
  }

  const totalQ = questions.length;
  const types = Object.keys(countByType).sort(
    (a, b) => (SECTION_INFO[a]?.order ?? 9) - (SECTION_INFO[b]?.order ?? 9)
  );

  let remaining = maxScore;
  const sections = types.map((type, idx) => {
    const info = SECTION_INFO[type] ?? {
      id: type,
      name: `Phần ${idx + 1}. ${type}`,
      order: idx + 1,
    };
    const count = countByType[type];
    const isLast = idx === types.length - 1;

    const totalPoints = isLast
      ? parseFloat(remaining.toFixed(2))
      : parseFloat(((count / totalQ) * maxScore).toFixed(2));

    remaining -= totalPoints;

    return {
      sectionId: info.id,
      sectionName: info.name,
      questionType: type as 'multiple_choice' | 'true_false' | 'short_answer',
      totalQuestions: count,
      totalPoints,
      pointsPerQuestion: parseFloat((totalPoints / count).toFixed(4)),
      ...(type === 'true_false' ? { trueFalseMode: 'stepped' as const } : {}),
    };
  });

  return {
    maxScore,
    sections,
    autoBalance: false,
  };
};

export const detectFormat = (
  sources: ExamSource[]
): { mc: number; tf: number; sa: number; warnings: string[] } => {
  const warnings: string[] = [];
  const counts = sources.map((s) => ({
    mc: s.data.questions.filter((q) => q.type === 'multiple_choice').length,
    tf: s.data.questions.filter((q) => q.type === 'true_false').length,
    sa: s.data.questions.filter((q) => q.type === 'short_answer').length,
  }));

  const allSame = counts.every(
    (c) => c.mc === counts[0].mc && c.tf === counts[0].tf && c.sa === counts[0].sa
  );

  if (!allSame) {
    warnings.push(
      `Các đề có số câu không giống nhau. Dùng format của "${sources[0].filename}" làm chuẩn.`
    );
    counts.forEach((c, i) => {
      warnings.push(`  ${sources[i].filename}: TN=${c.mc}, Đ/S=${c.tf}, TLN=${c.sa}`);
    });
  }

  return { ...counts[0], warnings };
};

export const mergeExams = (sources: ExamSource[], config: MergeConfig = {}): MergeResult => {
  if (sources.length < 2) throw new Error('Cần ít nhất 2 đề để trộn');

  const { warnings, mc: fmtMC, tf: fmtTF, sa: fmtSA } = detectFormat(sources);

  const targetMC = config.targetMC ?? fmtMC;
  const targetTF = config.targetTF ?? fmtTF;
  const targetSA = config.targetSA ?? fmtSA;
  const doShuffle = config.shuffleOptions !== false; // mặc định true

  const poolMC = sources.flatMap((s) =>
    s.data.questions.filter((q) => q.type === 'multiple_choice')
  );
  const poolTF = sources.flatMap((s) =>
    s.data.questions.filter((q) => q.type === 'true_false')
  );
  const poolSA = sources.flatMap((s) =>
    s.data.questions.filter((q) => q.type === 'short_answer')
  );

  if (poolMC.length < targetMC) warnings.push(`Pool TN chỉ có ${poolMC.length} câu, cần ${targetMC}`);
  if (poolTF.length < targetTF) warnings.push(`Pool Đ/S chỉ có ${poolTF.length} câu, cần ${targetTF}`);
  if (poolSA.length < targetSA) warnings.push(`Pool TLN chỉ có ${poolSA.length} câu, cần ${targetSA}`);

  const selectedMC = shuffle(poolMC).slice(0, targetMC);
  const selectedTF = shuffle(poolTF).slice(0, targetTF);
  const selectedSA = shuffle(poolSA).slice(0, targetSA);

  const allSelected: Question[] = [...selectedMC, ...selectedTF, ...selectedSA];

  // Đánh số lại + xáo trộn phương án (nếu bật)
  const renumbered: Question[] = allSelected.map((q, i) => {
    const numbered = { ...q, number: i + 1 };
    return doShuffle ? applyOptionShuffle(numbered) : numbered;
  });

  // Xây dựng answers map từ correctAnswer đã được cập nhật sau shuffle
  const answers: Record<number, string> = {};
  for (const q of renumbered) {
    const ans = q.correctAnswer;
    if (ans != null && ans !== '') answers[q.number] = String(ans);
  }

  const seenImgIds = new Set<string>();
  const mergedImages = sources
    .flatMap((s) => s.data.images ?? [])
    .filter((img) => {
      if (!img.id) return true;
      if (seenImgIds.has(img.id)) return false;
      seenImgIds.add(img.id);
      return true;
    });

  const builtSections: ExamData['sections'] = [];
  if (selectedMC.length > 0) {
    builtSections.push({
      id: 'mc',
      name: 'Phần 1. Trắc nghiệm nhiều lựa chọn',
      questionType: 'multiple_choice',
      startNumber: 1,
      endNumber: selectedMC.length,
    } as any);
  }
  if (selectedTF.length > 0) {
    const start = selectedMC.length + 1;
    builtSections.push({
      id: 'tf',
      name: 'Phần 2. Đúng / Sai',
      questionType: 'true_false',
      startNumber: start,
      endNumber: start + selectedTF.length - 1,
    } as any);
  }
  if (selectedSA.length > 0) {
    const start = selectedMC.length + selectedTF.length + 1;
    builtSections.push({
      id: 'sa',
      name: 'Phần 3. Trả lời ngắn',
      questionType: 'short_answer',
      startNumber: start,
      endNumber: start + selectedSA.length - 1,
    } as any);
  }

  const mergedExam: ExamData = {
    title: sources.map((s) => s.filename).join(' + '),
    questions: renumbered,
    sections: builtSections,
    answers,
    images: mergedImages,
    timeLimit: config.timeLimit ?? sources[0].data.timeLimit ?? 90,
  };

  const pointsConfig = buildPointsConfigFromQuestions(renumbered);

  return {
    mergedExam,
    stats: {
      format: { mc: targetMC, tf: targetTF, sa: targetSA },
      poolSize: { mc: poolMC.length, tf: poolTF.length, sa: poolSA.length },
      selected: { mc: selectedMC.length, tf: selectedTF.length, sa: selectedSA.length },
      sourceFiles: sources.map((s) => s.filename),
      warnings,
    },
    pointsConfig,
  };
};

export const generateVariants = (
  sources: ExamSource[],
  config: MergeConfig,
  numVariants: number,
  baseTitle: string
): VariantResult[] => {
  if (numVariants < 1) throw new Error('Số mã đề phải >= 1');
  if (sources.length < 2) throw new Error('Cần ít nhất 2 đề nguồn để tạo mã đề');

  const variants: VariantResult[] = [];

  for (let i = 0; i < numVariants; i++) {
    const variantCode = String(i + 1).padStart(3, '0');
    const title = `${baseTitle} - Mã đề ${variantCode}`;

    const result = mergeExams(sources, config);
    result.mergedExam.title = title;

    variants.push({
      variantNumber: i + 1,
      variantCode,
      mergeResult: result,
      title,
    });
  }

  return variants;
};

export const estimateMaxVariants = (
  sources: ExamSource[],
  config: MergeConfig = {}
): { maxRecommended: number; poolSize: { mc: number; tf: number; sa: number } } => {
  const poolMC = sources.flatMap((s) => s.data.questions.filter((q) => q.type === 'multiple_choice')).length;
  const poolTF = sources.flatMap((s) => s.data.questions.filter((q) => q.type === 'true_false')).length;
  const poolSA = sources.flatMap((s) => s.data.questions.filter((q) => q.type === 'short_answer')).length;

  const { mc: fmtMC, tf: fmtTF, sa: fmtSA } = detectFormat(sources);
  const targetMC = config.targetMC ?? fmtMC;
  const targetTF = config.targetTF ?? fmtTF;
  const targetSA = config.targetSA ?? fmtSA;

  const ratioMC = targetMC > 0 ? poolMC / targetMC : 999;
  const ratioTF = targetTF > 0 ? poolTF / targetTF : 999;
  const ratioSA = targetSA > 0 ? poolSA / targetSA : 999;

  const minRatio = Math.min(ratioMC, ratioTF, ratioSA);
  const maxRecommended = Math.min(9, Math.max(1, Math.floor(minRatio)));

  return {
    maxRecommended,
    poolSize: { mc: poolMC, tf: poolTF, sa: poolSA },
  };
};

// ─── TẠO ĐỀ TRỘN CHO HỌC SINH (ON-THE-FLY) ───────────────────────────────
export const shuffleExamForStudent = (examData: ExamData): ExamData => {
  const mc = examData.questions.filter((q) => q.type === 'multiple_choice');
  const tf = examData.questions.filter((q) => q.type === 'true_false');
  const sa = examData.questions.filter((q) => q.type === 'short_answer');
  const wr = examData.questions.filter((q) => q.type === 'writing');

  // Trộn từng nhóm và xáo phương án (Không trộn lẫn các nhóm với nhau)
  const shuffledMC = shuffle(mc).map(applyOptionShuffle);
  const shuffledTF = shuffle(tf).map(applyOptionShuffle);
  const shuffledSA = shuffle(sa);
  const shuffledWR = shuffle(wr);

  // Gộp lại theo thứ tự chuẩn: Trắc nghiệm -> Đúng/Sai -> Ngắn -> Tự luận
  const allShuffled = [...shuffledMC, ...shuffledTF, ...shuffledSA, ...shuffledWR];
  
  // Đánh lại số thứ tự từ 1 đến hết, lưu lại originalNumber để rehydrate
  const renumbered = allShuffled.map((q, i) => ({
    ...q,
    originalNumber: (q as any).originalNumber || q.number,
    number: i + 1
  }));

  const answers: Record<string, any> = {};
  for (const q of renumbered) {
    if (q.correctAnswer != null && q.correctAnswer !== '') {
      answers[String(q.number)] = q.correctAnswer;
    }
  }

  return {
    ...examData,
    questions: renumbered,
    answers,
  };
};

export interface AttemptPrepareOptions {
  shuffle?: boolean;
  varyNumbersOnRetry?: boolean;
  attempt?: number;
}

/**
 * Chuẩn bị đề thi cho một lượt làm bài của học sinh:
 * - Nếu bật `varyNumbersOnRetry` và câu hỏi có `variants`, chọn bộ số liệu ứng với lượt `attempt`
 *   (lượt 1 dùng câu gốc, lượt 2 dùng variant[0], lượt 3 dùng variant[1], ... xoay vòng).
 * - Nếu bật `shuffle`, xáo thứ tự câu hỏi trong từng phần và xáo phương án A/B/C/D.
 */
export const prepareExamForAttempt = (
  examData: ExamData,
  options: AttemptPrepareOptions = {}
): ExamData => {
  const attempt = Math.max(1, options.attempt || 1);
  const varyNumbers = options.varyNumbersOnRetry === true;

  const baseQuestions = (examData?.questions || []).map((q: any) => {
    const variants = Array.isArray(q.variants) ? q.variants : [];
    const { variants: _ignoredVariants, ...cleanQ } = q;

    if (varyNumbers && variants.length > 0) {
      const slot = (attempt - 1) % (1 + variants.length);
      if (slot > 0) {
        const chosen = variants[slot - 1];
        if (chosen && typeof chosen === 'object') {
          const chosenCorrect = chosen.correctAnswer !== undefined ? chosen.correctAnswer : cleanQ.correctAnswer;
          const rawOpts = chosen.options !== undefined ? chosen.options : cleanQ.options;
          const norm = normalizeQuestionOptions(rawOpts, cleanQ.type, chosenCorrect);
          const rawSol = chosen.solution !== undefined ? chosen.solution : cleanQ.solution;
          const safeSol = typeof rawSol === 'string'
            ? rawSol.replace(/\[\[IMAGE_\d+\]\]/g, 'biểu đồ ở đề bài')
            : rawSol;

          return {
            ...cleanQ,
            originalNumber: cleanQ.originalNumber || cleanQ.number,
            variantIndex: slot - 1,
            text: chosen.text || cleanQ.text,
            options: norm.options.length > 0 || cleanQ.type === 'short_answer' || cleanQ.type === 'writing'
              ? norm.options
              : cleanQ.options,
            tfStatements: chosen.tfStatements ? { ...chosen.tfStatements } : cleanQ.tfStatements,
            correctAnswer: norm.correctAnswer,
            solution: safeSol,
            images: chosen.images !== undefined ? chosen.images : cleanQ.images,
          };
        }
      }
    }

    const normClean = normalizeQuestionOptions(cleanQ.options, cleanQ.type, cleanQ.correctAnswer);
    return {
      ...cleanQ,
      originalNumber: cleanQ.originalNumber || cleanQ.number,
      options: normClean.options.length > 0 || cleanQ.type === 'short_answer' || cleanQ.type === 'writing'
        ? normClean.options
        : cleanQ.options,
      correctAnswer: normClean.correctAnswer,
    };
  });

  const answers: Record<string, any> = {};
  for (const q of baseQuestions) {
    if (q.correctAnswer != null && q.correctAnswer !== '') {
      answers[String(q.number)] = q.correctAnswer;
    }
  }

  const prepared: ExamData = {
    ...examData,
    questions: baseQuestions,
    answers,
  };

  if (options.shuffle) {
    return shuffleExamForStudent(prepared);
  }
  return prepared;
};
