import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const RELOAD_STORAGE_KEY = 'vastra_chunk_reload_at';
const RELOAD_COOLDOWN_MS = 15_000;

export function isChunkLoadError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
        ? error
        : '';
  const lower = message.toLowerCase();
  return (
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('error loading dynamically imported module') ||
    lower.includes('loading chunk') ||
    lower.includes('chunkloaderror') ||
    lower.includes('unable to preload css')
  );
}

interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export function attemptChunkReloadOnce(
  storage: StorageLike | null,
  reload: () => void,
  nowMs: number = Date.now(),
): boolean {
  try {
    if (storage) {
      const prev = Number(storage.getItem(RELOAD_STORAGE_KEY) || '0');
      if (Number.isFinite(prev) && prev > 0 && nowMs - prev < RELOAD_COOLDOWN_MS) {
        return false;
      }
      storage.setItem(RELOAD_STORAGE_KEY, String(nowMs));
    }
  } catch {
    // Ignore storage access errors (e.g., strict private browsing)
  }
  reload();
  return true;
}

export function clearChunkReloadFlag(): void {
  try {
    window.sessionStorage.removeItem(RELOAD_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function lazyWithRetry<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
): LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      return await loader();
    } catch (firstError) {
      if (!isChunkLoadError(firstError)) {
        throw firstError;
      }
      // Retry once after a short delay for transient network blips
      await new Promise((resolve) => setTimeout(resolve, 250));
      try {
        return await loader();
      } catch (secondError) {
        if (typeof window !== 'undefined' && isChunkLoadError(secondError)) {
          attemptChunkReloadOnce(window.sessionStorage, () => window.location.reload());
        }
        throw secondError;
      }
    }
  });
}
