import { logHandled } from './log';
/**
 * A tiny "something changed" signal. api.ts functions call emitDataChanged() after
 * they change tasks or assets; listeners (e.g. the reminder scheduler) react to it.
 * Screens don't need it: they reload when focused (see use-query.ts).
 */
type Listener = () => void;

const listeners = new Set<Listener>();

export function onDataChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitDataChanged(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch (e) {
      logHandled('data-changed listener failed', e);
    }
  }
}
