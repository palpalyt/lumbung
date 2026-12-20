// A tiny shake for forms submitted with errors, using the browser's Web Animations API.
// Skipped when the user's system asks for reduced motion.
import { useCallback, useRef } from 'react';

export function useShake<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const shake = useCallback(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ref.current?.animate(
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(-6px)' },
        { transform: 'translateX(5px)' },
        { transform: 'translateX(-3px)' },
        { transform: 'translateX(0)' },
      ],
      { duration: 260, easing: 'ease-out' },
    );
  }, []);
  return [ref, shake] as const;
}
