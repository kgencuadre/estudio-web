export type CardPriority = 'baja' | 'normal' | 'alta' | 'urgente';

export interface BoardCard {
  id: number;
  column_id: number;
  position: number;
  title: string;
  description: string;
  assigned_to: string;
  priority: CardPriority;
  labels: string[];
  due_date: string;
  client_id: number | null;
  conversation_id: number | null;
  appointment_id: number | null;
  order_id: number | null;
  gallery_id: number | null;
  package_id: number | null;
  subtasks_done: number;
  subtasks_total: number;
  comments_count: number;
}

export interface BoardColumn {
  id: number;
  name: string;
  color: string;
  position: number;
  cards: BoardCard[];
}

export interface BoardData {
  columns: BoardColumn[];
}
