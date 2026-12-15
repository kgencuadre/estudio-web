import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Download, Heart, Share2 } from 'lucide-react';
import { PhotoViewer } from '../components/PhotoViewer';
import { GalleryHeader } from '../components/gallery/GalleryHeader';
import { NoteDialog } from '../components/gallery/NoteDialog';
import { PhotoActions, type ActionProps } from '../components/gallery/PhotoActions';
import { PhotoGrid } from '../components/gallery/PhotoGrid';
import { PinForm } from '../components/gallery/PinForm';
import { ShareDialog } from '../components/gallery/ShareDialog';
import { sizedUrl } from '../components/gallery/photos';
import { useGallery, type GalleryState } from '../components/gallery/useGallery';
import { usePublicStudio } from '../components/usePublicStudio';
import { Button, buttonClass } from '../ui/Button';
import type { Gallery, Photo } from '../types';
import { t } from '../lib/terms';

// El portafolio no admite favoritas de visitantes: la portada se elige en el panel.
const PORTFOLIO_SLUG = 'portafolio-publico';
const UNDER_VIEWER = { favorite: '', note: '', download: '' };

export function GalleryPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  // La clave reinicia el estado al pasar de una galería a otra.
  return <GalleryScreen key={slug} slug={slug} />;
}

function GalleryScreen({ slug }: { slug: string }) {
  const state = useGallery(slug);
  const { gallery, error } = state;
  if (error) return <LoadError error={error} />;
  if (!gallery) return <p role="status" className="flex min-h-screen items-center justify-center bg-ui-bg font-ui text-ui-muted">Cargando galería…</p>;
  if (gallery.locked) return <PinForm title={gallery.title} onUnlock={state.unlock} />;
  return <OpenGallery gallery={gallery} state={state} />;
}

function LoadError({ error }: { error: string }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-ui-bg px-6 text-center font-ui text-ui-text">
      <h1 className="font-ui-display text-(length:--ui-text-xl)">No pudimos abrir esta galería</h1>
      <p role="alert" className="text-ui-muted">{error}</p>
      <Button variant="secondary" onClick={() => window.location.reload()}>Intentar de nuevo</Button>
      <Link to="/cliente" className={buttonClass()}>Ir a Mis galerías</Link>
    </main>
  );
}

function OpenGallery({ gallery, state }: { gallery: Gallery; state: GalleryState }) {
  const studio = usePublicStudio();
  const [index, setIndex] = useState<number | null>(null);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [noteFor, setNoteFor] = useState<Photo | null>(null);
  const [selectionNotes, setSelectionNotes] = useState(gallery.selection_notes ?? '');
  const [submittingSelection, setSubmittingSelection] = useState(false);
  const [selectionError, setSelectionError] = useState('');
  const selected = gallery.photos.filter((photo) => photo.is_client_favorite);
  const photos = onlyFavorites ? selected : gallery.photos;
  const includedLimit = gallery.included_favorites ?? 0;
  const extraCount = includedLimit > 0 ? Math.max(selected.length - includedLimit, 0) : 0;
  const extraCost = extraCount * (gallery.extra_photo_price ?? 0);
  const selectionLocked = Boolean(gallery.selection_locked);
  const paymentLocked = Boolean(gallery.payment_locked);
  const actions: ActionProps = {
    canFavorite: gallery.slug !== PORTFOLIO_SLUG && !selectionLocked,
    canDownload: gallery.allow_download && !paymentLocked,
    busy: state.busy,
    onFavorite: state.toggleFavorite,
    onNote: setNoteFor,
    downloadUrl: state.downloadUrl,
  };

  const handleSubmitSelection = async () => {
    setSelectionError('');
    setSubmittingSelection(true);
    try {
      await state.submitSelection(selectionNotes);
    } catch (err) {
      setSelectionError(err instanceof Error ? err.message : 'No se pudo enviar la selección.');
    } finally {
      setSubmittingSelection(false);
    }
  };

  return (
    <div className="min-h-screen bg-ui-bg pb-10 font-ui text-ui-text">
      <GalleryHeader gallery={gallery} studio={studio?.studio_name ?? ''} showCover={!onlyFavorites} />
      <div className="mx-auto flex max-w-6xl flex-wrap gap-2 px-4 py-4 sm:px-6">
        {gallery.slug !== PORTFOLIO_SLUG && (
          <Button variant="secondary" aria-pressed={onlyFavorites} onClick={() => { setOnlyFavorites(!onlyFavorites); setIndex(null); }}>
            <Heart className="h-4 w-4" aria-hidden="true" /> {onlyFavorites ? 'Ver todas' : `Favoritas${selected.length ? ` (${selected.length})` : ''}`}
          </Button>
        )}
        <Button variant="secondary" onClick={() => setSharing(true)}><Share2 className="h-4 w-4" aria-hidden="true" /> Compartir</Button>
        {gallery.allow_download && !paymentLocked && gallery.photos.length > 0 && (
          <a href={state.zipUrl} className={buttonClass()}><Download className="h-4 w-4" aria-hidden="true" /> Descargar todas (ZIP)</a>
        )}
      </div>
      {paymentLocked && (
        <div role="status" className="mx-auto mb-4 max-w-6xl px-4 sm:px-6">
          <p className="rounded-ui border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
            Las vistas previas llevan marca de agua mientras exista un saldo pendiente
            {(gallery.pending_balance ?? 0) > 0
              ? ` ($${Math.round(gallery.pending_balance ?? 0).toLocaleString('es-CL')})`
              : ''}
            . Al completar el pago se libera la descarga en calidad original.
          </p>
        </div>
      )}
      {gallery.slug !== PORTFOLIO_SLUG && (includedLimit > 0 || selected.length > 0 || selectionLocked) && (
        <section aria-label="Resumen de selección" className="mx-auto mb-4 max-w-6xl px-4 sm:px-6">
          <div className="space-y-3 rounded-ui border border-ui-border bg-ui-surface p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">
                {includedLimit > 0
                  ? `Favoritas elegidas: ${selected.length} de ${includedLimit} incluidas`
                  : `Favoritas elegidas: ${selected.length}`}
              </p>
              {extraCount > 0 && (
                <span className="rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                  {extraCount} {extraCount === 1 ? 'foto extra' : 'fotos extra'}
                  {(gallery.extra_photo_price ?? 0) > 0
                    ? ` (+$${Math.round(extraCost).toLocaleString('es-CL')})`
                    : ''}
                </span>
              )}
            </div>
            {selectionLocked ? (
              <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">
                Selección final enviada{gallery.selection_notes ? ` · Nota: ${gallery.selection_notes}` : '.'}
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  aria-label="Nota para tu selección"
                  placeholder="Nota opcional (ej. retoques o pedidos)"
                  value={selectionNotes}
                  onChange={(e) => setSelectionNotes(e.target.value)}
                  className="min-h-11 flex-1 rounded-ui-sm border border-ui-border-strong bg-ui-bg px-3 text-sm"
                />
                <Button onClick={handleSubmitSelection} loading={submittingSelection} disabled={selected.length === 0}>
                  Enviar selección final
                </Button>
              </div>
            )}
            {selectionError && <p role="alert" className="text-sm text-ui-danger">{selectionError}</p>}
          </div>
        </section>
      )}
      <p role="status" className="mx-auto max-w-6xl px-4 text-sm text-ui-muted sm:px-6">{state.status}</p>
      <main className="mx-auto max-w-6xl px-4 sm:px-6">
        <h2 className="mb-3 font-ui-display text-(length:--ui-text-xl)">{onlyFavorites ? 'Tus favoritas' : 'Todas las fotos'}</h2>
        {photos.length ? <PhotoGrid photos={photos} onOpen={setIndex} {...actions} /> : <Empty favorites={onlyFavorites} />}
      </main>
      <PhotoViewer
        photos={photos}
        index={index}
        onChange={setIndex}
        label='Visor de fotos'
        source={(photo) => sizedUrl(photo.url, 'view')}
        footer={(photo) => (
          <div className="flex flex-col items-center gap-2 text-sm text-white">
            <p className="max-w-full truncate">{photo.original_name}</p>
            {state.notes[photo.id] && <p className="max-w-3xl">Tu nota: {state.notes[photo.id]}</p>}
            <div className="flex gap-3"><PhotoActions photo={photo} place={UNDER_VIEWER} {...actions} /></div>
          </div>
        )}
      />
      {noteFor && <NoteDialog key={noteFor.id} name={noteFor.original_name} note={state.notes[noteFor.id] ?? ''} onSave={(text) => state.saveNote(noteFor.id, text)} onClose={() => setNoteFor(null)} />}
      <ShareDialog open={sharing} onClose={() => setSharing(false)} title={gallery.title} selected={selected} notes={state.notes} />
    </div>
  );
}

function Empty({ favorites }: { favorites: boolean }) {
  return (
    <div className="rounded-ui border border-dashed border-ui-border-strong px-4 py-16 text-center">
      <p className="font-semibold">{favorites ? 'Aún no has guardado favoritas.' : 'Esta galería aún no tiene fotos.'}</p>
      <p className="mt-1 text-sm text-ui-muted">{favorites ? 'Toca el corazón de una foto para agregarla.' : t('{El|La negocio} está preparando tus imágenes.')}</p>
    </div>
  );
}
