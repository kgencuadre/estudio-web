import { useId, type ComponentProps, type ReactNode } from 'react';
import { CONTROL } from './styles';

type Described = { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string };
type Common = { label: string; hint?: string; error?: string };

function Labeled({ id: given, label, hint, error, children }: Common & { id?: string; children: (props: Described) => ReactNode }) {
  const generated = useId();
  const id = given ?? generated;
  const note = error || hint;
  const noteId = `${id}-nota`;
  return (
    <div className="flex flex-col gap-1 font-ui">
      <label htmlFor={id} className="text-sm font-medium text-ui-text">{label}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': note ? noteId : undefined })}
      {note && <p id={noteId} role={error ? 'alert' : undefined} className={`text-sm ${error ? 'text-ui-danger' : 'text-ui-muted'}`}>{note}</p>}
    </div>
  );
}

export function TextField({ label, hint, error, className = '', ...rest }: Common & ComponentProps<'input'>) {
  return <Labeled id={rest.id} label={label} hint={hint} error={error}>{(props) => <input {...rest} {...props} className={`${CONTROL} ${className}`} />}</Labeled>;
}

export function TextArea({ label, hint, error, className = '', rows = 3, ...rest }: Common & ComponentProps<'textarea'>) {
  return <Labeled id={rest.id} label={label} hint={hint} error={error}>{(props) => <textarea {...rest} {...props} rows={rows} className={`${CONTROL} ${className}`} />}</Labeled>;
}

export function SelectField({ label, hint, error, className = '', children, ...rest }: Common & ComponentProps<'select'>) {
  return <Labeled id={rest.id} label={label} hint={hint} error={error}>{(props) => <select {...rest} {...props} className={`${CONTROL} ${className}`}>{children}</select>}</Labeled>;
}
