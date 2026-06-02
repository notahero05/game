/**
 * ========================================================
 * GAME AI INTEGRATION WRAPPER V1.0
 * Kết nối fallback system với các AI trong game
 * ========================================================
 */

import {
  callGeminiWithFallback,
  createInitialTurnState,
  resetTurnForNewRound,
  getTurnSummary,
  getAITemperature,
  serializeTurnState,
  deserializeTurnState,
  markTurnAsContentBlocked,
  type TurnState,
} from './gemini-fallback-system-v2';

// ============================================================
// 1. TRẠNG THÁI LƯỢT TOÀN CỤC (Global Turn State)
// ============================================================

let globalTurnState: TurnState = createInitialTurnState(0);

/**
 * Khởi tạo lượt mới khi bắt đầu ván chơi
 */
export function initializeTurn(turnId: number): void {
  globalTurnState = createInitialTurnState(turnId);
  console.log(`🎮 [TURN ${turnId}] Initialized with PRIMARY model`);
}

/**
 * Advance sang lượt tiếp theo
 */
export function advanceToNextTurn(nextTurnId: number): void {
  globalTurnState = resetTurnForNewRound(globalTurnState, nextTurnId);
  console.log(`🎮 [TURN ${nextTurnId}] Reset to PRIMARY model`);
}

/**
 * Lấy trạng thái lượt hiện tại
 */
export function getCurrentTurnState(): TurnState {
  return globalTurnState;
}

/**
 * Lấy báo cáo chi tiết lượt
 */
export function getTurnReport(): string {
  return getTurnSummary(globalTurnState);
}

// ============================================================
// 2. WRAPPER HÀM GỌI AI
// ============================================================

/**
 * Interface cấu hình chung cho các hàm gọi AI
 */
export interface AICallOptions {
  apiKey: string;
  systemPrompt: string;
  userMessage: string;
  aiName: string;
  temperature?: number;
}

/**
 * Hàm tổng quát: Gọi AI với fallback tự động
 */
export async function callAI(options: AICallOptions): Promise<string> {
  const {
    apiKey,
    systemPrompt,
    userMessage,
    aiName,
    temperature,
  } = options;

  const temp = temperature || getAITemperature(aiName);

  try {
    const result = await callGeminiWithFallback({
      apiKey,
      systemPrompt,
      userMessage,
      aiName,
      turnState: globalTurnState,
      temperature: temp,
      onSafetyError: (ai, primary, fallback) => {
        console.warn(
          `⚠️ [${ai}] Safety block on ${primary}, switching to ${fallback}`
        );
      },
      onRetry: (ai, model, attempt, reason) => {
        console.log(
          `🔄 [${ai}] Retrying ${model} (attempt ${attempt}) - ${reason}`
        );
      },
    });

    return result;
  } catch (error) {
    console.error(`❌ [${aiName}] Failed:`, error);
    throw error;
  }
}

// ============================================================
// 3. HÀM WRAPPER CHO TỪNG AI CỤ THỂ
// ============================================================

/**
 * AI_WORLD_BUILDER_0: Build thế giới
 */
export async function callWorldBuilder0(
  apiKey: string,
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  return callAI({
    apiKey,
    systemPrompt,
    userMessage,
    aiName: 'AI_WORLD_BUILDER_0',
  });
}

/**
 * AI_WORLD_BUILDER_1: Build thế giới (phần 2)
 */
export async function callWorldBuilder1(
  apiKey: string,
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  return callAI({
    apiKey,
    systemPrompt,
    userMessage,
    aiName: 'AI_WORLD_BUILDER_1',
  });
}

/**
 * AI_CONTEXT_BUILDER_1A: Build bối cảnh
 */
export async function callContextBuilder1A(
  apiKey: string,
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  return callAI({
    apiKey,
    systemPrompt,
    userMessage,
    aiName: 'AI_CONTEXT_BUILDER_1A',
  });
}

/**
 * AI_WRITER: Nhà văn chính
 */
export async function callWriter(
  apiKey: string,
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  return callAI({
    apiKey,
    systemPrompt,
    userMessage,
    aiName: 'AI_WRITER',
  });
}

/**
 * AI_AUDITOR: Kiểm toán
 */
export async function callAuditor(
  apiKey: string,
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  return callAI({
    apiKey,
    systemPrompt,
    userMessage,
    aiName: 'AI_AUDITOR',
  });
}

/**
 * AI_RADAR: Kiểm toán nền
 */
export async function callRadar(
  apiKey: string,
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  return callAI({
    apiKey,
    systemPrompt,
    userMessage,
    aiName: 'AI_RADAR',
  });
}

/**
 * AI_DIALOGUE_GENERATOR: Tạo hội thoại
 */
export async function callDialogueGenerator(
  apiKey: string,
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  return callAI({
    apiKey,
    systemPrompt,
    userMessage,
    aiName: 'AI_DIALOGUE_GENERATOR',
  });
}

/**
 * AI_ACTION_ANALYZER: Phân tích hành động
 */
export async function callActionAnalyzer(
  apiKey: string,
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  return callAI({
    apiKey,
    systemPrompt,
    userMessage,
    aiName: 'AI_ACTION_ANALYZER',
  });
}

/**
 * AI_ECONOMY_MANAGER: Quản lý kinh tế
 */
export async function callEconomyManager(
  apiKey: string,
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  return callAI({
    apiKey,
    systemPrompt,
    userMessage,
    aiName: 'AI_ECONOMY_MANAGER',
  });
}

/**
 * AI_LORE_KEEPER: Giữ gìn lore
 */
export async function callLoreKeeper(
  apiKey: string,
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  return callAI({
    apiKey,
    systemPrompt,
    userMessage,
    aiName: 'AI_LORE_KEEPER',
  });
}

/**
 * AI_NPC_BEHAVIOUR: Hành vi NPC
 */
export async function callNpcBehaviour(
  apiKey: string,
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  return callAI({
    apiKey,
    systemPrompt,
    userMessage,
    aiName: 'AI_NPC_BEHAVIOUR',
  });
}

// ============================================================
// 4. SERIALIZE/DESERIALIZE TURN STATE (LƯU SESSION)
// ============================================================

/**
 * Lưu trạng thái lượt vào localStorage
 */
export function saveTurnStateToLocalStorage(key: string = 'gameTurnState'): void {
  const serialized = serializeTurnState(globalTurnState);
  localStorage.setItem(key, serialized);
}

/**
 * Load trạng thái lượt từ localStorage
 */
export function loadTurnStateFromLocalStorage(key: string = 'gameTurnState'): void {
  const stored = localStorage.getItem(key);
  if (stored) {
    globalTurnState = deserializeTurnState(stored);
    console.log(`📂 Loaded turn state from localStorage:`, globalTurnState);
  }
}

/**
 * Xóa trạng thái lượt từ localStorage
 */
export function clearTurnStateFromLocalStorage(key: string = 'gameTurnState'): void {
  localStorage.removeItem(key);
}

// ============================================================
// 5. UTILITIES
// ============================================================

/**
 * Export turn state để debug
 */
export function debugTurnState(): void {
  console.group('🔍 TURN STATE DEBUG');
  console.log('Current Turn ID:', globalTurnState.turnId);
  console.log('Current Model:', globalTurnState.currentModel);
  console.log('Has Content Block Error:', globalTurnState.hasContentBlockError);
  console.log('Models Used:', globalTurnState.modelsUsed);
  console.groupEnd();
}
