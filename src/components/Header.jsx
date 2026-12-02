import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';

export default function Header({ onUpload }) {
  const link = 'font-label text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change';
  return (
    <header className="sticky top-0 z-30 bg-light-surface border-b border-light-outline-variant">
      <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-lg h-16 flex items-center justify-between gap-gutter-md">
        <Link to="/" className="flex items-center gap-gutter-sm text-light-on-surface">
          <span className="w-9 h-9 rounded bg-light-primary text-light-on-primary flex items-center justify-center">
            <Icon name="edit_document" size={20} />
          </span>
          <span className="font-headline text-title-lg">FreeDoc Editor</span>
        </Link>

        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-gutter-lg">
          <Link to="/pdf-editor" className={link}>PDF Editor</Link>
          <Link to="/word-editor" className={link}>Word Editor</Link>
          <a href="#formats" className={link}>Supported Formats</a>
          <a href="#privacy" className={link}>Privacy</a>
        </nav>

        <div className="flex items-center gap-gutter-sm">
          <button type="button" onClick={() => onUpload('.docx')}
            className="hidden sm:inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-surface text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low transition-colors cursor-pointer">
            <Icon name="description" size={18} className="text-light-primary" />
            <span className="font-label text-label-lg">Upload Word</span>
          </button>
          <button type="button" onClick={() => onUpload('.pdf')}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors cursor-pointer">
            <Icon name="picture_as_pdf" size={18} />
            <span className="font-label text-label-lg">Upload PDF</span>
          </button>
        </div>
      </div>
    </header>
  );
}
