import { useDisplay } from '../display';
import { useHotkeys } from './useHotkeys';

/** Keys that type a character. They work only where `ShortcutTip` shows its switch, and only while it is on. */
export function useShortcuts(handler: (e: KeyboardEvent) => void) {
  const { shortcuts } = useDisplay();
  useHotkeys((e) => {
    if (shortcuts && window.matchMedia('(any-pointer: fine)').matches) handler(e);
  });
}
