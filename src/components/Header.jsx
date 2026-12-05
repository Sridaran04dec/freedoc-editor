import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';

export default function Header({ onUpload }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const link = 'font-label text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change';

  return (
    <header
      className={`sticky top-0 z-30 transition-all duration-300 border-b ${
        scrolled
          ? 'bg-white/60 backdrop-blur-xl backdrop-saturate-150 border-white/70 shadow-[0_8px_32px_rgba(0,105,72,0.10)]'
          : 'bg-transparent border-transparent'
      }`}>
      <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-lg h-16 flex items-center justify-between gap-gutter-md">
        <Link to="/" className="flex items-center gap-gutter-sm text-light-on-surface">
          <span className="w-9 h-9 rounded-md bg-gradient-to-br from-light-primary to-light-primary-container text-light-on-primary flex items-center justify-center shadow-md">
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
            className="hidden sm:inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-white/60 backdrop-blur text-light-on-surface border border-white/80 hover:bg-white/90 transition-colors cursor-pointer">
            <Icon name="description" size={18} className="text-light-primary" />
            <span className="font-label text-label-lg">Upload Word</span>
          </button>
          <button type="button" onClick={() => onUpload('.pdf')}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-primary text-light-on-primary shadow-md shadow-emerald-900/20 hover:bg-light-primary-container transition-colors cursor-pointer">
            <Icon name="picture_as_pdf" size={18} />
            <span className="font-label text-label-lg">Upload PDF</span>
          </button>
        </div>
      </div>
    </header>
  );
}