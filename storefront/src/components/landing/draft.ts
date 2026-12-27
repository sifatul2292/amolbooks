/** Choices and form text kept for this visit only. */
export const readDraft = <T,>(key: string): T | null => {
  try { return JSON.parse(sessionStorage.getItem(key) || 'null'); } catch { return null; }
};
export const saveDraft = (key: string, value: unknown) => { try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked */ } };
export const dropDraft = (key: string) => { try { sessionStorage.removeItem(key); } catch { /* storage blocked */ } };
