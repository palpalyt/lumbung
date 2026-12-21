// A segmented control for filters (All / In stock / Low ...). The pink highlight slides between
// options (shared layoutId), so it's clear which one is active without reading every label.
import { motion } from 'motion/react';
import { useId } from 'react';

export function PillTabs<T extends string>({
  options,
  value,
  onChange,
  label,
  onDark = false,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  onDark?: boolean;
}) {
  const layoutId = useId();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      // Never wraps: on narrow screens the row scrolls sideways instead of breaking into two lines.
      className={`inline-flex max-w-full shrink-0 gap-0.5 overflow-x-auto rounded-full p-1 [scrollbar-width:none] ${onDark ? 'bg-dark-2' : 'bg-surface-2'}`}
    >
      {options.map((option) => {
        const active = option.value === value;
        const idle = onDark ? 'text-on-dark-2 hover:text-on-dark' : 'text-ink-2 hover:text-ink';
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={`relative h-8 shrink-0 whitespace-nowrap rounded-full px-3.5 label-mono transition-colors duration-150 ${active ? 'text-ink' : idle}`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-full bg-accent"
                transition={{ type: 'spring', bounce: 0.15, duration: 0.3 }}
              />
            )}
            {/* z-10 keeps every label above the highlight while it slides past other buttons. */}
            <span className="relative z-10">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
