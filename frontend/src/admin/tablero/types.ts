export type CardPriority = 'baja' | 'normal' | 'alta' | 'urgente';
export type DeadlineStatus = '' | 'vencida' | 'hoy' | 'proxima' | 'ok';

export interface BoardSubtask {
  id: number;
  title: string;
  done: boolean;
  position: number;
}

export interface BoardComment {
  id: number;
  author: string;
  text: string;
  attachment_url: string;
  attachment_name: string;
  created_at: string;
}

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
  deadline_status: DeadlineStatus;
  client_id: number | null;
  client_name: string;
  balance: number;
  conversation_id: number | null;
  appointment_id: number | null;
  appointment_date: string;
  order_id: number | null;
  order_status: string;
  gallery_id: number | null;
  gallery_slug: string;
  gallery_title: string;
  package_id: number | null;
  package_name: string;
  subtasks_done: number;
  subtasks_total: number;
  subtasks: BoardSubtask[];
  comments_count: number;
  comments: BoardComment[];
  questionnaires?: {
    id: number;
    title: string;
    status: string;
    fields: { key: string; label: string }[];
    answers: Record<string, string>;
  }[];
}

export interface ServiceTemplate {
  package_id: number;
  name: string;
  checklist_template: string[];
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
  labels: string[];
}

export interface BoardDeliveryCard extends BoardCard {
  column_name: string;
}

export interface BoardDeliveriesData {
  cards: BoardDeliveryCard[];
  overloaded_days: { date: string; count: number }[];
  scope: 'week' | 'month';
}

export interface BoardRule {
  column_id: number;
  column_name?: string;
  enabled: boolean;
  notify_client: boolean;
  require_confirm: boolean;
  client_message: string;
  notify_assignee: boolean;
}

export interface MoveRuleResult {
  triggered: boolean;
  client_notified: boolean;
  push_sent: boolean;
  needs_confirmation: boolean;
  preview_message: string;
  notice_error?: string;
}

export interface BoardOptions {
  clients: {
    id: number;
    name: string;
    balance: number;
    conversation_id: number | null;
    gallery_id: number | null;
  }[];
  packages: { id: number; name: string }[];
  galleries: { id: number; title: string; slug: string; client_id: number | null }[];
  staff: string[];
}
