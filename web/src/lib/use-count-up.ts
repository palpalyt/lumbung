// Counts a number up from 0 when it first appears (the dashboard stat cards), and jumps
// straight to it when the user's system asks for reduced motion.
import { animate, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';

export function useCountUp(target: number, duration = 0.8): number {
  const reduceMotion = useReducedMotion();
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (reduceMotion) return;
    const controls = animate(0, target, { duration, ease: 'easeOut', onUpdate: (latest) => setValue(Math.round(latest)) });
    return () => controls.stop();
  }, [target, duration, reduceMotion]);

  return reduceMotion ? target : value;
}
