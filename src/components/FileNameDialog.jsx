import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';

/** Removes illegal filename characters and any extension the user typed, then adds `ext`. */
export function buildFileName(raw, ext) {
  const base = (raw || '')
    .trim()
    .replace(/\.(pdf|docx)$/i, '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '')
    .trim()
    .slice(0, 120);
  return base ? base + ext : '';
}

function NameDialog({ defaultName, ext, onDone }) {
  const [value, setValue] = useState(defaultName);
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const finalName = buildFileName(value, ext);
  const confirm = () => { if (finalName) onDone(finalName); };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-gutter-md" onClick={() => onDone(null)}>
      <div role="dialog" aria-modal="true" aria-labelledby="fname-title" onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-light-surface rounded-md border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center gap-gutter-sm">
          <span className="w-9 h-9 rounded bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center">
            <Icon name="download" size={20} />
          </span>
          <h2 id="fname-title" className="font-headline text-title-lg">Name your file</h2>
        </div>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-light-on-surface">File name</span>
          <div className="flex items-stretch rounded border border-light-outline-variant focus-within:border-light-primary focus-within:ring-1 focus-within:ring-light-primary overflow-hidden">
            <input ref={inputRef} type="text" value={value} maxLength={120}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); confirm(); }
                if (e.key === 'Escape') onDone(null);
              }}
              placeholder="Enter file name"
              className="flex-1 min-w-0 border-0 focus:ring-0 bg-light-surface font-body text-body-md" />
            <span className="px-gutter-md flex items-center bg-light-surface-container-low font-mono text-mono-sm text-light-on-surface-variant">{ext}</span>
          </div>
          {!finalName && <span className="font-label text-label-sm text-light-error">Please enter a file name.</span>}
        </label>

        <div className="flex justify-end gap-gutter-sm">
          <button type="button" onClick={() => onDone(null)}
            className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-lg cursor-pointer">Cancel</button>
          <button type="button" onClick={confirm} disabled={!finalName}
            className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg disabled:opacity-40 cursor-pointer">Download</button>
        </div>
      </div>
    </div>
  );
}

/**
 * const { askName, dialog } = useFileNamePrompt('.pdf');
 * const name = await askName('my-file');   // -> 'my-file.pdf' or null if cancelled
 * ...and render {dialog} somewhere in the component.
 */
export default function useFileNamePrompt(ext) {
  const [req, setReq] = useState(null);

  const askName = useCallback((defaultName) => new Promise((resolve) => {
    setReq({ defaultName: (defaultName || '').replace(/\.(pdf|docx)$/i, ''), resolve });
  }), []);

  const dialog = req ? (
    <NameDialog defaultName={req.defaultName} ext={ext}
      onDone={(name) => { req.resolve(name); setReq(null); }} />
  ) : null;

  return { askName, dialog };
}