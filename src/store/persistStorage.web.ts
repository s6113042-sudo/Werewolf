import type { StateStorage } from 'zustand/middleware';

/** 網頁版直接使用 localStorage，重新整理後仍可繼續對局與讀取紀錄。 */
export const gamePersistStorage: StateStorage = {
  getItem: async name => {
    try {
      return globalThis.localStorage?.getItem(name) ?? null;
    } catch {
      return null;
    }
  },
  setItem: async (name, value) => {
    try {
      globalThis.localStorage?.setItem(name, value);
    } catch {
      // 無痕模式或配額滿時略過，不中斷主持流程。
    }
  },
  removeItem: async name => {
    try {
      globalThis.localStorage?.removeItem(name);
    } catch {
      // 同上。
    }
  },
};
