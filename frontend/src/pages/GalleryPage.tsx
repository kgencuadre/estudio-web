import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Heart,
  Image as ImageIcon,
  Lock,
  MessageCircle,
  Share2,
  Copy,
  Check,
  X,
} from 'lucide-react';
import { apiFetch } from '../api';
import type { Gallery } from '../types';

function formatRemainingShort(expiresAt: string): string | null {
  const diff = new Date(expiresAt).getTime() - Date.now();
  if (diff <= 0) return null;
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  if (days >= 30) {
    const months = Math.floor(days / 30);
    return `Disponible por ${months} ${months === 1 ? 'mes' : 'meses'}`;
  }
  if (days >= 1) return `Disponible por ${days} ${days === 1 ? 'día' : 'días'}`;
  return `Expira en ${Math.max(1, hours)} h`;
}

export function GalleryPage() {
  const { slug } = useParams<{ slug: string }>();
  const [gallery, setGallery] = useState<Gallery | null>(null);
  const [error, setError] = useState('');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinToken, setPinToken] = useState(() => (slug ? sessionStorage.getItem(`gal_pt_${slug}`) || '' : ''));
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [editingNote, setEditingNote] = useState<number | null>(null);
  const [draftNote, setDraftNote] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [shareStatus, setShareStatus] = useState('');
  const [shareEmail, setShareEmail] = useState('');
  const [favoriteBusy, setFavoriteBusy] = useState<number | null>(null);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (!slug) return;
    const qs = pinToken ? `?pt=${encodeURIComponent(pinToken)}` : '';
    apiFetch<Gallery>(`/api/galleries/${slug}${qs}`)
      .then(setGallery)
      .catch((err) => setError(err instanceof Error ? err.message : 'Galería no encontrada'));
  }, [slug, pinToken]);

  useEffect(() => {
    if (!slug) return;
    try { setNotes(JSON.parse(localStorage.getItem(`kg_gallery_notes_${slug}`) || '{}')); }
    catch { setNotes({}); }
  }, [slug]);

  const handleUnlockPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slug || !pinInput.trim()) return;
    setPinError('');
    try {
      const res = await apiFetch<{ ok: boolean; token: string }>(`/api/galleries/${slug}/verify-pin`, {
        method: 'POST',
        body: JSON.stringify({ pin: pinInput.trim() }),
      });
      if (res.token) {
        sessionStorage.setItem(`gal_pt_${slug}`, res.token);
        setPinToken(res.token);
      }
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'PIN incorrecto');
    }
  };

  const allPhotos = gallery?.photos ?? [];
  // El portafolio no admite favoritas de visitantes: la portada se elige en el panel.
  const canPickFavorites = gallery?.slug !== 'portafolio-publico';
  const favCount = allPhotos.filter((p) => p.is_client_favorite).length;
  const photos = onlyFavorites ? allPhotos.filter((p) => p.is_client_favorite) : allPhotos;
  const total = photos.length;
  const currentPhoto = lightboxIdx !== null && total > 0 ? photos[lightboxIdx] : null;

  const toggleFavorite = async (photoId: number) => {
    if (!slug || favoriteBusy === photoId) return;
    setFavoriteBusy(photoId);
    const qs = pinToken ? `?pt=${encodeURIComponent(pinToken)}` : '';
    try {
      const res = await apiFetch<{ id: number; is_client_favorite: boolean }>(
        `/api/galleries/${slug}/photos/${photoId}/favorite${qs}`,
        { method: 'POST' }
      );
      setGallery((prev) => prev ? { ...prev, photos: prev.photos.map((p) => p.id === photoId ? { ...p, is_client_favorite: res.is_client_favorite } : p) } : prev);
    } catch (err) { setShareStatus(err instanceof Error ? err.message : 'No se pudo actualizar el favorito.'); }
    finally { setFavoriteBusy(null); }
  };

  const saveNote = () => {
    if (editingNote === null || !slug) return;
    const updated = { ...notes, [editingNote]: draftNote.trim() };
    if (!updated[editingNote]) delete updated[editingNote];
    setNotes(updated);
    localStorage.setItem(`kg_gallery_notes_${slug}`, JSON.stringify(updated));
    setShareStatus('Nota guardada en este dispositivo.');
    setEditingNote(null); setDraftNote('');
  };

  const selected = allPhotos.filter((photo) => photo.is_client_favorite);
  const shareText = `${gallery?.title || 'Galería'}\n${selected.map((photo) => `• ${photo.original_name}${notes[photo.id] ? ` — Nota: ${notes[photo.id]}` : ''}`).join('\n')}\n${window.location.href}`;
  const copySelection = async () => {
    try { await navigator.clipboard.writeText(shareText); setShareStatus('Selección copiada al portapapeles.'); }
    catch { setShareStatus('No pudimos copiar automáticamente. Puedes copiar el enlace de la barra del navegador.'); }
  };

  const goPrev = useCallback(() => {
    if (total === 0) return;
    setLightboxIdx((i) => (i === null ? 0 : (i - 1 + total) % total));
  }, [total]);

  const goNext = useCallback(() => {
    if (total === 0) return;
    setLightboxIdx((i) => (i === null ? 0 : (i + 1) % total));
  }, [total]);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIdx, goPrev, goNext]);

  useEffect(() => {
    if (!shareOpen && editingNote === null) return;
    const onDialogKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShareOpen(false);
        setEditingNote(null);
        return;
      }
      if (event.key !== 'Tab') return;
      const dialog = document.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]');
      const controls = dialog?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], textarea, input');
      if (!controls?.length) return;
      const first = controls[0]; const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onDialogKey);
    return () => window.removeEventListener('keydown', onDialogKey);
  }, [shareOpen, editingNote]);

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 px-6 text-center text-zinc-200">
        <Camera className="mb-4 h-10 w-10 text-zinc-600" />
        <h1 className="text-xl font-semibold">No pudimos abrir esta galería</h1>
        <p role="alert" className="mt-2 text-sm text-zinc-400">{error}</p>
        <button type="button" onClick={() => window.location.reload()} className="mt-3 rounded-full border border-zinc-700 px-4 py-2 text-sm text-zinc-200 hover:bg-zinc-900">Intentar de nuevo</button>
        <Link to="/cliente" className="mt-6 rounded-full bg-amber-400 px-5 py-2 text-sm font-semibold text-zinc-950">
          Ir a Mis galerías
        </Link>
      </div>
    );
  }

  if (!gallery) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 text-sm text-zinc-400">
        <span role="status" aria-live="polite">Cargando galería…</span>
      </div>
    );
  }

  const expiryLabel = gallery.expires_at ? formatRemainingShort(gallery.expires_at) : null;
  const ptQuery = pinToken ? `?pt=${encodeURIComponent(pinToken)}` : '';

  if (gallery.locked) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 px-6 text-zinc-100">
        <form
          onSubmit={handleUnlockPin}
          className="w-full max-w-sm space-y-4 rounded-3xl border border-zinc-800 bg-zinc-900/90 p-7 text-center shadow-2xl"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-400">
            <Lock className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-wider text-zinc-400">Galería Privada</p>
            <h1 className="mt-1 text-xl font-bold text-white">{gallery.title}</h1>
            <p className="mt-1 text-xs text-zinc-400">Ingresa el PIN de acceso que te compartió el estudio.</p>
          </div>
          <input
            type="password"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="Ingresa el PIN"
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-center text-base tracking-widest text-white focus:border-amber-400 focus:outline-none"
          />
          {pinError && <p className="text-xs text-red-400">{pinError}</p>}
          <button
            type="submit"
            className="w-full rounded-xl bg-amber-400 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300"
          >
            Desbloquear Galería
          </button>
          <Link to="/cliente" className="block min-h-10 pt-2 text-xs text-zinc-400 hover:text-white">
            ← Mis galerías
          </Link>
        </form>
      </div>
    );
  }

  return (
    <div className="gallery-shell min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-20 border-b border-zinc-800 bg-zinc-950/95 text-zinc-100 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <div>
            <Link to="/cliente" className="mb-1 inline-flex min-h-10 items-center gap-1.5 text-xs text-zinc-300 hover:text-white">
              <ArrowLeft className="h-3.5 w-3.5" /> Mis galerías
            </Link>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{gallery.title}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-4 text-xs text-zinc-300">
              {gallery.client_name && <span>Cliente: {gallery.client_name}</span>}
              {gallery.event_date && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" /> {gallery.event_date}
                </span>
              )}
              <span>{allPhotos.length} fotos</span>
              {canPickFavorites && (
                <button type="button" onClick={() => { setOnlyFavorites(!onlyFavorites); setLightboxIdx(null); }} className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 px-3 py-1.5 font-medium text-zinc-100 hover:bg-zinc-800" aria-pressed={onlyFavorites}>
                  <Heart className="h-3.5 w-3.5" /> {onlyFavorites ? 'Ver todas' : `Favoritas${favCount ? ` (${favCount})` : ''}`}
                </button>
              )}
              {expiryLabel && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-0.5 text-amber-200">
                  <Clock className="h-3 w-3" /> {expiryLabel}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
          {favCount > 0 && <button type="button" onClick={() => { setShareStatus(''); setShareOpen(true); }} className="inline-flex items-center gap-2 rounded-full border border-zinc-700 px-4 py-2.5 text-sm font-semibold text-zinc-100 hover:bg-zinc-800" aria-label="Compartir selección de favoritas"><Share2 className="h-4 w-4" /> Compartir</button>}
          {gallery.allow_download && photos.length > 0 && (
            <a
              href={`/api/galleries/${gallery.slug}/download-zip${ptQuery}`}
              className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300"
            >
              <Download className="h-4 w-4" />
              Descargar Todas (ZIP)
            </a>
          )}
          </div>
        </div>
      </header>
      {shareStatus && !shareOpen && <p role="status" className="mx-auto max-w-6xl px-6 pt-3 text-sm text-zinc-200">{shareStatus}</p>}

      {!onlyFavorites && allPhotos.length > 0 && <section className="gallery-cover relative isolate flex min-h-[68svh] items-end overflow-hidden bg-stone-900 text-white" aria-label="Portada de la galería">
        <img src={allPhotos[0].url} alt="" fetchPriority="high" className="absolute inset-0 z-[-2] h-full w-full object-cover" />
        <div className="absolute inset-0 z-[-1] bg-gradient-to-t from-black/75 via-black/20 to-black/10" />
        <div className="relative z-0 mx-auto w-full max-w-6xl px-6 pb-12 pt-28 sm:pb-16">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[.24em] text-white/80">KG Encuadre · Galería privada</p>
          <h2 className="max-w-3xl text-4xl font-light tracking-tight sm:text-6xl">{gallery.title}</h2>
          <p className="mt-3 text-sm text-white/85">{allPhotos.length} fotografías{gallery.event_date ? ` · ${gallery.event_date}` : ''}</p>
          <a href="#fotos" className="mt-7 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-stone-900 shadow-lg hover:bg-stone-100">Explorar galería <ChevronRight className="h-4 w-4" /></a>
          <span className="absolute right-6 bottom-8 hidden text-xs font-medium tracking-[.2em] text-white/90 sm:block">KG ENCUADRE</span>
        </div>
      </section>}

      <main id="fotos" className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-10">
        <div className="mb-5 flex items-end justify-between"><div><p className="text-xs font-semibold uppercase tracking-[.2em] text-zinc-300">KG Encuadre</p><h2 className="mt-1 text-2xl font-medium tracking-tight text-white sm:text-3xl">{onlyFavorites ? 'Tus favoritas' : 'Todas las fotografías'}</h2></div><span className="text-sm text-zinc-300">{photos.length} imágenes</span></div>
        {photos.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-700 py-24 text-center">
            <ImageIcon className="mb-3 h-10 w-10 text-zinc-400" />
            <p className="text-base font-medium text-white">{onlyFavorites ? 'Aún no has guardado favoritas.' : 'Esta galería aún no tiene fotos cargadas.'}</p>
            <p className="mt-1 text-xs text-zinc-300">{onlyFavorites ? 'Usa el corazón en una foto para agregarla a tu selección.' : 'El fotógrafo está preparando tus imágenes.'}</p>
          </div>
        ) : (
          <div className="gallery-grid">
            {photos.map((photo, index) => (
              <div
                key={photo.id}
                className="gallery-card group relative overflow-hidden rounded-xl bg-stone-200"
              >
                <button type="button" onClick={() => setLightboxIdx(index)} aria-label={`Abrir foto ${index + 1}: ${photo.original_name}`} className="h-full w-full focus-visible:outline focus-visible:outline-4 focus-visible:outline-amber-500">
                  <img src={photo.url} alt={photo.original_name} loading={index < 2 ? 'eager' : 'lazy'} decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.015] group-hover:brightness-95" />
                </button>
                {canPickFavorites && (
                  <button
                    type="button"
                    onClick={() => toggleFavorite(photo.id)}
                    aria-label={photo.is_client_favorite ? `Quitar ${photo.original_name} de favoritas` : `Agregar ${photo.original_name} a favoritas`}
                    aria-pressed={!!photo.is_client_favorite}
                    disabled={favoriteBusy === photo.id}
                    className={`absolute top-3 right-3 rounded-full p-2.5 backdrop-blur transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                      photo.is_client_favorite
                        ? 'bg-rose-500 text-white'
                        : 'bg-zinc-950/75 text-zinc-200 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-rose-500 hover:text-white'
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${photo.is_client_favorite ? 'fill-current' : ''}`} />
                  </button>
                )}
                {photo.is_client_favorite && <button type="button" onClick={() => { setEditingNote(photo.id); setDraftNote(notes[photo.id] || ''); }} aria-label={`Escribir nota para ${photo.original_name}`} className="absolute top-3 left-3 rounded-full bg-white/95 p-2.5 text-stone-800 shadow backdrop-blur hover:bg-white"><MessageCircle className="h-4 w-4" /></button>}
                {gallery.allow_download && (
                  <a
                    href={`/api/galleries/${gallery.slug}/photos/${photo.id}/download${ptQuery}`}
                    title="Descargar foto"
                    className="absolute right-3 bottom-3 rounded-full bg-zinc-950/90 p-2.5 text-white opacity-100 backdrop-blur transition sm:opacity-0 sm:group-hover:opacity-100 hover:bg-amber-400 hover:text-zinc-950"
                  >
                    <Download className="h-4 w-4" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </main>

      {shareOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setShareOpen(false); }}><section role="dialog" aria-modal="true" aria-labelledby="share-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[.18em] text-stone-500">Antes de compartir</p><h2 id="share-title" className="mt-1 text-xl font-semibold">Tu selección · {selected.length} fotos</h2></div><button type="button" onClick={() => setShareOpen(false)} aria-label="Cerrar compartir" className="rounded-full p-2 hover:bg-stone-100"><X className="h-5 w-5" /></button></div><p className="mt-3 text-sm leading-6 text-stone-600">El correo incluirá los nombres de tus fotos favoritas, tus notas y el enlace de esta galería. Puedes dirigirlo al fotógrafo. El enlace puede requerir el PIN. El correo se abrirá para que revises y confirmes el envío.</p><label htmlFor="share-email" className="mt-4 block text-sm font-medium">Destinatario (opcional)<input id="share-email" type="email" autoFocus autoComplete="email" value={shareEmail} onChange={e => setShareEmail(e.target.value)} placeholder="fotografo@ejemplo.cl" className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-800" /></label><div className="mt-5 grid gap-2"><a href={`mailto:${encodeURIComponent(shareEmail)}?subject=${encodeURIComponent(`Favoritas: ${gallery.title}`)}&body=${encodeURIComponent(shareText)}`} onClick={() => setShareStatus('Se abrió tu aplicación de correo. Revisa el destinatario y confirma el envío allí.')} className="flex items-center justify-center gap-2 rounded-full bg-stone-900 px-4 py-3 text-sm font-semibold text-white hover:bg-stone-700"><Share2 className="h-4 w-4" /> Preparar correo</a><button type="button" onClick={copySelection} className="flex items-center justify-center gap-2 rounded-full border border-stone-300 px-4 py-3 text-sm font-semibold hover:bg-stone-50"><Copy className="h-4 w-4" /> Copiar selección y enlace</button></div>{shareStatus && <p role="status" className="mt-4 flex items-center gap-2 text-sm text-emerald-800"><Check className="h-4 w-4" />{shareStatus}</p>}<button type="button" onClick={() => setShareOpen(false)} className="mt-4 w-full rounded-full px-4 py-2.5 text-sm text-stone-600 hover:bg-stone-100">Cerrar</button></section></div>}

      {editingNote !== null && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4"><section role="dialog" aria-modal="true" aria-labelledby="note-title" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"><h2 id="note-title" className="text-xl font-semibold">Nota para {allPhotos.find(p => p.id === editingNote)?.original_name}</h2><p className="mt-2 text-sm text-stone-600">Describe el retoque o corrección que quieres solicitar. La nota queda guardada en este dispositivo.</p><label htmlFor="photo-note" className="sr-only">Nota de retoque</label><textarea id="photo-note" autoFocus value={draftNote} onChange={e => setDraftNote(e.target.value)} rows={5} maxLength={1000} className="mt-4 w-full rounded-xl border border-stone-300 p-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-800" placeholder="Por ejemplo: suavizar una arruga del fondo…"/><p className="mt-1 text-right text-xs text-stone-500">{draftNote.length}/1000</p><div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => { setEditingNote(null); setDraftNote(''); }} className="rounded-full border border-stone-300 px-4 py-2.5 text-sm font-medium">Cancelar</button><button type="button" onClick={saveNote} className="rounded-full bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white">Guardar nota</button></div></section></div>}

      <dialog
        ref={(el) => {
          if (el && currentPhoto && !el.open) el.showModal();
          else if (el && !currentPhoto && el.open) el.close();
        }}
        onClose={() => setLightboxIdx(null)}
        aria-label="Visor de fotografía"
        {...({ closedby: 'any' } as Record<string, string>)}
        className="h-full w-full select-none"
      >
        {currentPhoto && lightboxIdx !== null && (
          <div
            className="grid h-full w-full grid-rows-[auto_minmax(0,1fr)] gap-3 p-3 sm:gap-5 sm:p-5"
            onClick={() => setLightboxIdx(null)}
          >
            <div className="flex items-center justify-between text-xs text-zinc-300">
              <span className="rounded-full bg-zinc-900/80 px-3 py-1.5 font-medium">
                {lightboxIdx + 1} / {total}
              </span>
              <button
                onClick={() => setLightboxIdx(null)}
                aria-label="Cerrar visor"
                className="rounded-full bg-zinc-800/90 p-2 text-white transition hover:bg-zinc-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid min-h-0 grid-cols-[2.5rem_minmax(0,1fr)_2.5rem] items-center gap-2 sm:grid-cols-[3.5rem_minmax(0,1fr)_3.5rem] sm:gap-4">
            {total > 1 ? <button type="button" onClick={(e) => { e.stopPropagation(); goPrev(); }} aria-label="Foto anterior" className="justify-self-center rounded-full bg-zinc-900/90 p-2.5 text-white backdrop-blur transition hover:bg-amber-400 hover:text-zinc-950 sm:p-3"><ChevronLeft className="h-5 w-5 sm:h-6 sm:w-6" /></button> : <span />}
            <div
              className="mx-auto flex min-h-0 w-full max-w-5xl flex-col items-center"
              onClick={(e) => e.stopPropagation()}
              onTouchStart={(e) => { touchStartX.current = e.touches[0]?.clientX ?? null; }}
              onTouchEnd={(e) => {
                if (touchStartX.current === null) return;
                const dx = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
                if (dx > 50) goPrev();
                else if (dx < -50) goNext();
                touchStartX.current = null;
              }}
            >
              <img src={currentPhoto.url} alt={currentPhoto.original_name} className="max-h-[calc(100dvh-12rem)] max-w-full rounded-xl object-contain shadow-2xl" />
              <div className="mt-2 grid w-full gap-2 text-xs text-zinc-300 sm:mt-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <span className="min-w-0 truncate text-center sm:text-left">{currentPhoto.original_name}</span>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button type="button" onClick={() => { setEditingNote(currentPhoto.id); setDraftNote(notes[currentPhoto.id] || ''); setLightboxIdx(null); }} aria-label={`Añadir o editar nota para ${currentPhoto.original_name}`} className="inline-flex items-center gap-1.5 rounded-full bg-stone-200 px-3 py-1.5 font-semibold text-stone-800"><MessageCircle className="h-4 w-4" /><span className="hidden sm:inline">{notes[currentPhoto.id] ? 'Editar nota' : 'Nota'}</span></button>
                  {canPickFavorites && (
                    <button
                      type="button"
                      onClick={() => toggleFavorite(currentPhoto.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-semibold transition ${
                        currentPhoto.is_client_favorite
                          ? 'bg-rose-500 text-white'
                          : 'bg-zinc-800 text-zinc-200 hover:bg-rose-500 hover:text-white'
                      }`}
                    >
                      <Heart className={`h-3.5 w-3.5 ${currentPhoto.is_client_favorite ? 'fill-current' : ''}`} />
                      {currentPhoto.is_client_favorite ? 'Favorita' : 'Elegir'}
                    </button>
                  )}
                  {gallery.allow_download && (
                    <a
                      href={`/api/galleries/${gallery.slug}/photos/${currentPhoto.id}/download${ptQuery}`}
                      title="Descargar fotografía"
                      aria-label="Descargar fotografía"
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1.5 font-semibold text-zinc-950 transition hover:bg-amber-300 sm:px-4"
                    >
                      <Download className="h-3.5 w-3.5" /><span className="hidden sm:inline">Descargar</span>
                    </a>
                  )}
                </div>
              </div>
              {notes[currentPhoto.id] && <p className="mt-2 max-w-3xl text-left text-xs text-zinc-300"><span className="font-semibold text-white">Tu nota:</span> {notes[currentPhoto.id]}</p>}
            </div>
            {total > 1 ? <button type="button" onClick={(e) => { e.stopPropagation(); goNext(); }} aria-label="Foto siguiente" className="justify-self-center rounded-full bg-zinc-900/90 p-2.5 text-white backdrop-blur transition hover:bg-amber-400 hover:text-zinc-950 sm:p-3"><ChevronRight className="h-5 w-5 sm:h-6 sm:w-6" /></button> : <span />}
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
