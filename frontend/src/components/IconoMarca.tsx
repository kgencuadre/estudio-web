import { Camera, Store, type LucideProps } from 'lucide-react';
import { on } from '../lib/modules';

/** La cámara solo dice algo en un negocio que entrega galerías. */
export function IconoMarca(props: LucideProps) {
  const Icon = on('galerias') ? Camera : Store;
  return <Icon {...props} />;
}
