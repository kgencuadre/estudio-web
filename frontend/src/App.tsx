import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { AdminPage } from './pages/AdminPage';
import { ChatPage } from './pages/ChatPage';
import { GalleryPage } from './pages/GalleryPage';
import { HomePage } from './pages/HomePage';
import { ClientPortalPage } from './pages/ClientPortalPage';
import { AboutPage } from './pages/AboutPage';
import { BlogPage } from './pages/BlogPage';

function LegacyGalleryRedirect() {
  const { slug = '' } = useParams();
  const { search } = useLocation();
  return <Navigate replace to={`/cliente/galeria/${slug}${search}`} />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/blog" element={<BlogPage />} />
        <Route path="/blog/:slug" element={<BlogPage />} />
        <Route path="/chat" element={<ChatPage />} />
        <Route path="/cliente" element={<ClientPortalPage />} />
        <Route path="/cliente/galeria/:slug" element={<GalleryPage />} />
        <Route path="/galeria/:slug" element={<LegacyGalleryRedirect />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/admin-chat" element={<AdminPage standaloneChat />} />
      </Routes>
    </BrowserRouter>
  );
}
