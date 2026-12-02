import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from './Icon.jsx';

/**
 * Logo button for editor pages.
 * - No unsaved edits  -> goes straight to Home.
 * - Unsaved edits     -> asks: Save and go home / Discard and go home / Cancel.
 * `onSave` must return a Promise<boolean> (true = saved OK).
 */
export default function EditorLogo({ dirty, fileName, onSave }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Warn on browser refresh / tab close while there are unsaved edits
  useEffect(() => {
    if (!dirty) return;
    const handler = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const goHome = () => navigate('/');
  const onLogoClick = () => (dirty ? setOpen(true) : goHome());

  const saveAndLeave = async () => {
    setSaving(true);
    const ok = await onSave();
    setSaving(false);
    if (ok) goHome(); else setOpen(false);
  };

  return (
    <>
      <button type="button" onClick={onLogoClick} aria-label="FreeDoc Editor - back to home"
        className="flex items-center gap-gutter-sm text-light-on-surface cursor-pointer shrink-0">
        <span className="w-8 h-8 rounded bg-light-primary text-light-on-primary flex items-center justify-center">
          <Icon name="edit_document" size={18} />
        </span>
        <span className="hidden md:inline font-headline text-title-md">FreeDoc Editor</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-gutter-md" onClick={() => !saving && setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="leave-title" onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-light-surface rounded-md border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <h2 id="leave-title" className="font-headline text-title-lg">Save changes before leaving?</h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              You have unsaved edits in <strong className="text-light-on-surface">{fileName}</strong>. If you leave without saving, they will be lost.
            </p>
            <div className="flex flex-wrap justify-end gap-gutter-sm">
              <button type="button" disabled={saving} onClick={() => setOpen(false)}
                className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-lg cursor-pointer">Cancel</button>
              <button type="button" disabled={saving} onClick={goHome}
                className="px-gutter-md py-gutter-sm rounded border border-light-error text-light-error hover:bg-light-error-container font-label text-label-lg cursor-pointer">Discard and go home</button>
              <button type="button" disabled={saving} onClick={saveAndLeave}
                className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg cursor-pointer disabled:opacity-60">
                {saving ? 'Saving…' : 'Save and go home'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
