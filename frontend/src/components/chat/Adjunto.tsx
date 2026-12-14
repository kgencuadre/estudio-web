import { FileText } from 'lucide-react';

interface Props { url: string; type?: string; name?: unknown; imageClass: string }

/** Lo que viaja con un mensaje: foto, audio o documento. */
export function Adjunto({ url, type = '', name, imageClass }: Props) {
  if (type.startsWith('audio/')) {
    return <audio controls preload="none" src={url} aria-label="Audio" className="mb-1 h-11 w-60 max-w-full" />;
  }
  if (type === 'application/pdf') {
    const label = typeof name === 'string' && name ? name : 'Documento';
    return (
      <a href={url} download={label} className="mb-1 flex min-h-11 min-w-11 items-center gap-2 underline">
        <FileText className="h-5 w-5 shrink-0" /> <span className="break-all">{label}</span>
      </a>
    );
  }
  return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="Imagen compartida" loading="lazy" className={imageClass} /></a>;
}
