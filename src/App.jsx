import { Routes, Route, Navigate } from 'react-router-dom';
import Home from './pages/Home.jsx';
import PdfEditor from './pages/PdfEditor.jsx';
import WordEditor from './pages/WordEditor.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/pdf-editor" element={<PdfEditor />} />
      <Route path="/word-editor" element={<WordEditor />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
