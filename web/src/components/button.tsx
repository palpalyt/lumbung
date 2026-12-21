// Buttons from the design system: primary (pink, at most one per screen), secondary (outlined)
// and danger. `pending` shows progress while saving; `success` briefly pulses a check mark.
import { AnimatePresence, motion } from 'motion/react';
import type { ButtonHTMLAttributes } from 'react';
import { CheckIcon } from './icons';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'dark';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-ink hover:bg-accent-hover',
  secondary: 'border border-line bg-bg text-ink hover:bg-surface-2',
  danger: 'border border-line-soft bg-bg text-danger hover:border-danger',
  dark: 'bg-dark-3 text-pill-on-dark hover:bg-dark-2',
};

export function buttonClass(variant: ButtonVariant = 'primary', size: 'md' | 'sm' = 'md') {
  const height = size === 'md' ? 'h-10 px-4' : 'h-8 px-3';
  return `inline-flex shrink-0 items-center justify-center gap-2 rounded-btn ${height} label-mono select-none whitespace-nowrap transition-[background-color,border-color,transform] duration-150 ease-out active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 ${variants[variant]}`;
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  pending?: boolean;
  pendingLabel?: string;
  success?: boolean;
};

export function Button({
  variant = 'primary',
  size = 'md',
  pending = false,
  pendingLabel = 'Saving…',
  success = false,
  className = '',
  children,
  disabled,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`${buttonClass(variant, size)} ${className}`}
      disabled={disabled || pending}
      aria-busy={pending}
      {...props}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {success ? (
          <motion.span
            key="success"
            className="inline-flex items-center gap-2"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: [0.6, 1.15, 1] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28, ease: 'easeOut' }}
          >
            <CheckIcon /> Saved
          </motion.span>
        ) : (
          <motion.span key="label" className="inline-flex items-center gap-2" exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
            {pending ? pendingLabel : children}
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}
