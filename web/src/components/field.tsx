// Form controls on the design tokens: a labelled Field wrapper with its error message, and
// Input / Select / Textarea that share one look (surface-2 fill, line border, 10px radius).
import type { ComponentProps, ReactNode } from 'react';

const controlClass =
  'w-full rounded-btn border bg-surface-2 px-4 text-body-lg text-ink placeholder:text-ink-3 transition-colors duration-150 hover:border-ink-3 disabled:opacity-60';

function borderFor(invalid?: boolean) {
  return invalid ? 'border-danger' : 'border-line';
}

export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
  className = '',
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <label htmlFor={htmlFor} className="tag-mono text-[13px] text-ink-2">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-[14px] text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[14px] text-ink-3">{hint}</p>
      ) : null}
    </div>
  );
}

type InvalidProp = { invalid?: boolean };

export function Input({ invalid, className = '', ...props }: ComponentProps<'input'> & InvalidProp) {
  return <input aria-invalid={invalid || undefined} className={`h-12 ${controlClass} ${borderFor(invalid)} ${className}`} {...props} />;
}

export function Select({ invalid, className = '', children, ...props }: ComponentProps<'select'> & InvalidProp) {
  return (
    <select aria-invalid={invalid || undefined} className={`h-12 ${controlClass} ${borderFor(invalid)} ${className}`} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ invalid, className = '', ...props }: ComponentProps<'textarea'> & InvalidProp) {
  return (
    <textarea aria-invalid={invalid || undefined} className={`min-h-28 py-3 ${controlClass} ${borderFor(invalid)} ${className}`} {...props} />
  );
}

/** A form-level error, for problems that don't belong to one field (like a wrong password). */
export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-btn border border-danger px-4 py-3 text-danger">
      {message}
    </p>
  );
}
