// Form controls on the design tokens: a labelled Field wrapper with its error message, and
// Input / Select / Textarea that share one look (surface-2 fill, line border, 10px radius).
import type { ComponentProps, ReactNode } from 'react';

const controlClass =
  'w-full rounded-btn border bg-bg px-3 text-body text-ink placeholder:text-ink-3 transition-colors duration-150 hover:border-ink-3 disabled:opacity-60';

function borderFor(invalid?: boolean) {
  return invalid ? 'border-danger' : 'border-line-soft';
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
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[13px] text-ink-3">{hint}</p>
      ) : null}
    </div>
  );
}

type InvalidProp = { invalid?: boolean };

export function Input({ invalid, className = '', ...props }: ComponentProps<'input'> & InvalidProp) {
  return <input aria-invalid={invalid || undefined} className={`h-10 ${controlClass} ${borderFor(invalid)} ${className}`} {...props} />;
}

export function Select({ invalid, className = '', children, ...props }: ComponentProps<'select'> & InvalidProp) {
  return (
    <select aria-invalid={invalid || undefined} className={`h-10 ${controlClass} ${borderFor(invalid)} ${className}`} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ invalid, className = '', ...props }: ComponentProps<'textarea'> & InvalidProp) {
  return (
    <textarea aria-invalid={invalid || undefined} className={`min-h-24 py-2.5 ${controlClass} ${borderFor(invalid)} ${className}`} {...props} />
  );
}

/** A form-level error, for problems that don't belong to one field (like a wrong password). */
export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-btn border border-danger px-3 py-2.5 text-danger">
      {message}
    </p>
  );
}
