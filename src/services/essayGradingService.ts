// services/essayGradingService.ts
// Chấm bài tự luận bằng Gemini Vision API

export interface EssayAnswerData {
  text: string;
  images: { data: string; type: string; name?: string }[];
}

const DEFAULT_MAX_IMAGE_DIMENSION = 1280;
const DEFAULT_JPEG_QUALITY = 0.72;
const OVERSIZED_BASE64_THRESHOLD = 300_000; // ~225 KB binary

function readFileAsRawBase64(file: File): Promise<{ data: string; type: string; name?: string }> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () =>
      res({
        data: (r.result as string).split(',')[1] || '',
        type: file.type || 'image/jpeg',
        name: file.name,
      });
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

function compressImageElementToJpegBase64(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number
): string | null {
  let { width, height } = img;
  if (!width || !height) return null;

  const largestSide = Math.max(width, height);
  if (largestSide > maxDimension) {
    const scale = maxDimension / largestSide;
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  return dataUrl.split(',')[1] || null;
}

/**
 * Nén và thu nhỏ ảnh bài làm tự luận trước khi lưu base64 vào DB
 * (giảm từ 2-5 MB/ảnh xuống ~80-180 KB, tránh lỗi Postgres statement timeout khi nộp bài).
 */
export async function compressImageFileToBase64(
  file: File,
  maxDimension = DEFAULT_MAX_IMAGE_DIMENSION,
  quality = DEFAULT_JPEG_QUALITY
): Promise<{ data: string; type: string; name?: string }> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return readFileAsRawBase64(file);
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      try {
        const compressed = compressImageElementToJpegBase64(img, maxDimension, quality);
        if (compressed) {
          resolve({ data: compressed, type: 'image/jpeg', name: file.name });
          return;
        }
      } catch (err) {
        console.warn('Không nén được ảnh qua Canvas, dùng file gốc:', err);
      }
      readFileAsRawBase64(file).then(resolve).catch(reject);
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      readFileAsRawBase64(file).then(resolve).catch(reject);
    };

    img.src = objectUrl;
  });
}

/**
 * Nén lại ảnh base64 quá lớn (hữu ích cho bài đang làm dở đã lưu ảnh gốc trước đó).
 */
export async function compressBase64Image(
  base64: string,
  mimeType = 'image/jpeg',
  maxDimension = DEFAULT_MAX_IMAGE_DIMENSION,
  quality = DEFAULT_JPEG_QUALITY,
  minSizeToCompress = OVERSIZED_BASE64_THRESHOLD
): Promise<{ data: string; type: string }> {
  if (
    typeof document === 'undefined' ||
    !base64 ||
    base64.length <= minSizeToCompress
  ) {
    return { data: base64, type: mimeType || 'image/jpeg' };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const compressed = compressImageElementToJpegBase64(img, maxDimension, quality);
        if (compressed && compressed.length < base64.length) {
          resolve({ data: compressed, type: 'image/jpeg' });
          return;
        }
      } catch (err) {
        console.warn('Không nén lại được base64 ảnh:', err);
      }
      resolve({ data: base64, type: mimeType || 'image/jpeg' });
    };
    img.onerror = () => resolve({ data: base64, type: mimeType || 'image/jpeg' });
    img.src = base64.startsWith('data:') ? base64 : `data:${mimeType || 'image/jpeg'};base64,${base64}`;
  });
}

/**
 * Rà soát toàn bộ answers, tự động nén các ảnh tự luận có kích thước quá lớn.
 */
export async function compressEssayAnswersPayload(
  answers: Record<string, string>,
  options?: {
    maxDimension?: number;
    quality?: number;
    minSizeToCompress?: number;
  }
): Promise<Record<string, string>> {
  const maxDimension = options?.maxDimension ?? DEFAULT_MAX_IMAGE_DIMENSION;
  const quality = options?.quality ?? DEFAULT_JPEG_QUALITY;
  const minSizeToCompress = options?.minSizeToCompress ?? OVERSIZED_BASE64_THRESHOLD;

  const entries = await Promise.all(
    Object.entries(answers).map(async ([key, rawVal]) => {
      if (
        typeof rawVal !== 'string' ||
        !rawVal.startsWith('{') ||
        !rawVal.includes('"images"')
      ) {
        return [key, rawVal] as const;
      }

      try {
        const parsed = JSON.parse(rawVal);
        if (!parsed || !Array.isArray(parsed.images) || parsed.images.length === 0) {
          return [key, rawVal] as const;
        }

        const hasOversized = parsed.images.some(
          (img: any) => typeof img?.data === 'string' && img.data.length > minSizeToCompress
        );
        if (!hasOversized) {
          return [key, rawVal] as const;
        }

        const compressedImages = await Promise.all(
          parsed.images.map(async (img: any) => {
            if (!img || typeof img.data !== 'string') return img;
            const res = await compressBase64Image(
              img.data,
              img.type || 'image/jpeg',
              maxDimension,
              quality,
              minSizeToCompress
            );
            return {
              ...img,
              data: res.data,
              type: res.type,
            };
          })
        );

        return [
          key,
          JSON.stringify({
            ...parsed,
            images: compressedImages,
          }),
        ] as const;
      } catch {
        return [key, rawVal] as const;
      }
    })
  );

  return Object.fromEntries(entries);
}

export interface EssayStepResult {
  text: string;
  ok: boolean;
}

export interface EssayGradeResult {
  score: number;
  maxScore: number;
  steps: EssayStepResult[];
  comment: string;
  feedback: string;
  pending?: boolean;
  error?: string;
}

// Lưu Gemini API key tạm trong localStorage (giáo viên nhập)
const GEMINI_KEY_STORAGE = 'gemini_essay_api_key';

export function getGeminiApiKey(): string {
  return localStorage.getItem(GEMINI_KEY_STORAGE) || '';
}

export function setGeminiApiKey(key: string): void {
  localStorage.setItem(GEMINI_KEY_STORAGE, key.trim());
}

export function parseEssayAnswer(raw: string): EssayAnswerData {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return {
        text: parsed.text || '',
        images: Array.isArray(parsed.images) ? parsed.images : [],
      };
    }
  } catch {}
  // Nếu không parse được JSON → coi là plain text
  return { text: raw || '', images: [] };
}

export function serializeEssayAnswer(data: EssayAnswerData): string {
  return JSON.stringify(data);
}

export function hasEssayAnswer(raw: string | undefined): boolean {
  if (!raw) return false;
  const parsed = parseEssayAnswer(raw);
  return parsed.text.trim().length > 0 || parsed.images.length > 0;
}

/**
 * Gọi Gemini Vision API để chấm bài tự luận.
 * apiKey: Gemini API key (lấy từ localStorage hoặc truyền vào)
 */
export async function gradeEssayWithGemini(
  questionText: string,
  studentAnswer: string,
  maxScore: number,
  rubric?: string,
  apiKey?: string
): Promise<EssayGradeResult> {
  const key = apiKey || getGeminiApiKey() || import.meta.env.VITE_GEMINI_API_KEY || '';
  if (!key) {
    return {
      score: 0,
      maxScore,
      steps: [],
      comment: '',
      feedback: '',
      pending: true,
      error: 'Chưa cấu hình Gemini API key. Vào Cài đặt để nhập key.',
    };
  }

  const answerData = parseEssayAnswer(studentAnswer);

  const prompt = `Bạn là giáo viên chấm bài. Hãy chấm bài tự luận của học sinh theo yêu cầu dưới đây.

CÂU HỎI:
${questionText}

${rubric ? `TIÊU CHÍ CHẤM (RUBRIC):\n${rubric}\n` : ''}
ĐIỂM TỐI ĐA: ${maxScore}

BÀI LÀM CỦA HỌC SINH (văn bản):
${answerData.text || '(Học sinh không viết gì, chỉ nộp hình ảnh)'}

${answerData.images.length > 0 ? `(Học sinh có đính kèm ${answerData.images.length} ảnh bài làm phía trên)` : ''}

Hãy chấm bài và trả về JSON ĐÚNG FORMAT (không markdown, không ký tự ngoài JSON):
{
  "score": 2.5,
  "steps": [
    { "text": "Trình bày đúng công thức / ý chính", "ok": true },
    { "text": "Tính toán chính xác", "ok": true },
    { "text": "Thiếu bước đối chiếu điều kiện", "ok": false }
  ],
  "comment": "Nhận xét ngắn 1-2 câu về bài làm (tiếng Việt)",
  "feedback": "Nhận xét tổng quan đầy đủ hơn cho học sinh (tiếng Việt)"
}

Lưu ý:
- "score" phải là số thực trong đoạn [0, ${maxScore}]
- Mỗi phần tử trong "steps" là một bước/ý cụ thể
- "ok": true nếu học sinh làm đúng bước đó, false nếu sai/thiếu
- Dùng LaTeX cho công thức: $...$ inline, $$...$$ display`;

  // Build parts (ảnh trước, text sau)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const parts: any[] = [];

  if (answerData.images.length > 0) {
    for (const img of answerData.images) {
      parts.push({
        inline_data: {
          mime_type: img.type || 'image/jpeg',
          data: img.data,
        },
      });
    }
  }

  parts.push({ text: prompt });

  const body = {
    contents: [{ parts }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 1024 },
  };

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${key}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  );

  if (!res.ok) {
    const err = await res.text();
    return {
      score: 0,
      maxScore,
      steps: [],
      comment: '',
      feedback: '',
      pending: true,
      error: `Lỗi Gemini API (${res.status}): ${err.slice(0, 200)}`,
    };
  }

  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const clean = raw.replace(/```json|```/g, '').trim();

  try {
    const parsed = JSON.parse(clean);
    return {
      score: Math.min(maxScore, Math.max(0, Number(parsed.score) || 0)),
      maxScore,
      steps: Array.isArray(parsed.steps) ? parsed.steps : [],
      comment: parsed.comment || '',
      feedback: parsed.feedback || '',
    };
  } catch {
    return {
      score: 0,
      maxScore,
      steps: [],
      comment: '',
      feedback: raw.slice(0, 300),
      error: 'Không parse được JSON từ Gemini. Raw: ' + raw.slice(0, 100),
    };
  }
}
