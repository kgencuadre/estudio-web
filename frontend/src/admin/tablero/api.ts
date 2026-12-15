import { apiFetch } from '../../api';
import type {
  BoardCard,
  BoardColumn,
  BoardComment,
  BoardData,
  BoardDeliveriesData,
  BoardOptions,
  BoardRule,
  BoardSubtask,
  CardPriority,
  MoveRuleResult,
  ServiceTemplate,
} from './types';

export interface BoardFilters {
  assigned_to?: string;
  label?: string;
  priority?: string;
  overdue?: boolean;
}

function filterQuery(filters: BoardFilters = {}): string {
  const params = new URLSearchParams();
  if (filters.assigned_to) params.set('assigned_to', filters.assigned_to);
  if (filters.label) params.set('label', filters.label);
  if (filters.priority) params.set('priority', filters.priority);
  if (filters.overdue) params.set('overdue', 'true');
  const q = params.toString();
  return q ? `?${q}` : '';
}

export const getBoard = (filters: BoardFilters = {}) => apiFetch<BoardData>(`/api/board${filterQuery(filters)}`, {}, true);

export const getDeliveries = (scope: 'week' | 'month', filters: BoardFilters = {}) => {
  const q = filterQuery(filters);
  const sep = q ? '&' : '?';
  return apiFetch<BoardDeliveriesData>(`/api/board/deliveries${q}${sep}scope=${scope}`, {}, true);
};

export const getBoardOptions = () => apiFetch<BoardOptions>('/api/board/options', {}, true);

export const createColumn = (name: string, color = '') =>
  apiFetch<BoardColumn>('/api/board/columns', { method: 'POST', body: JSON.stringify({ name, color }) }, true);

export const updateColumn = (id: number, data: { name?: string; color?: string }) =>
  apiFetch<BoardColumn>(`/api/board/columns/${id}`, { method: 'PATCH', body: JSON.stringify(data) }, true);

export const deleteColumn = (id: number) =>
  apiFetch<{ ok: boolean }>(`/api/board/columns/${id}`, { method: 'DELETE' }, true);

export const reorderColumns = (column_ids: number[]) =>
  apiFetch<{ ok: boolean }>('/api/board/columns/reorder', { method: 'PUT', body: JSON.stringify({ column_ids }) }, true);

export const createCard = (data: {
  column_id: number;
  title: string;
  description?: string;
  priority?: CardPriority;
  due_date?: string;
  assigned_to?: string;
  client_id?: number | null;
  package_id?: number | null;
}) => apiFetch<BoardCard>('/api/board/cards', { method: 'POST', body: JSON.stringify(data) }, true);

export const updateCard = (
  id: number,
  data: {
    title?: string;
    description?: string;
    priority?: CardPriority;
    due_date?: string;
    assigned_to?: string;
    labels?: string[];
    client_id?: number | null;
    package_id?: number | null;
    gallery_id?: number | null;
  },
) => apiFetch<BoardCard>(`/api/board/cards/${id}`, { method: 'PATCH', body: JSON.stringify(data) }, true);

export const syncCardFavorites = (cardId: number) =>
  apiFetch<BoardComment>(`/api/board/cards/${cardId}/sync-favorites`, { method: 'POST' }, true);

export const deleteCard = (id: number) =>
  apiFetch<{ ok: boolean }>(`/api/board/cards/${id}`, { method: 'DELETE' }, true);

export const moveCard = (id: number, column_id: number, position?: number, confirm_rule = false) =>
  apiFetch<BoardCard & { rule_result?: MoveRuleResult }>(
    `/api/board/cards/${id}/move`,
    { method: 'POST', body: JSON.stringify({ column_id, position: position ?? null, confirm_rule }) },
    true,
  );

export const getRules = () => apiFetch<{ rules: BoardRule[] }>('/api/board/rules', {}, true);

export const saveRule = (columnId: number, data: Omit<BoardRule, 'column_id' | 'column_name'>) =>
  apiFetch<BoardRule>(`/api/board/columns/${columnId}/rule`, { method: 'PUT', body: JSON.stringify(data) }, true);

export const getTemplates = () => apiFetch<{ templates: ServiceTemplate[] }>('/api/board/templates', {}, true);

export const saveTemplate = (packageId: number, tasks: string[]) =>
  apiFetch<ServiceTemplate>(`/api/board/templates/${packageId}`, { method: 'PUT', body: JSON.stringify({ tasks }) }, true);

export const addSubtask = (cardId: number, title: string) =>
  apiFetch<BoardSubtask>(`/api/board/cards/${cardId}/subtasks`, { method: 'POST', body: JSON.stringify({ title }) }, true);

export const updateSubtask = (subtaskId: number, data: { title?: string; done?: boolean }) =>
  apiFetch<BoardSubtask>(`/api/board/subtasks/${subtaskId}`, { method: 'PATCH', body: JSON.stringify(data) }, true);

export const reorderSubtasks = (cardId: number, subtask_ids: number[]) =>
  apiFetch<{ ok: boolean }>(`/api/board/cards/${cardId}/subtasks/reorder`, { method: 'PUT', body: JSON.stringify({ subtask_ids }) }, true);

export const deleteSubtask = (subtaskId: number) =>
  apiFetch<{ ok: boolean }>(`/api/board/subtasks/${subtaskId}`, { method: 'DELETE' }, true);

export const addComment = (cardId: number, text: string, file?: File | null) => {
  const form = new FormData();
  form.append('text', text);
  if (file) form.append('file', file);
  return apiFetch<BoardComment>(`/api/board/cards/${cardId}/comments`, { method: 'POST', body: form }, true);
};

export const updateComment = (commentId: number, text: string) =>
  apiFetch<BoardComment>(`/api/board/comments/${commentId}`, { method: 'PATCH', body: JSON.stringify({ text }) }, true);

export const deleteComment = (commentId: number) =>
  apiFetch<{ ok: boolean }>(`/api/board/comments/${commentId}`, { method: 'DELETE' }, true);
