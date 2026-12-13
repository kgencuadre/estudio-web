// Mismo formato que pone el servidor (backend/services/page_meta.py): sin parpadeo ni nombre repetido.
export function pageTitle(section: string, studioName: string): string {
  const repeated = section.trim().toLowerCase() === studioName.trim().toLowerCase();
  return repeated ? studioName : `${section} | ${studioName}`;
}
