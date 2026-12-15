import { useEffect, useState } from 'react';
import { ExternalLink, MessageCircle, Phone, Sparkles, X } from 'lucide-react';
import { CONTROL, FOCUS_RING } from '../ui/styles';
import { ChatComposer } from './chat/ChatComposer';
import { ChatMessages } from './chat/ChatMessages';
import { WebCallBar } from './chat/WebCallBar';
import { WebCallInvite } from './chat/WebCallInvite';
import { useChat } from './chat/useChat';
import { useChatFocus } from './chat/useChatFocus';
import { useOverForm } from './chat/useOverForm';
import { useViewportVars } from './chat/useViewport';
import { useWebCall } from './chat/useWebCall';
import { t } from '../lib/terms';
import { on } from '../lib/modules';

const HEADER_BUTTON = `inline-flex h-11 w-11 items-center justify-center rounded-ui-sm text-ui-muted hover:bg-ui-surface-2 hover:text-ui-text ${FOCUS_RING}`;
// En el celular ocupa lo que se ve; en pantallas anchas es una ventana.
const FLOATING = 'max-sm:fixed max-sm:inset-x-0 max-sm:top-(--chat-top) max-sm:h-(--chat-height) sm:h-[min(560px,80vh)] sm:w-[380px] sm:rounded-ui sm:border sm:shadow-ui';

interface Props {
  studioName: string; fullPage?: boolean; greeting?: string; buttonLabel?: string; statusLabel?: string;
  phoneLabel?: string; phonePlaceholder?: string; inputPlaceholder?: string; loadingLabel?: string;
  errorMessage?: string; sendLabel?: string; uploadTitle?: string; fullPageHint?: string;
  callsEnabled?: boolean;
}

export function ChatWidget({ studioName, fullPage = false, greeting, buttonLabel = t('Asistente de {Servicios}'), statusLabel = 'En línea · Responde al instante', phoneLabel = 'WhatsApp opcional', phonePlaceholder = 'Tu WhatsApp (opcional, para enviarte info)', inputPlaceholder = 'Pregunta por precios, fechas...', loadingLabel = 'Escribiendo...', errorMessage = 'Hubo un problema al conectar con el asistente. Intenta de nuevo.', sendLabel = 'Enviar mensaje', uploadTitle = 'Enviar imagen (máximo 10 MB antes de comprimir)', fullPageHint = 'Agrega este chat a tu pantalla de inicio desde el menú del navegador.', callsEnabled = true }: Props) {
  const [open, setOpen] = useState(fullPage);
  const overForm = useOverForm();
  const focus = useChatFocus(open, fullPage, overForm);
  const viewport = useViewportVars();
  const chat = useChat(open, greeting || `¡Hola! Soy el asistente de ${studioName}. ${t('¿Qué {servicio} te interesa? Puedo recomendarte {servicios} y precios')}${on('agenda') ? ', y ayudarte a reservar.' : '.'}`, errorMessage);
  const call = useWebCall(chat.phone, callsEnabled);

  useEffect(() => {
    if (!open || fullPage) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    const previous = document.body.style.overflow;
    if (window.matchMedia('(max-width: 639px)').matches) document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', close);
    return () => { window.removeEventListener('keydown', close); document.body.style.overflow = previous; };
  }, [open, fullPage]);

  const invitation = call.invite && <WebCallInvite studioName={studioName} onAccept={() => { setOpen(true); void call.acceptInvite(); }} onDecline={call.declineInvite} />;

  if (!open) {
    if (overForm) return invitation || null;
    return (
      <>
      {invitation}
      <button ref={focus.bubble} type="button" data-chat-bubble onClick={() => setOpen(true)} aria-label={buttonLabel} title={buttonLabel} className={`fixed right-4 bottom-4 z-[60] inline-flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-ui-brand text-ui-on-brand shadow-ui hover:bg-ui-brand-hover ${FOCUS_RING}`}>
        <MessageCircle aria-hidden="true" className="h-6 w-6" />
      </button>
      </>
    );
  }

  return (
    <>
    {invitation}
    <div style={viewport} className={fullPage ? 'fixed inset-x-0 top-(--chat-top) h-(--chat-height) bg-ui-bg font-ui' : 'fixed right-5 bottom-5 z-[60] font-ui'}>
      <div ref={focus.dialog} tabIndex={-1} onKeyDown={focus.onKeyDown} aria-modal={focus.modal || undefined} data-chat role={fullPage ? undefined : 'dialog'} aria-label={fullPage ? undefined : buttonLabel} className={`flex flex-col overflow-hidden border-ui-border bg-ui-bg text-ui-text ${fullPage ? 'mx-auto h-full w-full max-w-2xl sm:border-x' : FLOATING}`}>
        <div className="flex items-center justify-between gap-2 border-b border-ui-border bg-ui-surface px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
          <div className="flex min-w-0 items-center gap-2">
            <Sparkles aria-hidden="true" className="h-4 w-4 shrink-0 text-ui-brand-text" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{studioName}</p>
              <p className="text-xs text-ui-success">{statusLabel}</p>
              {fullPage && <p className="text-xs text-ui-muted">{fullPageHint}</p>}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {callsEnabled && (
              <button
                type="button"
                onClick={() => void call.start()}
                disabled={call.phase === 'connecting' || call.phase === 'ringing' || call.phase === 'active'}
                aria-label="Llamar por voz"
                title="Llamar por voz"
                className={`${HEADER_BUTTON} disabled:opacity-50`}
              >
                <Phone aria-hidden="true" className="h-4 w-4" />
              </button>
            )}
            {!fullPage && (
              <>
                <a href="/chat" target="_blank" rel="noopener noreferrer" aria-label="Abrir el chat en una pestaña aparte" title="Abrir en pestaña aparte" className={HEADER_BUTTON}><ExternalLink aria-hidden="true" className="h-4 w-4" /></a>
                <button type="button" onClick={() => setOpen(false)} aria-label="Cerrar chat" className={HEADER_BUTTON}><X aria-hidden="true" className="h-5 w-5" /></button>
              </>
            )}
          </div>
        </div>
        <WebCallBar
          phase={call.phase}
          muted={call.muted}
          elapsed={call.elapsed}
          notice={call.notice}
          onToggleMute={call.toggleMute}
          onHangup={call.hangup}
          onDismiss={call.dismiss}
        />
        <audio ref={call.remoteAudioRef} autoPlay playsInline className="hidden" />
        <div className="border-b border-ui-border px-3 py-2">
          <input type="tel" autoComplete="tel" value={chat.phone} onChange={(event) => chat.setPhone(event.target.value)} aria-label={phoneLabel} placeholder={phonePlaceholder} className={CONTROL} />
        </div>
        <ChatMessages messages={chat.messages} pending={chat.pending} loadingLabel={loadingLabel} onRetry={() => void chat.retry()} />
        <ChatComposer sending={chat.sending} placeholder={inputPlaceholder} sendLabel={sendLabel} uploadTitle={uploadTitle} onText={(text) => void chat.sendText(text)} onImage={(file) => void chat.sendImage(file)} />
      </div>
    </div>
    </>
  );
}
