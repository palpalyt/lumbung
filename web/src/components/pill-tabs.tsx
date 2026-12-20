// Pill-shaped filter chips. The pink highlight slides between options (shared layoutId).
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
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const active = option.value === value;
        const idle = onDark ? 'bg-dark-3 text-pill-on-dark' : 'bg-surface-2 text-ink-2 hover:text-ink';
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={`relative h-11 rounded-full px-5 font-mono text-[15px] uppercase tracking-[0.6px] transition-colors duration-150 ${active ? 'text-ink' : idle}`}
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
