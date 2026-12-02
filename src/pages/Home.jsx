import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Header from '../components/Header.jsx';
import Icon from '../components/Icon.jsx';
import { setCurrentFile, getRecent, addRecent, clearRecent, fmtSize, timeAgo } from '../lib/fileStore.js';

const MAX_BYTES = 50 * 1024 * 1024;

export default function Home() {
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [recent, setRecent] = useState(getRecent());

  const triggerUpload = (accept = '.pdf,.docx') => {
    inputRef.current.accept = accept;
    inputRef.current.click();
  };

  const handleFile = (file) => {
    if (!file) return;
    const lower = file.name.toLowerCase();
    const isPdf = lower.endsWith('.pdf');
    const isDocx = lower.endsWith('.docx');
    if (!isPdf && !isDocx) return setError(`Unsupported file: ${file.name}. Choose a .pdf or .docx file.`);
    if (file.size > MAX_BYTES) return setError('That file is over 50 MB. Choose a smaller file.');
    setError('');
    setCurrentFile(file);
    addRecent(file, isPdf ? 'pdf' : 'docx');
    navigate(isPdf ? '/pdf-editor' : '/word-editor');
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    handleFile(e.dataTransfer?.files?.[0]);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Header onUpload={triggerUpload} />
      <input ref={inputRef} type="file" accept=".pdf,.docx" className="sr-only"
        onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = ''; }} />

      <main className="flex-1">
        <section className="bg-light-surface border-b border-light-outline-variant py-gutter-xl md:py-section">
          <div className="max-w-5xl mx-auto px-gutter-md md:px-gutter-lg text-center flex flex-col items-center gap-gutter-lg">
            <div className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container">
              <Icon name="lock" size={16} />
              <span className="font-label text-label-md">No account required • Processed locally in your browser</span>
            </div>

            <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance max-w-3xl">
              Edit PDF and Word documents free, right in your browser.
            </h1>
            <p className="font-body text-body-lg text-light-on-surface-variant text-pretty max-w-2xl">
              Annotate, cover-and-replace text, run OCR on scanned PDFs, or edit DOCX documents with full rich-text
              formatting—without subscriptions or uploads to third-party servers.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-gutter-md">
              <button type="button" onClick={() => triggerUpload('.pdf')}
                className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors cursor-pointer">
                <Icon name="picture_as_pdf" /><span className="font-label text-label-lg">Upload PDF</span>
              </button>
              <button type="button" onClick={() => triggerUpload('.docx')}
                className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-surface text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low transition-colors cursor-pointer">
                <Icon name="description" className="text-light-primary" /><span className="font-label text-label-lg">Upload Word (.docx)</span>
              </button>
            </div>

            <div tabIndex={0} role="button"
              aria-label="Drag and drop a PDF or Word document here, or click to browse"
              onClick={() => triggerUpload('.pdf,.docx')}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); triggerUpload('.pdf,.docx'); } }}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={`w-full max-w-3xl mt-gutter-sm p-gutter-xl rounded-md border-2 border-dashed transition-colors cursor-pointer flex flex-col items-center gap-gutter-sm ${
                dragging ? 'border-light-primary bg-light-secondary-container' : 'border-light-outline-variant bg-light-surface-container-low hover:border-light-primary'
              }`}>
              <div className="w-12 h-12 rounded-full bg-light-surface border border-light-outline-variant flex items-center justify-center text-light-primary">
                <Icon name="upload_file" size={24} />
              </div>
              <p className="font-headline text-title-lg">Drop your PDF or DOCX file here</p>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Supports <span className="font-mono text-mono-sm text-light-on-surface">.pdf</span> and{' '}
                <span className="font-mono text-mono-sm text-light-on-surface">.docx</span> up to 50 MB
              </p>
            </div>

            {error && (
              <div role="alert" className="w-full max-w-3xl p-gutter-md rounded border border-light-error bg-light-error-container text-light-error font-body text-body-md text-left">
                {error}
              </div>
            )}
          </div>
        </section>

        <section className="max-w-6xl mx-auto px-gutter-md md:px-gutter-lg py-gutter-xl">
          <div className="flex items-center justify-between gap-gutter-md mb-gutter-lg">
            <div>
              <h2 className="font-headline text-headline-md">Recent local documents</h2>
              <p className="font-body text-body-md text-light-on-surface-variant">Only file names are stored in your browser. Re-upload a file to keep editing it.</p>
            </div>
            <button type="button" onClick={() => { clearRecent(); setRecent([]); }}
              className="font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface cursor-pointer">
              Clear history
            </button>
          </div>

          {recent.length === 0 ? (
            <div className="p-gutter-lg rounded-md border border-light-outline-variant bg-light-surface text-center font-body text-body-md text-light-outline">
              No recent local documents. Upload a PDF or Word file above to begin.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
              {recent.map((r) => (
                <article key={r.name} className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-md h-full">
                  <header className="flex items-start justify-between gap-gutter-sm">
                    <div className="flex items-start gap-gutter-sm min-w-0">
                      <Icon name={r.type === 'pdf' ? 'picture_as_pdf' : 'description'} className={r.type === 'pdf' ? 'text-light-tertiary mt-gutter-xs' : 'text-light-primary mt-gutter-xs'} size={22} />
                      <div className="min-w-0">
                        <h3 className="font-body text-title-md truncate">{r.name}</h3>
                        <p className="font-mono text-mono-sm text-light-on-surface-variant">{fmtSize(r.size)}</p>
                      </div>
                    </div>
                    <span className="px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm uppercase">{r.type}</span>
                  </header>
                  <footer className="flex items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                    <span className="font-label text-label-sm text-light-on-surface-variant">Opened {timeAgo(r.at)}</span>
                    <Link to={r.type === 'pdf' ? '/pdf-editor' : '/word-editor'} className="font-label text-label-lg text-light-primary hover:underline">
                      {r.type === 'pdf' ? 'Open PDF Editor' : 'Open Word Editor'}
                    </Link>
                  </footer>
                </article>
              ))}
            </div>
          )}
        </section>

        <section id="formats" className="bg-light-surface border-t border-b border-light-outline-variant py-gutter-xl">
          <div className="max-w-6xl mx-auto px-gutter-md md:px-gutter-lg">
            <div className="mb-gutter-lg max-w-2xl">
              <h2 className="font-headline text-headline-md mb-gutter-xs">Built for honest, reliable document editing</h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Clear separation between overlay-based PDF editing and native rich-text Word editing, powered by open-source libraries.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-stretch">
              <FeatureCard icon="picture_as_pdf" title="PDF Editor (.pdf)" stack="PDF.js + pdf-lib + Tesseract.js" items={[
                'Cover-and-replace whiteout boxes + replacement text',
                'Highlights and text annotations',
                'Client-side OCR text extraction for scanned pages',
                'Preserves original page dimensions',
              ]} />
              <FeatureCard icon="description" title="Word Editor (.docx)" stack="Mammoth.js + Tiptap + docx" items={[
                'Edit headings, paragraphs, bold, italic, underline, and colors',
                'Create and modify bullet lists, numbered lists, and tables',
                'Insert and remove PNG/JPG/JPEG images',
                'Clear warning when complex Word layouts simplify',
              ]} />
            </div>
          </div>
        </section>
      </main>

      <footer id="privacy" className="bg-light-surface py-gutter-lg border-t border-light-outline-variant">
        <div className="max-w-6xl mx-auto px-gutter-md md:px-gutter-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-gutter-md">
          <div className="flex items-start gap-gutter-sm max-w-2xl">
            <Icon name="verified_user" className="text-light-primary mt-gutter-xs" />
            <p className="font-body text-body-md text-light-on-surface-variant">
              <strong className="text-light-on-surface">Privacy First:</strong> FreeDoc Editor processes PDF and DOCX files directly inside your browser. Your files are never uploaded to a server.
            </p>
          </div>
          <div className="flex items-center gap-gutter-md font-label text-label-md text-light-on-surface-variant">
            <span>Open-Source Stack</span><span>•</span><span>Free Forever</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

function FeatureCard({ icon, title, stack, items }) {
  return (
    <article className="bg-light-surface-container-low border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md h-full">
      <header className="flex items-center gap-gutter-sm">
        <div className="w-10 h-10 rounded bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
          <Icon name={icon} />
        </div>
        <div>
          <h3 className="font-headline text-title-lg">{title}</h3>
          <p className="font-label text-label-md text-light-on-surface-variant">{stack}</p>
        </div>
      </header>
      <ul className="flex flex-col gap-gutter-xs font-body text-body-md text-light-on-surface-variant">
        {items.map((t) => (
          <li key={t} className="flex items-center gap-gutter-xs"><Icon name="check" size={16} className="text-light-primary" />{t}</li>
        ))}
      </ul>
    </article>
  );
}
