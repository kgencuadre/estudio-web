import { useRef, useState, type FormEvent } from 'react';
import { ImagePlus, Send } from 'lucide-react';
import { CONTROL, FOCUS_RING } from '../../ui/styles';

const ICON_BUTTON = `inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-ui-sm disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`;

interface Props {
  sending: boolean; placeholder: string; sendLabel: string; uploadTitle: string;
  onText: (text: string) => void; onImage: (file: File) => void;
}

export function ChatComposer({ sending, placeholder, sendLabel, uploadTitle, onText, onImage }: Props) {
  const [text, setText] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim() || sending) return;
    setText('');
    onText(text.trim());
  };

  return (
    <form onSubmit={submit} className="flex items-center gap-2 border-t border-ui-border bg-ui-surface p-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onImage(file);
          event.target.value = '';
        }}
      />
      <button type="button" title={uploadTitle} aria-label={uploadTitle} disabled={sending} onClick={() => fileRef.current?.click()} className={`${ICON_BUTTON} border border-ui-border-strong text-ui-text hover:bg-ui-surface-2`}><ImagePlus aria-hidden="true" className="h-5 w-5" /></button>
      <input type="text" value={text} maxLength={4000} onChange={(event) => setText(event.target.value)} aria-label="Escribe tu mensaje" placeholder={placeholder} enterKeyHint="send" className={`${CONTROL} min-w-0 flex-1`} />
      <button type="submit" disabled={sending || !text.trim()} aria-label={sendLabel} className={`${ICON_BUTTON} bg-ui-brand text-ui-on-brand hover:bg-ui-brand-hover`}><Send aria-hidden="true" className="h-5 w-5" /></button>
    </form>
  );
}
