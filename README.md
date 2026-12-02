# FreeDoc Editor (React)

Free in-browser PDF and Word editor. React + Vite + Tailwind CSS. Files never leave the browser.

## Run

    npm install
    npm run dev        # http://localhost:5173
    npm run build      # production build in dist/

## Pages
| Route | File | Libraries |
|---|---|---|
| `/` | `src/pages/Home.jsx` | upload + drag and drop, recent files |
| `/pdf-editor` | `src/pages/PdfEditor.jsx` | pdfjs-dist (render), pdf-lib (export), tesseract.js (OCR) |
| `/word-editor` | `src/pages/WordEditor.jsx` | mammoth (import), Tiptap (edit), docx (export) |

## Notes
- PDF editing is overlay based (cover box + new text, highlight, image). Original PDF text is not rewritten.
- Exported PDF text uses standard PDF fonts (Helvetica/Times/Courier), so non-Latin characters are skipped.
- OCR downloads English language data the first time it runs, so it needs internet once.
- Word import/export keeps headings, bold/italic/underline/strike, colors, lists, tables and images. Complex layouts simplify.
- Colors, fonts and spacing tokens from the original HTML design are in `tailwind.config.js`.
