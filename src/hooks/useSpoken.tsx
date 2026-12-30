import { useCallback, useState, type ReactNode } from 'react';

/** Says what `say` is given to a screen reader, also when it is the same as before. */
export function useSpoken() {
  const [spoken, setSpoken] = useState<{ count: number; text: ReactNode }>({ count: 0, text: '' });
  const say = useCallback((text: ReactNode) => setSpoken(({ count }) => ({ count: count + 1, text })), []);
  const region = (
    <p role="status" className="sr-only">
      <span key={spoken.count}>{spoken.text}</span>
    </p>
  );
  return { region, say };
}
