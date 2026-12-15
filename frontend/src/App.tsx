import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { AdminPage } from './pages/AdminPage';
import { ChatPage } from './pages/ChatPage';
import { GalleryPage } from './pages/GalleryPage';
import { ContractPage } from './pages/ContractPage';
import { QuotePage } from './pages/QuotePage';
import { QuestionnairePage } from './pages/QuestionnairePage';
import { HomePage } from './pages/HomePage';
import { ClientPortalPage } from './pages/ClientPortalPage';
import { AboutPage } from './pages/AboutPage';
import { BlogPage } from './pages/BlogPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { SiteTheme } from './ui/SiteTheme';
import { on } from './lib/modules';

const SamplePage = lazy(() => import('./ui/SamplePage').then((module) => ({ default: module.SamplePage })));

function LegacyGalleryRedirect() {
  const { slug = '' } = useParams();
  const { search } = useLocation();
  return <Navigate replace to={`/cliente/galeria/${slug}${search}`} />;
}

export default function App() {
  return (
    <BrowserRouter>
      <SiteTheme />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/blog" element={on('blog') ? <BlogPage /> : <NotFoundPage />} />
        <Route path="/blog/:slug" element={on('blog') ? <BlogPage /> : <NotFoundPage />} />
        <Route path="/chat" element={<ChatPage />} />
        <Route path="/cliente" element={on('portal') ? <ClientPortalPage /> : <NotFoundPage />} />
        <Route path="/contrato/:token" element={<ContractPage />} />
        <Route path="/cotizacion/:token" element={on('pedidos') ? <QuotePage /> : <NotFoundPage />} />
        <Route path="/cuestionario/:token" element={<QuestionnairePage />} />
        <Route path="/cliente/galeria/:slug" element={on('galerias') ? <GalleryPage /> : <NotFoundPage />} />
        <Route path="/galeria/:slug" element={<LegacyGalleryRedirect />} />
        <Route path="/muestra" element={<Suspense fallback={null}><SamplePage /></Suspense>} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/admin-chat" element={<AdminPage standaloneChat />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
