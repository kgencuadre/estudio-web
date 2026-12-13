import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Image as ImageIcon, LogOut } from 'lucide-react';
import type { Gallery } from '../types';
import { SiteHeader, type PublicNavLabels } from '../components/SiteHeader';
import { apiFetch } from '../api';

const KEY = 'kg_client_portal_token';

export function ClientPortalPage() {
  const [token, setToken] = useState(() => sessionStorage.getItem(KEY) || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [galleries, setGalleries] = useState<Gallery[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingGalleries, setLoadingGalleries] = useState(Boolean(token));
  const [studioName, setStudioName] = useState('KG Encuadre');
  const [navLabels, setNavLabels] = useState<PublicNavLabels>({ about: 'About', blog: 'Blog', portfolio: 'Portfolio', client: 'Mis galerías', contact: 'Contacto' });

  useEffect(() => { apiFetch<{ studio_name: string; content?: Record<string, string> }>('/api/studio').then((data) => { setStudioName(data.studio_name); if (data.content) setNavLabels({ about: data.content.nav_about_label || 'About', blog: data.content.nav_blog_label || 'Blog', portfolio: data.content.nav_portfolio_label || 'Portfolio', client: data.content.nav_client_label || 'Mis galerías', contact: data.content.nav_contact_label || 'Contacto' }); document.title = `Mis galerías | ${data.studio_name}`; }).catch(() => { document.title = 'Mis galerías | KG Encuadre'; }); }, []);
  useEffect(() => {
    if (!token) { setLoadingGalleries(false); return; }
    let live = true;
    setLoadingGalleries(true);
    fetch('/api/client-portal/galleries', { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => { if (!response.ok) throw new Error('Tu sesión venció. Inicia sesión nuevamente.'); return response.json(); })
      .then((data: Gallery[]) => { if (live) setGalleries(data); })
      .catch((err: unknown) => {
        if (!live) return;
        sessionStorage.removeItem(KEY); setToken('');
        setError(err instanceof Error ? err.message : 'No se pudieron cargar tus galerías.');
      })
      .finally(() => { if (live) setLoadingGalleries(false); });
    return () => { live = false; };
  }, [token]);

  const login = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const response = await fetch('/api/client-portal/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'No se pudo iniciar sesión');
      sessionStorage.setItem(KEY, data.token); setName(data.name); setToken(data.token); setPassword('');
    } catch (err) { setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión'); }
    finally { setBusy(false); }
  };

  const logout = () => { sessionStorage.removeItem(KEY); setToken(''); setGalleries([]); setName(''); setError(''); };
  return <div className="kg-public-page min-h-screen">
    <SiteHeader studioName={studioName} activePage="client" labels={navLabels} />
    <main className="mx-auto min-h-[70svh] max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
      {!token ? <form onSubmit={login} aria-labelledby="portal-title" className="mx-auto max-w-md space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="kg-page-eyebrow">Área de clientes</p>
        <h1 id="portal-title" className="text-3xl">Acceso a tus galerías</h1>
        <p className="text-sm leading-6 text-stone-600">Ingresa con el correo y la contraseña que te entregó el estudio.</p>
        <label className="block text-sm font-medium text-stone-800">Correo
          <input required type="email" name="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-800" />
        </label>
        <label className="block text-sm font-medium text-stone-800">Contraseña
          <input required type="password" name="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-800" />
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="min-h-12 w-full rounded-xl bg-stone-900 px-4 font-semibold text-white hover:bg-stone-700 disabled:opacity-60">{busy ? 'Ingresando…' : 'Iniciar sesión'}</button>
        <p className="text-center text-xs text-stone-500">¿Aún no tienes acceso? Contacta al estudio para recibir tus datos de ingreso.</p>
      </form> : <>
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div><p className="kg-page-eyebrow">Área privada</p><h1 className="mt-2 text-4xl">Hola{name ? `, ${name}` : ''}</h1><p className="mt-2 text-stone-600">Tus galerías disponibles</p></div>
          <button type="button" onClick={logout} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-stone-300 px-4 text-sm font-medium text-stone-700 hover:bg-white"><LogOut className="h-4 w-4"/>Salir</button>
        </div>
        {error && <p role="alert" className="mb-4 text-sm text-red-700">{error}</p>}
        {loadingGalleries ? <p role="status" className="rounded-xl border border-stone-200 bg-white p-6 text-sm text-stone-600">Cargando tus galerías…</p> : galleries.length > 0 ? <div className="grid gap-5 sm:grid-cols-2">
          {galleries.map((gallery) => <Link key={gallery.id} to={`/cliente/galeria/${gallery.slug}`} className="overflow-hidden rounded-2xl border border-stone-200 bg-white transition hover:border-stone-400 hover:shadow-md focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-stone-800">
            {gallery.photos[0] && <img src={gallery.photos[0].url} alt="" loading="lazy" className="aspect-[16/10] w-full object-cover"/>}
            <div className="flex items-center gap-3 p-4"><ImageIcon className="h-5 w-5 shrink-0 text-amber-700"/><div><h2 className="font-semibold text-stone-900">{gallery.title}</h2><p className="mt-1 text-xs text-stone-600">{gallery.photos.length} fotografías {gallery.event_date && `· ${gallery.event_date}`}</p></div></div>
          </Link>)}
        </div> : <div className="rounded-2xl border border-dashed border-stone-300 bg-white/60 p-8 text-center"><h2 className="font-semibold text-stone-800">Aún no tienes galerías asignadas</h2><p className="mt-2 text-sm text-stone-600">Consulta al estudio para revisar cuándo estará disponible tu galería.</p></div>}
      </>}
      <p className="mt-8 text-center text-sm"><Link to="/" className="text-stone-600 underline underline-offset-4 hover:text-stone-950">Volver a KG Encuadre</Link></p>
    </main>
  </div>;
}
