import { useCallback, useEffect, useRef, useState } from 'react';
import { Extension } from '@tiptap/core';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextStyle from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import TextAlign from '@tiptap/extension-text-align';
import Image from '@tiptap/extension-image';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import mammoth from 'mammoth';
import Icon from '../components/Icon.jsx';
import EditorLogo from '../components/EditorLogo.jsx';
import useFileNamePrompt from '../components/FileNameDialog.jsx';
import useSeo from '../lib/useSeo.js';
import { jsonToDocxBlob } from '../lib/docxExport.js';
import { getCurrentFile, setCurrentFile, addRecent, download } from '../lib/fileStore.js';

const FontSize = Extension.create({
  name: 'fontSize',
  addOptions() { return { types: ['textStyle'] }; },
  addGlobalAttributes() {
    return [{
      types: this.options.types,
      attributes: {
        fontSize: {
          default: null,
          parseHTML: (el) => el.style.fontSize || null,
          renderHTML: (attrs) => (attrs.fontSize ? { style: `font-size: ${attrs.fontSize}` } : {}),
        },
      },
    }];
  },
  addCommands() {
    return {
      setFontSize: (size) => ({ chain }) => chain().setMark('textStyle', { fontSize: size }).run(),
      unsetFontSize: () => ({ chain }) => chain().setMark('textStyle', { fontSize: null }).removeEmptyTextStyle().run(),
    };
  },
});

const STARTER = `<h1>Untitled document</h1><p>Start typing, or open a .docx file to edit it here.</p>`;

export default function WordEditor() {
  useSeo({
    title: 'Free Online Word Editor – Edit DOCX Files in Your Browser | FreeDoc Editor',
    description: 'Edit Word (.docx) documents online for free. Format text, add tables, lists and images, then download as DOCX. No signup, files stay on your device.',
    path: '/word-editor',
  });
  const [fileName, setFileName] = useState('document.docx');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [outline, setOutline] = useState([]);
  const [showLeft, setShowLeft] = useState(false);
  const [showRight, setShowRight] = useState(false);
  const [dirty, setDirty] = useState(false);
  const { askName, dialog } = useFileNamePrompt('.docx');
  const fileRef = useRef(null);
  const imgRef = useRef(null);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline, TextStyle, Color, FontSize,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Image.configure({ allowBase64: true }),
      Table.configure({ resizable: true }), TableRow, TableHeader, TableCell,
    ],
    content: STARTER,
    shouldRerenderOnTransaction: true,
    onUpdate: () => { setStatus('Unsaved changes'); setDirty(true); },
  });

  const refreshOutline = useCallback(() => {
    if (!editor) return;
    const items = [];
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'heading') items.push({ pos, level: node.attrs.level, text: node.textContent || '(empty heading)' });
    });
    setOutline(items);
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    refreshOutline();
    editor.on('update', refreshOutline);
    return () => editor.off('update', refreshOutline);
  }, [editor, refreshOutline]);

  const loadDocx = useCallback(async (file) => {
    if (!editor) return;
    setError(''); setNotice('');
    try {
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.convertToHtml({ arrayBuffer });
      editor.commands.setContent(result.value || '<p></p>');
      setFileName(file.name);
      setStatus('Loaded locally');
      setDirty(false);
      if (result.messages.length) setNotice('Some Word formatting was simplified when importing this file.');
      refreshOutline();
    } catch {
      setError('Could not open this file. Make sure it is a valid .docx document.');
    }
  }, [editor, refreshOutline]);

  useEffect(() => {
    const f = getCurrentFile();
    if (editor && f && f.name.toLowerCase().endsWith('.docx')) loadDocx(f);
  }, [editor, loadDocx]);

  const onFilePicked = (file) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.docx')) return setError('Please choose a .docx file.');
    setCurrentFile(file); addRecent(file, 'docx'); loadDocx(file);
  };

  const onImagePicked = (file) => {
    if (!file) return;
    if (!/image\/(png|jpe?g)/.test(file.type)) return setError('Only PNG and JPG images are supported.');
    const reader = new FileReader();
    reader.onload = () => editor.chain().focus().setImage({ src: reader.result }).run();
    reader.readAsDataURL(file);
  };

  const exportDocx = async () => {
    if (!editor) return false;
    const outName = await askName(fileName);
    if (!outName) return false; // user cancelled
    setStatus('Exporting…');
    try {
      const blob = await jsonToDocxBlob(editor.getJSON());
      download(blob, outName);
      setFileName(outName);
      setStatus('Exported DOCX');
      setDirty(false);
      return true;
    } catch (e) {
      setStatus('');
      setError('Export failed: ' + (e?.message || 'unknown error'));
      return false;
    }
  };

  if (!editor) return null;
  const c = () => editor.chain().focus();
  const headingValue = editor.isActive('heading', { level: 1 }) ? 'H1' : editor.isActive('heading', { level: 2 }) ? 'H2' : editor.isActive('heading', { level: 3 }) ? 'H3' : 'P';
  const curColor = editor.getAttributes('textStyle').color || '#171D19';

  const TB = ({ icon, label, active, onClick }) => (
    <button type="button" aria-label={label} title={label} onClick={onClick}
      className={`w-8 h-8 rounded-sm flex items-center justify-center cursor-pointer ${active ? 'bg-light-secondary-container text-light-on-secondary-container' : 'hover:bg-light-surface-container-low'}`}>
      <Icon name={icon} size={18} />
    </button>
  );
  const Sep = () => <span className="w-px h-5 bg-light-outline-variant mx-gutter-xs" />;
  const LeftBtn = ({ icon, label, onClick }) => (
    <button type="button" onClick={onClick} className="flex items-center gap-gutter-sm px-gutter-sm py-gutter-xs rounded hover:bg-light-surface-container-low font-label text-label-md cursor-pointer text-left">
      <Icon name={icon} size={18} className="text-light-primary" /><span>{label}</span>
    </button>
  );
  const tableBtn = 'px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface hover:bg-light-surface-container-low font-label text-label-sm cursor-pointer';

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-light-surface-container-low text-light-on-surface">
      {dialog}
      <input ref={fileRef} type="file" accept=".docx" className="sr-only" onChange={(e) => { onFilePicked(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={imgRef} type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => { onImagePicked(e.target.files?.[0]); e.target.value = ''; }} />

      <header className="shrink-0 z-30 h-14 bg-light-surface border-b border-light-outline-variant px-gutter-md flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <EditorLogo dirty={dirty} fileName={fileName} onSave={exportDocx} />
          <input type="text" value={fileName} onChange={(e) => setFileName(e.target.value)} aria-label="Document file name"
            className="font-body text-title-md bg-transparent border border-transparent hover:border-light-outline-variant focus:border-light-primary rounded px-gutter-xs py-gutter-xs w-44 sm:w-64 truncate" />
          {status && <span role="status" className="hidden sm:inline-flex px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm shrink-0">{status}</span>}
        </div>
        <div className="flex items-center gap-gutter-xs">
          <button type="button" aria-label="Undo" onClick={() => c().undo().run()} className="w-9 h-9 rounded-sm text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"><Icon name="undo" /></button>
          <button type="button" aria-label="Redo" onClick={() => c().redo().run()} className="w-9 h-9 rounded-sm text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"><Icon name="redo" /></button>
        </div>
        <div className="flex items-center gap-gutter-xs">
          <button type="button" onClick={() => setShowLeft((v) => !v)} aria-label="Toggle outline" className="lg:hidden w-9 h-9 rounded-sm border border-light-outline-variant cursor-pointer"><Icon name="menu" /></button>
          <button type="button" onClick={() => setShowRight((v) => !v)} aria-label="Toggle properties" className="xl:hidden w-9 h-9 rounded-sm border border-light-outline-variant cursor-pointer"><Icon name="tune" /></button>
          <button type="button" onClick={() => fileRef.current.click()} className="hidden sm:inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface hover:bg-light-surface-container-low font-label text-label-lg cursor-pointer">
            <Icon name="upload_file" size={18} className="text-light-primary" />Open DOCX
          </button>
          <button type="button" onClick={exportDocx} className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors cursor-pointer">
            <Icon name="download" size={18} /><span className="font-label text-label-lg hidden sm:inline">Download DOCX</span>
          </button>
        </div>
      </header>

      <div className="relative flex-1 min-h-0 grid grid-rows-[minmax(0,1fr)] grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)_280px]">
        <aside className={`${showLeft ? 'flex' : 'hidden'} lg:flex flex-col bg-light-surface border-r border-light-outline-variant p-gutter-md gap-gutter-lg absolute inset-y-0 left-0 z-20 w-60 lg:static lg:w-auto overflow-y-auto min-h-0`}>
          <div>
            <h2 className="font-label text-label-md text-light-on-surface-variant mb-gutter-sm">Insert Elements</h2>
            <div className="flex flex-col gap-gutter-xs">
              <LeftBtn icon="title" label="Insert Heading" onClick={() => c().toggleHeading({ level: 2 }).run()} />
              <LeftBtn icon="table_chart" label="Insert Table (3x2)" onClick={() => c().insertTable({ rows: 2, cols: 3, withHeaderRow: true }).run()} />
              <LeftBtn icon="image" label="Insert Image" onClick={() => imgRef.current.click()} />
              <LeftBtn icon="format_list_bulleted" label="Bullet List" onClick={() => c().toggleBulletList().run()} />
              <LeftBtn icon="format_list_numbered" label="Numbered List" onClick={() => c().toggleOrderedList().run()} />
            </div>
          </div>
          <div className="pt-gutter-md border-t border-light-outline-variant">
            <h2 className="font-label text-label-md text-light-on-surface-variant mb-gutter-sm">Document Outline</h2>
            {outline.length === 0 ? (
              <p className="font-body text-body-md text-light-on-surface-variant">Headings you add appear here.</p>
            ) : (
              <ul className="flex flex-col gap-gutter-xs font-body text-body-md text-light-on-surface-variant">
                {outline.map((h, i) => (
                  <li key={i}>
                    <button type="button" onClick={() => editor.chain().focus().setTextSelection(h.pos + 1).scrollIntoView().run()}
                      className="w-full text-left px-gutter-sm py-gutter-xs rounded hover:bg-light-surface-container-low truncate cursor-pointer" style={{ paddingLeft: 8 + (h.level - 1) * 12 }}>
                      {h.text}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        <main className="flex flex-col items-center p-gutter-md md:p-gutter-lg gap-gutter-md overflow-auto min-w-0 min-h-0">
          <div className="w-full max-w-3xl bg-light-surface border border-light-outline-variant rounded p-gutter-xs flex flex-wrap items-center gap-gutter-xs" role="toolbar" aria-label="Text formatting">
            <TB icon="format_bold" label="Bold" active={editor.isActive('bold')} onClick={() => c().toggleBold().run()} />
            <TB icon="format_italic" label="Italic" active={editor.isActive('italic')} onClick={() => c().toggleItalic().run()} />
            <TB icon="format_underlined" label="Underline" active={editor.isActive('underline')} onClick={() => c().toggleUnderline().run()} />
            <TB icon="strikethrough_s" label="Strikethrough" active={editor.isActive('strike')} onClick={() => c().toggleStrike().run()} />
            <Sep />
            <TB icon="format_align_left" label="Align left" active={editor.isActive({ textAlign: 'left' })} onClick={() => c().setTextAlign('left').run()} />
            <TB icon="format_align_center" label="Align center" active={editor.isActive({ textAlign: 'center' })} onClick={() => c().setTextAlign('center').run()} />
            <TB icon="format_align_right" label="Align right" active={editor.isActive({ textAlign: 'right' })} onClick={() => c().setTextAlign('right').run()} />
            <TB icon="format_align_justify" label="Justify" active={editor.isActive({ textAlign: 'justify' })} onClick={() => c().setTextAlign('justify').run()} />
            <Sep />
            <TB icon="format_list_bulleted" label="Bullet list" active={editor.isActive('bulletList')} onClick={() => c().toggleBulletList().run()} />
            <TB icon="format_list_numbered" label="Numbered list" active={editor.isActive('orderedList')} onClick={() => c().toggleOrderedList().run()} />
          </div>

          <div className="w-full max-w-3xl px-gutter-md py-gutter-sm rounded bg-warning-container text-on-warning-container flex items-center gap-gutter-sm">
            <Icon name="warning" size={18} className="shrink-0" />
            <p className="font-body text-body-md">Complex Word elements (SmartArt, floating text boxes, or custom macros) may simplify during DOCX import and export.</p>
          </div>
          {notice && <div className="w-full max-w-3xl px-gutter-md py-gutter-sm rounded bg-light-secondary-container text-light-on-secondary-container font-body text-body-md">{notice}</div>}
          {error && (
            <div role="alert" className="w-full max-w-3xl px-gutter-md py-gutter-sm rounded bg-light-error-container text-light-error font-body text-body-md flex items-center justify-between gap-gutter-sm">
              <span>{error}</span>
              <button type="button" onClick={() => setError('')} aria-label="Dismiss" className="cursor-pointer"><Icon name="close" size={18} /></button>
            </div>
          )}

          <div className="doc-editor w-full max-w-3xl min-h-[792px] bg-light-surface paper-shadow border border-light-outline-variant p-gutter-xl text-light-on-surface-variant">
            <EditorContent editor={editor} />
          </div>
        </main>

        <aside className={`${showRight ? 'flex' : 'hidden'} xl:flex flex-col bg-light-surface border-l border-light-outline-variant p-gutter-md gap-gutter-lg absolute inset-y-0 right-0 z-20 w-72 xl:static xl:w-auto overflow-y-auto min-h-0`}>
          <div>
            <h2 className="font-label text-label-md text-light-on-surface-variant mb-gutter-sm">Text &amp; Font Properties</h2>
            <div className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm">Heading / Style</span>
                <select value={headingValue} className="w-full rounded border border-light-outline-variant bg-light-surface font-body text-body-md"
                  onChange={(e) => {
                    const v = e.target.value;
                    v === 'P' ? c().setParagraph().run() : c().setHeading({ level: Number(v[1]) }).run();
                  }}>
                  <option value="P">Normal Paragraph</option>
                  <option value="H1">Heading 1</option>
                  <option value="H2">Heading 2</option>
                  <option value="H3">Heading 3</option>
                </select>
              </label>
              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm">Font Size</span>
                  <select defaultValue="" className="w-full rounded border border-light-outline-variant bg-light-surface font-mono text-mono-sm"
                    onChange={(e) => (e.target.value ? c().setFontSize(e.target.value).run() : c().unsetFontSize().run())}>
                    <option value="">Default</option>
                    {[12, 14, 16, 20, 24, 32].map((s) => <option key={s} value={`${s}px`}>{s} px</option>)}
                  </select>
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm">Text Color</span>
                  <input type="color" value={curColor.startsWith('#') ? curColor : '#171D19'} onChange={(e) => c().setColor(e.target.value).run()} className="w-full h-9 rounded border border-light-outline-variant cursor-pointer" />
                </label>
              </div>
            </div>
          </div>

          <div className="pt-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">Image &amp; Table Tools</h2>
            <p className="font-body text-body-md text-light-on-surface-variant">Insert PNG or JPG images, or edit the table your cursor is in.</p>
            <button type="button" onClick={() => imgRef.current.click()} className={tableBtn}>Insert image</button>
            {editor.isActive('image') && <button type="button" onClick={() => c().deleteSelection().run()} className={`${tableBtn} text-light-error border-light-error`}>Remove selected image</button>}
            {editor.isActive('table') && (
              <div className="grid grid-cols-2 gap-gutter-xs">
                <button type="button" className={tableBtn} onClick={() => c().addRowAfter().run()}>Add row</button>
                <button type="button" className={tableBtn} onClick={() => c().addColumnAfter().run()}>Add column</button>
                <button type="button" className={tableBtn} onClick={() => c().deleteRow().run()}>Delete row</button>
                <button type="button" className={tableBtn} onClick={() => c().deleteColumn().run()}>Delete column</button>
                <button type="button" className={`${tableBtn} col-span-2 text-light-error border-light-error`} onClick={() => c().deleteTable().run()}>Delete table</button>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}