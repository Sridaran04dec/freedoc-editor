import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';
import Icon from '../components/Icon.jsx';
import EditorLogo from '../components/EditorLogo.jsx';
import useFileNamePrompt from '../components/FileNameDialog.jsx';
import useSeo from '../lib/useSeo.js';
import { getCurrentFile, setCurrentFile, addRecent, download } from '../lib/fileStore.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

const BASE_SCALE = 1.25; // 100% zoom = 1.25 px per PDF point (sharper on screen)
const uid = () => Math.random().toString(36).slice(2, 9);
const hexToRgb = (hex) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};
const FONT_CSS = { sans: '"Instrument Sans", sans-serif', serif: 'Georgia, "Times New Roman", serif', mono: '"Red Hat Mono", monospace' };

const TOOLS = [
  { id: 'select', label: 'Select', icon: 'arrow_selector_tool' },
  { id: 'text', label: 'Add Text', icon: 'text_fields' },
  { id: 'cover', label: 'Cover Box', icon: 'ink_eraser' },
  { id: 'highlight', label: 'Highlight', icon: 'border_color' },
  { id: 'image', label: 'Image', icon: 'image' },
];

export default function PdfEditor() {
  useSeo({
    title: 'Free Online PDF Editor – Add Text, Cover, Highlight & OCR | FreeDoc Editor',
    description: 'Edit PDF files online for free. Add text, cover and replace content, highlight, insert images and run OCR on scanned pages. Runs in your browser, no signup.',
    path: '/pdf-editor',
  });
  const [fileName, setFileName] = useState('document.pdf');
  const [pdf, setPdf] = useState(null);
  const [pageCount, setPageCount] = useState(0);
  const [pageIdx, setPageIdx] = useState(0);
  const [pageSize, setPageSize] = useState({ w: 612, h: 792 });
  const [zoom, setZoom] = useState(100);
  const [tool, setTool] = useState('select');
  const [selectedId, setSelectedId] = useState(null);
  const [doc, setDoc] = useState({ ann: {}, rot: {} });
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [ocrText, setOcrText] = useState('');
  const [ocrBusy, setOcrBusy] = useState(false);
  const [showLeft, setShowLeft] = useState(false);
  const [showRight, setShowRight] = useState(false);
  const [draft, setDraft] = useState(null);
  const [dirty, setDirty] = useState(false);
  const { askName, dialog } = useFileNamePrompt('.pdf');
  const [checked, setChecked] = useState(() => new Set()); // multi-selected pages
  const lastClicked = useRef(null);

  const canvasRef = useRef(null);
  const overlayRef = useRef(null);
  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);
  const bytesRef = useRef(null);
  const docRef = useRef(doc);
  const past = useRef([]);
  const future = useRef([]);

  const scale = (zoom / 100) * BASE_SCALE;
  const rot = doc.rot[pageIdx] || 0;
  const anns = doc.ann[pageIdx] || [];
  const selected = anns.find((a) => a.id === selectedId) || null;
  const toolsLocked = rot !== 0;

  /* ---------- history ---------- */
  const mutate = useCallback((fn, record = true) => {
    setDirty(true);
    const prev = docRef.current;
    if (record) { past.current.push(prev); future.current = []; }
    const next = fn(prev);
    docRef.current = next;
    setDoc(next);
  }, []);
  const undo = () => {
    if (!past.current.length) return;
    future.current.push(docRef.current);
    const p = past.current.pop();
    docRef.current = p; setDoc(p);
  };
  const redo = () => {
    if (!future.current.length) return;
    past.current.push(docRef.current);
    const n = future.current.pop();
    docRef.current = n; setDoc(n);
  };
  const updateAnn = (id, patch, record = true) =>
    mutate((d) => ({ ...d, ann: { ...d.ann, [pageIdx]: (d.ann[pageIdx] || []).map((a) => (a.id === id ? { ...a, ...patch } : a)) } }), record);
  const addAnn = (a) => {
    mutate((d) => ({ ...d, ann: { ...d.ann, [pageIdx]: [...(d.ann[pageIdx] || []), a] } }));
    setSelectedId(a.id);
    setTool('select');
    setStatus('Edited locally');
  };
  const deleteSelected = () => {
    if (!selectedId) return;
    mutate((d) => ({ ...d, ann: { ...d.ann, [pageIdx]: (d.ann[pageIdx] || []).filter((a) => a.id !== selectedId) } }));
    setSelectedId(null);
  };

  /* ---------- load PDF ---------- */
  const loadFile = useCallback(async (file) => {
    setError('');
    try {
      const buf = await file.arrayBuffer();
      bytesRef.current = buf;
      const task = pdfjsLib.getDocument({ data: new Uint8Array(buf.slice(0)) });
      const loaded = await task.promise;
      setPdf(loaded);
      setPageCount(loaded.numPages);
      setPageIdx(0);
      setFileName(file.name);
      docRef.current = { ann: {}, rot: {} };
      setDoc(docRef.current);
      past.current = []; future.current = [];
      setSelectedId(null);
      setChecked(new Set());
      lastClicked.current = null;
      setStatus('Loaded locally');
      setDirty(false);
    } catch (e) {
      setError('Could not open this PDF. It may be corrupted or password-protected.');
    }
  }, []);

  useEffect(() => {
    const f = getCurrentFile();
    if (f && f.name.toLowerCase().endsWith('.pdf')) loadFile(f);
  }, [loadFile]);

  /* ---------- render current page ---------- */
  useEffect(() => {
    if (!pdf) return;
    let task; let cancelled = false;
    (async () => {
      const page = await pdf.getPage(pageIdx + 1);
      if (cancelled) return;
      const base = page.getViewport({ scale: 1, rotation: 0 });
      setPageSize({ w: base.width, h: base.height });
      const vp = page.getViewport({ scale, rotation: 0 });
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(vp.width * dpr);
      canvas.height = Math.floor(vp.height * dpr);
      canvas.style.width = vp.width + 'px';
      canvas.style.height = vp.height + 'px';
      const ctx = canvas.getContext('2d');
      task = page.render({ canvasContext: ctx, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null });
      try { await task.promise; } catch { /* cancelled */ }
    })();
    return () => { cancelled = true; if (task) task.cancel(); };
  }, [pdf, pageIdx, scale]);

  /* ---------- keyboard delete ---------- */
  useEffect(() => {
    const onKey = (e) => {
      const el = document.activeElement;
      const typing = el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
      if (!typing && (e.key === 'Delete' || e.key === 'Backspace')) deleteSelected();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /* ---------- pointer helpers ---------- */
  const toPt = (e) => {
    const r = overlayRef.current.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  };

  const onOverlayDown = (e) => {
    if (!pdf || toolsLocked) return;
    if (e.target !== overlayRef.current) return; // clicked on an annotation
    const p = toPt(e);
    if (tool === 'select') { setSelectedId(null); return; }
    if (tool === 'text') {
      addAnn({ id: uid(), type: 'text', x: p.x, y: p.y, text: 'New text', fontSize: 14, color: '#171D19', font: 'sans', fresh: true });
      return;
    }
    if (tool === 'image') { imageInputRef.current.click(); return; }
    if (tool === 'cover' || tool === 'highlight') {
      overlayRef.current.setPointerCapture(e.pointerId);
      setDraft({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
    }
  };
  const onOverlayMove = (e) => {
    if (!draft) return;
    const p = toPt(e);
    setDraft((d) => ({ ...d, x1: p.x, y1: p.y }));
  };
  const onOverlayUp = () => {
    if (!draft) return;
    const x = Math.min(draft.x0, draft.x1), y = Math.min(draft.y0, draft.y1);
    const w = Math.abs(draft.x1 - draft.x0), h = Math.abs(draft.y1 - draft.y0);
    setDraft(null);
    if (w < 4 || h < 4) return;
    addAnn({ id: uid(), type: tool, x, y, w, h, color: tool === 'cover' ? '#FFFFFF' : '#FFE14D' });
  };

  const startMove = (e, a) => {
    if (tool !== 'select' || toolsLocked) return;
    e.stopPropagation();
    setSelectedId(a.id);
    past.current.push(docRef.current); future.current = [];
    const sx = e.clientX, sy = e.clientY, ox = a.x, oy = a.y;
    const move = (ev) => updateAnn(a.id, { x: ox + (ev.clientX - sx) / scale, y: oy + (ev.clientY - sy) / scale }, false);
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const onImagePicked = (file) => {
    if (!file) return;
    if (!/image\/(png|jpe?g)/.test(file.type)) return setError('Only PNG and JPG images can be placed in a PDF.');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, 220 / img.width);
        addAnn({ id: uid(), type: 'image', x: 48, y: 48, w: img.width * k, h: img.height * k, src: reader.result, mime: file.type });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  /* ---------- OCR ---------- */
  const runOcr = async () => {
    if (!pdf || !canvasRef.current) return;
    setOcrBusy(true); setOcrText('Loading OCR engine… (first run downloads language data)');
    try {
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng', 1, {
        logger: (m) => { if (m.status === 'recognizing text') setOcrText(`Recognizing… ${Math.round(m.progress * 100)}%`); },
      });
      const { data } = await worker.recognize(canvasRef.current);
      await worker.terminate();
      setOcrText(data.text.trim() || 'No text found on this page.');
    } catch (e) {
      setOcrText('OCR failed. Check your internet connection for the first run and try again.');
    }
    setOcrBusy(false);
  };

  /* ---------- export ---------- */
  const exportPdf = async () => {
    if (!bytesRef.current) return false;
    const outName = await askName(fileName);
    if (!outName) return false; // user cancelled
    setStatus('Exporting…');
    try {
      const out = await PDFDocument.load(bytesRef.current, { ignoreEncryption: true });
      const fontCache = {};
      const getFont = async (k) => (fontCache[k] ||= await out.embedFont({ sans: StandardFonts.Helvetica, serif: StandardFonts.TimesRoman, mono: StandardFonts.Courier }[k]));
      let skipped = 0;
      const pages = out.getPages();
      for (let i = 0; i < pages.length; i++) {
        const page = pages[i];
        const H = page.getHeight();
        for (const a of docRef.current.ann[i] || []) {
          if (a.type === 'cover') page.drawRectangle({ x: a.x, y: H - a.y - a.h, width: a.w, height: a.h, color: hexToRgb(a.color) });
          else if (a.type === 'highlight') page.drawRectangle({ x: a.x, y: H - a.y - a.h, width: a.w, height: a.h, color: hexToRgb(a.color), opacity: 0.4 });
          else if (a.type === 'image') {
            const img = a.mime.includes('png') ? await out.embedPng(a.src) : await out.embedJpg(a.src);
            page.drawImage(img, { x: a.x, y: H - a.y - a.h, width: a.w, height: a.h });
          } else if (a.type === 'text') {
            const font = await getFont(a.font);
            a.text.split('\n').forEach((line, li) => {
              try {
                page.drawText(line, { x: a.x, y: H - a.y - a.fontSize * (1 + li * 1.2) + 2, size: a.fontSize, font, color: hexToRgb(a.color) });
              } catch { skipped++; }
            });
          }
        }
        const r = docRef.current.rot[i] || 0;
        if (r) page.setRotation(degrees((page.getRotation().angle + r) % 360));
      }
      const blob = new Blob([await out.save()], { type: 'application/pdf' });
      download(blob, outName);
      setFileName(outName);
      setStatus('Exported PDF');
      setDirty(false);
      if (skipped) setError(`${skipped} line(s) contain characters that standard PDF fonts cannot draw and were skipped.`);
      return true;
    } catch (e) {
      setStatus('');
      setError('Export failed: ' + (e?.message || 'unknown error'));
      return false;
    }
  };

  const onFilePicked = (file) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) return setError('Please choose a .pdf file.');
    setCurrentFile(file); addRecent(file, 'pdf'); loadFile(file);
  };

  /* ---------- multi-select pages + rotate ---------- */
  const togglePage = (i) => setChecked((prev) => { const n = new Set(prev); n.has(i) ? n.delete(i) : n.add(i); return n; });
  // Click anywhere on a thumbnail = toggle its selection (and open it in the main view).
  // Shift + click = select a range from the last clicked page.
  const onThumbClick = (e, i) => {
    if (e.shiftKey && lastClicked.current !== null) {
      const [a, b] = [lastClicked.current, i].sort((x, y) => x - y);
      setChecked((prev) => { const n = new Set(prev); for (let k = a; k <= b; k++) n.add(k); return n; });
    } else {
      togglePage(i);
    }
    lastClicked.current = i;
    setPageIdx(i);
    setSelectedId(null);
  };
  const selectAllPages = () => setChecked(new Set(Array.from({ length: pageCount }, (_, i) => i)));
  const clearPages = () => setChecked(new Set());
  const rotatePages = (delta) => {
    const targets = checked.size ? [...checked] : [pageIdx];
    mutate((d) => {
      const r = { ...d.rot };
      targets.forEach((i) => { r[i] = ((((r[i] || 0) + delta) % 360) + 360) % 360; });
      return { ...d, rot: r };
    });
    setStatus('Edited locally');
  };
  const rotateLabel = checked.size ? `${checked.size} selected page${checked.size > 1 ? 's' : ''}` : 'current page';

  const swapped = rot === 90 || rot === 270;
  const innerW = pageSize.w * scale, innerH = pageSize.h * scale;
  const outerW = swapped ? innerH : innerW, outerH = swapped ? innerW : innerH;
  const pageStyle = useMemo(() => ({ width: innerW, height: innerH, left: (outerW - innerW) / 2, top: (outerH - innerH) / 2, transform: `rotate(${rot}deg)` }), [innerW, innerH, outerW, outerH, rot]);

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-light-surface-container-low text-light-on-surface">
      {dialog}
      <input ref={fileInputRef} type="file" accept=".pdf" className="sr-only" onChange={(e) => { onFilePicked(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={imageInputRef} type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => { onImagePicked(e.target.files?.[0]); e.target.value = ''; }} />

      <header className="shrink-0 z-30 h-14 bg-light-surface border-b border-light-outline-variant px-gutter-md flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <EditorLogo dirty={dirty} fileName={fileName} onSave={exportPdf} />
          <input type="text" value={fileName} onChange={(e) => setFileName(e.target.value)} aria-label="Document file name"
            className="font-body text-title-md bg-transparent border border-transparent hover:border-light-outline-variant focus:border-light-primary rounded px-gutter-xs py-gutter-xs w-44 sm:w-64 truncate" />
          {status && <span role="status" className="hidden sm:inline-flex px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm shrink-0">{status}</span>}
        </div>
        <div className="flex items-center gap-gutter-xs">
          <button type="button" onClick={undo} aria-label="Undo" className="w-9 h-9 rounded-sm text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"><Icon name="undo" /></button>
          <button type="button" onClick={redo} aria-label="Redo" className="w-9 h-9 rounded-sm text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"><Icon name="redo" /></button>
        </div>
        <div className="flex items-center gap-gutter-xs">
          <button type="button" onClick={() => setShowLeft((v) => !v)} aria-label="Toggle pages and tools" className="lg:hidden w-9 h-9 rounded-sm border border-light-outline-variant cursor-pointer"><Icon name="menu" /></button>
          <button type="button" onClick={() => setShowRight((v) => !v)} aria-label="Toggle properties" className="xl:hidden w-9 h-9 rounded-sm border border-light-outline-variant cursor-pointer"><Icon name="tune" /></button>
          <button type="button" onClick={() => fileInputRef.current.click()} className="hidden sm:inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface hover:bg-light-surface-container-low font-label text-label-lg cursor-pointer">
            <Icon name="upload_file" size={18} className="text-light-primary" />Open PDF
          </button>
          <button type="button" onClick={exportPdf} disabled={!pdf}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-40 transition-colors cursor-pointer">
            <Icon name="download" size={18} /><span className="font-label text-label-lg hidden sm:inline">Download PDF</span>
          </button>
        </div>
      </header>

      <div className="relative flex-1 min-h-0 grid grid-rows-[minmax(0,1fr)] grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)_280px]">
        {/* Left sidebar: Tools stay fixed, only the pages list scrolls */}
        <aside className={`${showLeft ? 'flex' : 'hidden'} lg:flex flex-col bg-light-surface border-r border-light-outline-variant absolute inset-y-0 left-0 z-20 w-60 lg:static lg:w-auto min-h-0 overflow-hidden`}>
          <div className="shrink-0 p-gutter-md border-b border-light-outline-variant flex flex-col gap-gutter-md">
            <div>
              <h2 className="font-label text-label-md text-light-on-surface-variant mb-gutter-sm">PDF Tools</h2>
              <div className="grid grid-cols-2 gap-gutter-xs" role="toolbar" aria-label="PDF editing tools">
                {TOOLS.map((t) => (
                  <button key={t.id} type="button" disabled={!pdf || (toolsLocked && t.id !== 'select')}
                    onClick={() => (t.id === 'image' ? (setTool('image'), imageInputRef.current.click()) : setTool(t.id))}
                    className={`flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded font-label text-label-md cursor-pointer disabled:opacity-40 ${
                      tool === t.id ? 'bg-light-secondary-container text-light-on-secondary-container' : 'text-light-on-surface-variant hover:bg-light-surface-container-low'}`}>
                    <Icon name={t.icon} size={18} /><span>{t.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h2 className="font-label text-label-md text-light-on-surface-variant mb-gutter-xs">Rotate</h2>
              <p className="font-body text-label-sm text-light-on-surface-variant mb-gutter-sm">Applies to: {rotateLabel}</p>
              <div className="grid grid-cols-2 gap-gutter-xs">
                <button type="button" disabled={!pdf} onClick={() => rotatePages(-90)} aria-label="Rotate left 90 degrees"
                  className="flex items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface hover:bg-light-surface-container-low font-label text-label-md disabled:opacity-40 cursor-pointer">
                  <Icon name="rotate_left" size={18} className="text-light-primary" /><span>Left</span>
                </button>
                <button type="button" disabled={!pdf} onClick={() => rotatePages(90)} aria-label="Rotate right 90 degrees"
                  className="flex items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface hover:bg-light-surface-container-low font-label text-label-md disabled:opacity-40 cursor-pointer">
                  <Icon name="rotate_right" size={18} className="text-light-primary" /><span>Right</span>
                </button>
              </div>
            </div>

            <button type="button" onClick={runOcr} disabled={!pdf || ocrBusy}
              className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface hover:bg-light-surface-container-low font-label text-label-md disabled:opacity-40 cursor-pointer">
              <Icon name="document_scanner" size={18} className="text-light-primary" /><span>Run OCR on Page</span>
            </button>
          </div>

          <div className="flex-1 min-h-0 flex flex-col">
            <div className="shrink-0 px-gutter-md pt-gutter-md pb-gutter-sm flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between">
                <h2 className="font-label text-label-md text-light-on-surface-variant">Pages ({pageCount})</h2>
                {checked.size > 0 && <span className="font-label text-label-sm text-light-primary">{checked.size} selected</span>}
              </div>
              {pdf && (
                <div className="flex items-center gap-gutter-md font-label text-label-sm">
                  <button type="button" onClick={selectAllPages} className="text-light-primary hover:underline cursor-pointer">Select all</button>
                  <button type="button" onClick={clearPages} disabled={!checked.size} className="text-light-on-surface-variant hover:underline disabled:opacity-40 cursor-pointer">Clear</button>
                </div>
              )}
              {pdf && <p className="font-body text-label-sm text-light-on-surface-variant">Click any page to select it. Shift + click selects a range.</p>}
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto px-gutter-md pb-gutter-md flex flex-col gap-gutter-sm">
              {pdf && Array.from({ length: pageCount }, (_, i) => (
                <div key={i} role="button" tabIndex={0} onClick={(e) => onThumbClick(e, i)}
                  onKeyDown={(e) => { if (e.key === 'Enter') onThumbClick(e, i); }}
                  className={`relative flex flex-col items-center gap-gutter-xs p-gutter-xs rounded border-2 cursor-pointer select-none ${
                    i === pageIdx ? 'border-light-primary' : 'border-light-outline-variant hover:border-light-primary'} ${checked.has(i) ? 'bg-light-secondary-container' : 'bg-light-surface'}`}>
                  <input type="checkbox" checked={checked.has(i)} aria-label={`Select page ${i + 1}`}
                    onClick={(e) => e.stopPropagation()} onChange={() => { togglePage(i); lastClicked.current = i; }}
                    className="absolute top-gutter-sm left-gutter-sm z-10 rounded border-light-outline text-light-primary focus:ring-light-primary cursor-pointer" />
                  <Thumb pdf={pdf} index={i} rot={doc.rot[i] || 0} />
                  <span className="font-mono text-mono-sm">Page {i + 1}{(doc.rot[i] || 0) ? ` • ${doc.rot[i]}°` : ''}</span>
                </div>
              ))}
              {!pdf && <p className="font-body text-body-md text-light-on-surface-variant">Page thumbnails appear here.</p>}
            </div>
          </div>
        </aside>

        {/* Workspace */}
        <main className="flex flex-col items-center p-gutter-md md:p-gutter-lg gap-gutter-md overflow-auto min-w-0 min-h-0">
          <div className="w-full max-w-3xl flex flex-wrap items-center justify-between gap-gutter-sm bg-light-surface border border-light-outline-variant rounded px-gutter-md py-gutter-sm">
            <div className="flex items-center gap-gutter-xs">
              <span className="px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">Overlay &amp; Cover-Replace Mode</span>
              <span className="font-body text-body-md text-light-on-surface-variant hidden sm:inline">Original PDF text is preserved; use Cover Box + Add Text to replace.</span>
            </div>
            <div className="flex items-center gap-gutter-xs">
              <button type="button" onClick={() => setZoom((z) => Math.max(60, z - 10))} aria-label="Zoom out" className="w-8 h-8 rounded-sm hover:bg-light-surface-container-low cursor-pointer"><Icon name="zoom_out" size={18} /></button>
              <span className="font-mono text-mono-sm w-12 text-center tabular-nums">{zoom}%</span>
              <button type="button" onClick={() => setZoom((z) => Math.min(200, z + 10))} aria-label="Zoom in" className="w-8 h-8 rounded-sm hover:bg-light-surface-container-low cursor-pointer"><Icon name="zoom_in" size={18} /></button>
            </div>
          </div>

          {toolsLocked && (
            <div className="w-full max-w-3xl px-gutter-md py-gutter-sm rounded bg-warning-container text-on-warning-container font-body text-body-md flex items-center gap-gutter-sm">
              <Icon name="warning" size={18} />
              Editing tools are paused while this page is rotated. Rotate back to 0° to annotate, or download to apply the rotation.
            </div>
          )}
          {error && (
            <div role="alert" className="w-full max-w-3xl px-gutter-md py-gutter-sm rounded bg-light-error-container text-light-error font-body text-body-md flex items-center justify-between gap-gutter-sm">
              <span>{error}</span>
              <button type="button" onClick={() => setError('')} aria-label="Dismiss" className="cursor-pointer"><Icon name="close" size={18} /></button>
            </div>
          )}

          {!pdf ? (
            <div className="w-full max-w-3xl p-section rounded-md border-2 border-dashed border-light-outline-variant bg-light-surface text-center flex flex-col items-center gap-gutter-md">
              <Icon name="upload_file" size={32} className="text-light-primary" />
              <p className="font-headline text-title-lg">No PDF open</p>
              <p className="font-body text-body-md text-light-on-surface-variant">Open a PDF to annotate, cover text, add images, or run OCR.</p>
              <button type="button" onClick={() => fileInputRef.current.click()} className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container cursor-pointer">Open PDF</button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-gutter-sm font-mono text-mono-sm text-light-on-surface-variant">
                <button type="button" disabled={pageIdx === 0} onClick={() => setPageIdx((i) => i - 1)} className="disabled:opacity-30 cursor-pointer" aria-label="Previous page"><Icon name="chevron_left" size={18} /></button>
                Page {pageIdx + 1} of {pageCount}
                <button type="button" disabled={pageIdx >= pageCount - 1} onClick={() => setPageIdx((i) => i + 1)} className="disabled:opacity-30 cursor-pointer" aria-label="Next page"><Icon name="chevron_right" size={18} /></button>
              </div>
              <div className="py-gutter-md">
                <div className="relative" style={{ width: outerW, height: outerH }}>
                <div className="absolute bg-light-surface paper-shadow border border-light-outline-variant origin-center transition-transform duration-state-change" style={pageStyle}>
                  <canvas ref={canvasRef} className="absolute inset-0" />
                  <div ref={overlayRef} onPointerDown={onOverlayDown} onPointerMove={onOverlayMove} onPointerUp={onOverlayUp}
                    className={`absolute inset-0 ${tool === 'select' ? 'cursor-default' : 'cursor-crosshair'}`} style={{ touchAction: 'none' }}>
                    {anns.map((a) => (
                      <AnnView key={a.id} a={a} scale={scale} selected={a.id === selectedId} tool={tool}
                        onDown={(e) => startMove(e, a)} onSelect={() => setSelectedId(a.id)}
                        onText={(text) => text !== a.text && updateAnn(a.id, { text, fresh: false })} />
                    ))}
                    {draft && (
                      <div className="absolute border border-light-primary bg-light-primary/10 pointer-events-none"
                        style={{ left: Math.min(draft.x0, draft.x1) * scale, top: Math.min(draft.y0, draft.y1) * scale, width: Math.abs(draft.x1 - draft.x0) * scale, height: Math.abs(draft.y1 - draft.y0) * scale }} />
                    )}
                  </div>
                </div>
                </div>
              </div>
            </>
          )}
        </main>

        {/* Right sidebar */}
        <aside className={`${showRight ? 'flex' : 'hidden'} xl:flex flex-col bg-light-surface border-l border-light-outline-variant p-gutter-md gap-gutter-lg absolute inset-y-0 right-0 z-20 w-72 xl:static xl:w-auto overflow-y-auto min-h-0`}>
          <div>
            <h2 className="font-label text-label-md text-light-on-surface-variant mb-gutter-sm">Selected Object Properties</h2>
            {!selected ? (
              <p className="font-body text-body-md text-light-on-surface-variant">Select an overlay on the page to change its font, size, color, or position.</p>
            ) : (
              <div className="flex flex-col gap-gutter-md">
                {selected.type === 'text' && (
                  <>
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm">Font</span>
                      <select value={selected.font} onChange={(e) => updateAnn(selected.id, { font: e.target.value })} className="w-full rounded border border-light-outline-variant bg-light-surface font-body text-body-md">
                        <option value="sans">Sans (Helvetica)</option>
                        <option value="serif">Serif (Times)</option>
                        <option value="mono">Mono (Courier)</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm">Font size</span>
                      <input type="number" min={6} max={72} value={selected.fontSize} onChange={(e) => updateAnn(selected.id, { fontSize: Number(e.target.value) || 12 })} className="w-full rounded border border-light-outline-variant bg-light-surface font-mono text-mono-sm" />
                    </label>
                  </>
                )}
                {selected.type !== 'image' && (
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm">{selected.type === 'text' ? 'Text color' : 'Fill color'}</span>
                    <input type="color" value={selected.color} onChange={(e) => updateAnn(selected.id, { color: e.target.value })} className="w-full h-9 rounded border border-light-outline-variant cursor-pointer" />
                  </label>
                )}
                <div className="grid grid-cols-2 gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm text-light-on-surface-variant">Pos X (pt)</span>
                    <input type="number" value={Math.round(selected.x)} onChange={(e) => updateAnn(selected.id, { x: Number(e.target.value) })} className="w-full rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm" />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm text-light-on-surface-variant">Pos Y (pt)</span>
                    <input type="number" value={Math.round(selected.y)} onChange={(e) => updateAnn(selected.id, { y: Number(e.target.value) })} className="w-full rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm" />
                  </label>
                </div>
                <button type="button" onClick={deleteSelected} className="inline-flex items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-light-error text-light-error hover:bg-light-error-container font-label text-label-md cursor-pointer">
                  <Icon name="delete" size={16} /><span>Delete Selected Overlay</span>
                </button>
              </div>
            )}
          </div>

          <div className="pt-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-label text-label-md text-light-on-surface-variant">OCR Extracted Text</h2>
              <span className="font-label text-label-sm text-light-primary">Tesseract.js</span>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant">Recognize text from scanned PDF pages to copy or build replacement blocks.</p>
            <textarea rows={7} readOnly value={ocrText} placeholder="Click 'Run OCR on Page' to extract text…" className="w-full rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-sm font-mono text-mono-sm" />
            <button type="button" disabled={!ocrText} onClick={() => navigator.clipboard?.writeText(ocrText).catch(() => {})}
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface hover:bg-light-surface-container-low font-label text-label-md disabled:opacity-40 cursor-pointer">
              <Icon name="content_copy" size={16} /><span>Copy Text</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}

function AnnView({ a, scale, selected, tool, onDown, onSelect, onText }) {
  const ref = useRef(null);
  useEffect(() => {
    if (a.type === 'text' && a.fresh && ref.current) {
      ref.current.focus();
      const r = document.createRange(); r.selectNodeContents(ref.current);
      const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    }
  }, [a.type, a.fresh]);

  const ring = selected ? 'outline outline-2 outline-light-primary' : 'hover:outline hover:outline-1 hover:outline-light-primary/60';
  const pos = { left: a.x * scale, top: a.y * scale };

  if (a.type === 'text') {
    return (
      <div className="absolute" style={pos}>
        {selected && tool === 'select' && (
          <button type="button" onPointerDown={onDown} aria-label="Move text"
            className="absolute -top-5 -left-1 w-5 h-5 rounded-sm bg-light-primary text-light-on-primary flex items-center justify-center cursor-move">
            <Icon name="drag_indicator" size={14} />
          </button>
        )}
        <div ref={ref} contentEditable suppressContentEditableWarning onFocus={onSelect}
          onBlur={(e) => onText(e.currentTarget.innerText)}
          className={`min-w-[40px] whitespace-pre-wrap outline-none ${ring}`}
          style={{ fontSize: a.fontSize * scale, lineHeight: 1.2, color: a.color, fontFamily: FONT_CSS[a.font] }}>
          {a.text}
        </div>
      </div>
    );
  }
  const base = { ...pos, width: a.w * scale, height: a.h * scale };
  if (a.type === 'image') {
    return <img src={a.src} alt="" draggable={false} onPointerDown={onDown} className={`absolute ${ring} cursor-move`} style={base} />;
  }
  return (
    <div onPointerDown={onDown} className={`absolute cursor-move ${ring} ${a.type === 'cover' ? 'border border-light-outline-variant' : ''}`}
      style={{ ...base, background: a.color, opacity: a.type === 'highlight' ? 0.4 : 1 }} />
  );
}

function Thumb({ pdf, index, rot = 0 }) {
  const ref = useRef(null);
  useEffect(() => {
    let task; let dead = false;
    (async () => {
      const page = await pdf.getPage(index + 1);
      if (dead || !ref.current) return;
      const vp0 = page.getViewport({ scale: 1, rotation: rot });
      const vp = page.getViewport({ scale: 140 / vp0.width, rotation: rot });
      const c = ref.current;
      c.width = vp.width; c.height = vp.height;
      task = page.render({ canvasContext: c.getContext('2d'), viewport: vp });
      try { await task.promise; } catch { /* cancelled */ }
    })();
    return () => { dead = true; if (task) task.cancel(); };
  }, [pdf, index, rot]);
  return <canvas ref={ref} className="w-full h-auto border border-light-outline-variant rounded-sm bg-light-surface" />;
}