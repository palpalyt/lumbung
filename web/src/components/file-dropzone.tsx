// Drag-and-drop (or click to choose) file picker with previews. It checks type and size in the
// browser for quick feedback; the API checks them again because the browser can't be trusted.
import { useEffect, useState, type DragEvent } from 'react';
import { CloseIcon, FileIcon, UploadIcon } from './icons';

export interface DropzoneRules {
  accept: string[];
  maxBytes: number;
  maxFiles: number;
  label: string;
}

export const IMAGE_RULES: DropzoneRules = {
  accept: ['image/jpeg', 'image/png', 'image/webp'],
  maxBytes: 2 * 1024 * 1024,
  maxFiles: 5,
  label: 'JPEG, PNG or WebP, up to 2 MB each',
};

export const DOCUMENT_RULES: DropzoneRules = {
  accept: ['application/pdf', 'image/jpeg', 'image/png'],
  maxBytes: 5 * 1024 * 1024,
  maxFiles: 1,
  label: 'PDF, JPEG or PNG, up to 5 MB',
};

function Preview({ file, onRemove }: { file: File; onRemove: () => void }) {
  // Read the local image as a data URL so it can be previewed before it's uploaded.
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => setUrl(reader.result as string);
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file]);

  return (
    <li className="relative flex items-center gap-3 rounded-card bg-surface p-2 pr-12">
      {url ? (
        <img src={url} alt="" className="size-14 rounded-tile object-cover" />
      ) : (
        <span className="flex size-14 items-center justify-center rounded-tile bg-dark text-accent">
          <FileIcon />
        </span>
      )}
      <span className="min-w-0 truncate text-[14px] text-ink">{file.name}</span>
      <button
        type="button"
        aria-label={`Remove ${file.name}`}
        onClick={onRemove}
        className="absolute top-1/2 right-1 flex size-11 -translate-y-1/2 items-center justify-center rounded-btn text-ink-2 hover:text-danger"
      >
        <CloseIcon />
      </button>
    </li>
  );
}

export function FileDropzone({
  files,
  onChange,
  rules,
  remainingSlots = rules.maxFiles,
  id,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  rules: DropzoneRules;
  remainingSlots?: number;
  id: string;
}) {
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function addFiles(list: FileList | null) {
    if (!list) return;
    const incoming = Array.from(list);
    const bad = incoming.find((f) => !rules.accept.includes(f.type));
    const tooBig = incoming.find((f) => f.size > rules.maxBytes);
    if (bad) return setError(`${bad.name} is not allowed. Use ${rules.label}.`);
    if (tooBig) return setError(`${tooBig.name} is too large. Use ${rules.label}.`);
    const next = [...files, ...incoming];
    if (next.length > remainingSlots) return setError(`You can add ${remainingSlots} more file${remainingSlots === 1 ? '' : 's'}.`);
    setError(null);
    onChange(next);
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    addFiles(event.dataTransfer.files);
  }

  const full = files.length >= remainingSlots;

  return (
    <div className="flex flex-col gap-3">
      {!full && (
        <label
          htmlFor={id}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-card border border-dashed px-6 py-8 text-center transition-colors duration-150 ${
            dragging ? 'border-accent-strong bg-surface' : 'border-line hover:bg-surface'
          }`}
        >
          <UploadIcon size={22} />
          <span className="text-ink">Drop files here or choose from your device</span>
          <span className="text-[14px] text-ink-3">{rules.label}</span>
          <input
            id={id}
            type="file"
            className="sr-only"
            multiple={rules.maxFiles > 1}
            accept={rules.accept.join(',')}
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </label>
      )}
      {error && (
        <p role="alert" className="text-[14px] text-danger">
          {error}
        </p>
      )}
      {files.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {files.map((file, index) => (
            <Preview key={`${file.name}-${index}`} file={file} onRemove={() => onChange(files.filter((_, i) => i !== index))} />
          ))}
        </ul>
      )}
    </div>
  );
}
