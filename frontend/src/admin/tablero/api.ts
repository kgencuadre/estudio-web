import { apiFetch } from '../../api';
import type { BoardCard, BoardColumn, BoardComment, BoardData, BoardOptions, BoardSubtask, CardPriority, ServiceTemplate } from './types';

export const getBoard = () => apiFetch<BoardData>('/api/board', {}, true);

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
  },
) => apiFetch<BoardCard>(`/api/board/cards/${id}`, { method: 'PATCH', body: JSON.stringify(data) }, true);

export const deleteCard = (id: number) =>
  apiFetch<{ ok: boolean }>(`/api/board/cards/${id}`, { method: 'DELETE' }, true);

export const moveCard = (id: number, column_id: number, position?: number) =>
  apiFetch<BoardCard>(
    `/api/board/cards/${id}/move`,
    { method: 'POST', body: JSON.stringify({ column_id, position: position ?? null }) },
    true,
  );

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

export const deleteComment = (commentId: number) =>
  apiFetch<{ ok: boolean }>(`/api/board/comments/${commentId}`, { method: 'DELETE' }, true);
