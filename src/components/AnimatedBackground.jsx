import Icon from './Icon.jsx';

const FLOATERS = [
  { icon: 'picture_as_pdf', left: '8%', size: 56, delay: '0s', dur: '26s' },
  { icon: 'description', left: '24%', size: 44, delay: '-8s', dur: '30s' },
  { icon: 'edit_document', left: '46%', size: 64, delay: '-15s', dur: '34s' },
  { icon: 'document_scanner', left: '68%', size: 48, delay: '-4s', dur: '28s' },
  { icon: 'table_chart', left: '86%', size: 52, delay: '-20s', dur: '32s' },
];

/** Fixed, non-interactive animated backdrop: drifting gradient blobs, dot grid and floating doc icons. */
export default function AnimatedBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-gradient-to-br from-[#F5FBF5] via-[#E9F6EE] to-[#DDF3E8]">
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />
      <div className="bg-blob blob-4" />
      <div className="bg-dots" />
      {FLOATERS.map((f) => (
        <span key={f.icon} className="float-icon" style={{ left: f.left, animationDelay: f.delay, animationDuration: f.dur }}>
          <Icon name={f.icon} size={f.size} />
        </span>
      ))}
    </div>
  );
}