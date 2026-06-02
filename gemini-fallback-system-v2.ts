/**
 * ========================================================
 * GEMINI MODEL FALLBACK SYSTEM V2.0 (RETRY + BACKOFF)
 * Tự động chuyển đổi từ gemini-2.5-flash sang gemini-2.0-flash
 * khi gặp lỗi kiểm duyệt nội dung (Safety Block)
 * 
 * LOGIC: 
 * - Nếu 2.5 lỗi → đợi 1s rồi thử lại (nếu vẫn lỗi cùng loại)
 * - Nếu vẫn gặp lỗi giống nhau lần 2 → chuyển sang 2.0
 * - Nếu 2.0 gặp lỗi → đợi 1s rồi thử lại
 * - Nếu vẫn lỗi → ném error công khai
 * ========================================================
 */

import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from '@google/generative-ai';

// ============================================================
// 1. CẤU HÌNH MÔ HÌNH & AN TOÀN
// ============================================================

export const MODEL_CONFIG = {
  PRIMARY: 'gemini-2.5-flash',
  FALLBACK: 'gemini-2.0-flash',
  DEFAULT_TEMPERATURE: 1.0,
  RETRY_DELAY_MS: 1000, // Đợi 1 giây
  MAX_RETRIES_PER_MODEL: 2, // Thử tối đa 2 lần trên mỗi model
} as const;

/**
 * Cấu hình an toàn cho cả 2 model (BLOCK_NONE cho tất cả danh mục)
 */
export const SAFETY_SETTINGS = [
  {
    category: HarmCategory.HARM_CATEGORY_HARASSMENT,
    threshold: HarmBlockThreshold.BLOCK_NONE,
  },
  {
    category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
    threshold: HarmBlockThreshold.BLOCK_NONE,
  },
  {
    category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
    threshold: HarmBlockThreshold.BLOCK_NONE,
  },
  {
    category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
    threshold: HarmBlockThreshold.BLOCK_NONE,
  },
] as const;

// ============================================================
// 2. TRẠNG THÁI LƯỢT (TURN-BASED STATE)
// ============================================================

/**
 * Trạng thái lượt hiện tại
 * - Được reset khi bắt đầu Lượt mới
 * - Lưu lại model nào bị lỗi để áp dụng cho AI phía sau
 */
export interface TurnState {
  /** ID của lượt hiện tại (0, 1, 2, ...) */
  turnId: number;

  /** Model mặc định cho lượt này (khởi tạo = PRIMARY) */
  currentModel: string;

  /** Cờ: "Lượt này đã gặp lỗi content block chưa?" */
  hasContentBlockError: boolean;

  /** Mô hình được sử dụng trong lượt này */
  modelsUsed: {
    ai: string; // Tên AI (ví dụ: 'AI_WORLD_BUILDER_0', 'AI_WRITER')
    model: string; // Model đã dùng
    attempts: number; // Số lần thử
    error?: string; // Lỗi nếu có
  }[];
}

/**
 * Khởi tạo trạng thái lượt mới
 */
export function createInitialTurnState(turnId: number): TurnState {
  return {
    turnId,
    currentModel: MODEL_CONFIG.PRIMARY,
    hasContentBlockError: false,
    modelsUsed: [],
  };
}

// ============================================================
// 3. PHÁT HIỆN LỖI KIỂM DUYỆT & SLEEP/RETRY UTILS
// ============================================================

/**
 * Các mã lỗi liên quan đến kiểm duyệt nội dung (Safety Block)
 */
const SAFETY_ERROR_CODES = [400, 403];
const SAFETY_ERROR_KEYWORDS = [
  'blocked by safety',
  'content policy',
  'safety concern',
  'unsafe content',
  'violates safety',
  'content blocked',
  'cannot generate',
  'not able to generate',
];

/**
 * Kiểm tra xem lỗi có phải do Safety Block không
 */
export function isSafetyBlockError(error: any): boolean {
  if (!error) return false;

  // Kiểm tra mã lỗi HTTP
  if (error.status && SAFETY_ERROR_CODES.includes(error.status)) {
    return true;
  }

  // Kiểm tra message
  const message = (error.message || error.toString()).toLowerCase();
  return SAFETY_ERROR_KEYWORDS.some(keyword => message.includes(keyword));
}

/**
 * Utility: Sleep trong N mili giây
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ============================================================
// 4. HỆ THỐNG GỌI API VỚI RETRY + FALLBACK
// ============================================================

export interface AICallConfig {
  /** API key của Gemini */
  apiKey: string;

  /** Hướng dẫn hệ thống cho AI */
  systemPrompt: string;

  /** Tin nhắn người dùng */
  userMessage: string;

  /** Tên của AI (để log) */
  aiName: string;

  /** Trạng thái lượt hiện tại */
  turnState: TurnState;

  /** Nhiệt độ của mô hình (để giữ nguyên khi fallback) */
  temperature?: number;

  /** Hàm gọi lại khi xảy ra lỗi Safety (tùy chọn) */
  onSafetyError?: (aiName: string, primaryModel: string, fallbackModel: string) => void;

  /** Hàm gọi lại khi thử lại sau delay (tùy chọn) */
  onRetry?: (aiName: string, model: string, attemptNumber: number, reason: string) => void;
}

/**
 * Gọi API Gemini với cơ chế retry + fallback tự động
 *
 * LOGIC CHI TIẾT:
 * ─────────────────────────────────────────────────
 * 1. Lấy model từ turnState.currentModel (khởi tạo = PRIMARY)
 *
 * 2. Vòng lặp Retry (tối đa 2 lần trên mỗi model):
 *    - Lần 1 thử → Lỗi (bất kỳ loại gì):
 *      * Nếu Safety Block + model=PRIMARY:
 *          → Chế độ FALLBACK: Đợi 1s, thử lại lần 2 với PRIMARY
 *      * Nếu lỗi khác:
 *          → Đợi 1s, thử lại lần 2 với PRIMARY
 *
 *    - Lần 2 thử → Vẫn lỗi:
 *      * Nếu Safety Block hoặc bất kỳ lỗi nào:
 *          → Chuyển sang FALLBACK, reset counter = 0
 *
 * 3. Trên FALLBACK (tối đa 2 lần):
 *    - Nếu lỗi → Đợi 1s, thử lại lần 2
 *    - Nếu lần 2 vẫn lỗi → Ném error công khai
 *
 * 4. Nếu thành công tại bất kỳ lúc nào → Return ngay
 *
 * 5. Cập nhật turnState:
 *    - Nếu gặp Safety Block → hasContentBlockError = true
 *    - Các AI phía sau tự động dùng FALLBACK
 */
export async function callGeminiWithFallback(
  config: AICallConfig
): Promise<string> {
  const {
    apiKey,
    systemPrompt,
    userMessage,
    aiName,
    turnState,
    temperature = MODEL_CONFIG.DEFAULT_TEMPERATURE,
    onSafetyError,
    onRetry,
  } = config;

  const client = new GoogleGenerativeAI(apiKey);

  // Xác định model bắt đầu (nếu lượt đã gặp safety block → dùng FALLBACK)
  let currentModel = turnState.currentModel;
  let lastError: any = null;
  let primaryRetryCount = 0;
  let fallbackRetryCount = 0;
  let shouldFallback = false;

  // ────────────────────────────────────────────
  // VÒNG LẶP CHÍNH: Thử PRIMARY → nếu fail → Thử FALLBACK
  // ────────────────────────────────────────────
  while (true) {
    // ────────────────────────────────────────────
    // VÒNG LẶP CON: Retry trên model hiện tại
    // ────────────────────────────────────────────
    while (true) {
      const isOnFallback = currentModel === MODEL_CONFIG.FALLBACK;
      const retryCount = isOnFallback ? fallbackRetryCount : primaryRetryCount;
      const maxRetries = MODEL_CONFIG.MAX_RETRIES_PER_MODEL;

      try {
        // ✅ Gọi API Gemini
        const model = client.getGenerativeModel({
          model: currentModel,
          safetySettings: SAFETY_SETTINGS as any,
        });

        const result = await model.generateContent({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `${systemPrompt}\n\n---USER MESSAGE---\n${userMessage}`,
                },
              ],
            },
          ],
          generationConfig: {
            temperature,
            maxOutputTokens: 4096,
          },
        });

        const response = result.response;
        if (!response || !response.text) {
          throw new Error('Empty response from Gemini API');
        }

        // ✅ THÀNH CÔNG! Cập nhật trạng thái & return
        turnState.modelsUsed.push({
          ai: aiName,
          model: currentModel,
          attempts: retryCount + 1,
        });

        return response.text();
      } catch (error) {
        lastError = error;
        const isSafetyError = isSafetyBlockError(error);

        // ────────────────────────────────────────────
        // QUYẾT ĐỊNH: Retry hay Fallback?
        // ────────────────────────────────────────────

        // Kiểm tra xem có nên thử lại không
        if (retryCount < maxRetries) {
          // 🔄 Có còn lần thử trên model này
          if (onRetry) {
            onRetry(
              aiName,
              currentModel,
              retryCount + 1,
              isSafetyError ? 'Safety Block' : 'Other Error'
            );
          }

          // 💤 Đợi 1 giây
          await sleep(MODEL_CONFIG.RETRY_DELAY_MS);

          // Tăng counter retry
          if (isOnFallback) {
            fallbackRetryCount++;
          } else {
            primaryRetryCount++;
          }

          // Thử lại (tiếp tục vòng lặp)
          continue;
        } else {
          // ❌ Hết lần thử trên model này
          // Nếu đang dùng PRIMARY → chuyển sang FALLBACK
          if (!isOnFallback) {
            shouldFallback = true;
            turnState.hasContentBlockError = true;

            if (isSafetyError && onSafetyError) {
              onSafetyError(aiName, MODEL_CONFIG.PRIMARY, MODEL_CONFIG.FALLBACK);
            }

            // Chuyển model
            currentModel = MODEL_CONFIG.FALLBACK;
            fallbackRetryCount = 0;

            // Thoát vòng lặp retry PRIMARY, sang vòng lặp retry FALLBACK
            break;
          } else {
            // ❌ Cả FALLBACK cũng fail → Ném error công khai
            turnState.modelsUsed.push({
              ai: aiName,
              model: currentModel,
              attempts: retryCount + 1,
              error: isSafetyError
                ? `Content blocked by ${MODEL_CONFIG.FALLBACK}`
                : `Error after retries on ${MODEL_CONFIG.FALLBACK}`,
            });

            throw new Error(
              `[${aiName}] Failed after ${retryCount + 1} retries on ${currentModel}. ` +
              `${isSafetyError ? 'Content blocked' : 'API Error'}. ` +
              `Original error: ${error.message}`
            );
          }
        }
      }
    }

    // Nếu vừa chuyển sang FALLBACK, vòng lặp FALLBACK sẽ tiếp tục ở đầu
    // và cố gắng retry trên FALLBACK
  }
}

// ============================================================
// 5. HỖ TRỢ CÓ LÙ CHUYÊN BIỆT VỚI TEMPERATURE
// ============================================================

/**
 * Cấu hình nhiệt độ cho từng AI
 * (Để giữ nguyên khi fallback)
 */
export const AI_TEMPERATURE_CONFIG: Record<string, number> = {
  AI_WORLD_BUILDER_0: 1.2,
  AI_WORLD_BUILDER_1: 1.2,
  AI_CONTEXT_BUILDER_1A: 0.8,
  AI_WRITER: 1.0,
  AI_AUDITOR: 0.3,
  AI_RADAR: 0.2,
  AI_DIALOGUE_GENERATOR: 1.1,
  AI_ACTION_ANALYZER: 0.5,
  AI_ECONOMY_MANAGER: 0.4,
  AI_LORE_KEEPER: 0.7,
  AI_NPC_BEHAVIOUR: 0.9,
};

/**
 * Lấy temperature cho một AI cụ thể
 */
export function getAITemperature(aiName: string): number {
  return AI_TEMPERATURE_CONFIG[aiName] ?? MODEL_CONFIG.DEFAULT_TEMPERATURE;
}

// ============================================================
// 6. HELPER: LƯU GHI TRẠNG THÁI LƯỢT VÀO SESSION
// ============================================================

/**
 * Serialize turnState để lưu vào Redux/sessionStorage
 */
export function serializeTurnState(turnState: TurnState): string {
  return JSON.stringify(turnState);
}

/**
 * Deserialize từ chuỗi JSON
 */
export function deserializeTurnState(json: string): TurnState {
  return JSON.parse(json);
}

/**
 * Thiết lập model mặc định cho toàn bộ lượt
 * (Gọi sau khi gặp lỗi để đánh dấu phần còn lại dùng FALLBACK)
 */
export function markTurnAsContentBlocked(turnState: TurnState): void {
  turnState.hasContentBlockError = true;
  turnState.currentModel = MODEL_CONFIG.FALLBACK;
}

/**
 * Reset lượt mới (bắt đầu lại với PRIMARY model)
 */
export function resetTurnForNewRound(turnState: TurnState, newTurnId: number): TurnState {
  return createInitialTurnState(newTurnId);
}

/**
 * Lấy báo cáo về các AI đã chạy trong lượt này
 */
export function getTurnSummary(turnState: TurnState): string {
  const report = turnState.modelsUsed
    .map(
      (item) =>
        `${item.ai}: ${item.model} (${item.attempts} lần thử)${
          item.error ? ` - LỖI: ${item.error}` : ''
        }`
    )
    .join('\n');

  return (
    `=== BÁOCÁO LƯỢT #${turnState.turnId} ===\n` +
    `Trạng thái: ${turnState.hasContentBlockError ? '⚠️ Có lỗi Content Block' : '✅ Bình thường'}\n` +
    `Model hiện tại: ${turnState.currentModel}\n` +
    `\n${report}`
  );
}
