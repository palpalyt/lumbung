// A modal built on the native <dialog> element: the browser handles focus trapping and Esc.
import { useEffect, useRef, type ReactNode } from 'react';

export function Dialog({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={title}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-section bg-bg p-0 text-ink-2 backdrop:bg-dark/60"
    >
      {open && (
        <div className="flex flex-col gap-4 p-6">
          <h2 className="text-heading font-medium">{title}</h2>
          {children}
        </div>
      )}
    </dialog>
  );
}
