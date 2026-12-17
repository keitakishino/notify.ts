// 非同期処理（LLM 呼び出しなど）を包み、完了・失敗をトースト通知する。SDK には依存しない。
import { notify } from "./notify.js";

export type WithNotifyOptions = {
  // 所要時間がこの秒数未満なら通知しない（短い呼び出しで通知が増えるのを防ぐ）。既定は 0（常に通知）
  minSeconds?: number;
};

export async function withNotify<T>(label: string, fn: () => Promise<T>, options: WithNotifyOptions = {}): Promise<T> {
  const minSeconds = options.minSeconds ?? 0;
  const start = Date.now();
  const seconds = () => Math.round((Date.now() - start) / 1000);
  try {
    const result = await fn();
    if (seconds() >= minSeconds) notify(`${label}: 完了`, `${seconds()}秒`);
    return result;
  } catch (e) {
    notify(`${label}: 失敗`, e instanceof Error ? e.message : String(e));
    throw e;
  }
}
