import { LawBook, LawSection, UserNote } from '../types';
import { syncFetch } from './syncQueue';

const CUSTOM_LAWS_KEY = 'thai_law_mate_custom_laws';
const CUSTOM_BOOKS_KEY = 'thai_law_mate_custom_books';
const NOTES_KEY = 'thai_law_mate_notes';

const readJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch {
    return fallback;
  }
};

const writeJson = <T,>(key: string, value: T) => {
  localStorage.setItem(key, JSON.stringify(value));
};

const postJson = (url: string, body: unknown) => syncFetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body)
});

export async function bootstrapNeonData(): Promise<void> {
  if (typeof window === 'undefined') return;

  const [remoteBooks, allKnownBooks, remoteLaws, remoteNotes] = await Promise.all([
    syncFetch('/api/books') as Promise<LawBook[]>,
    syncFetch('/api/books?includeDeleted=true') as Promise<{ id: string; isDeleted: boolean }[]>,
    syncFetch('/api/laws?limit=50000') as Promise<LawSection[]>,
    syncFetch('/api/notes') as Promise<Record<string, UserNote>>
  ]);

  const cloudBooks = remoteBooks.filter(book => book.isCustom);
  const cloudLaws = remoteLaws.filter(law => law.isCustom);
  const localBooks = readJson<LawBook[]>(CUSTOM_BOOKS_KEY, []);
  const localLaws = readJson<LawSection[]>(CUSTOM_LAWS_KEY, []);
  const localNotes = readJson<Record<string, UserNote>>(NOTES_KEY, {});

  const knownBookIds = new Set(allKnownBooks.map(b => b.id));
  const deletedBookIds = new Set(allKnownBooks.filter(b => b.isDeleted).map(b => b.id));

  // Push up only books the server has NEVER seen before — never resurrect a tombstoned one.
  const localOnlyBooks = localBooks.filter(book => !knownBookIds.has(book.id));
  if (localOnlyBooks.length) {
    await Promise.all(localOnlyBooks.map(book => postJson('/api/books', book)));
  }

  const cloudLawIds = new Set(cloudLaws.map(law => law.id));
  const localOnlyLaws = localLaws.filter(law => !cloudLawIds.has(law.id));
  if (localOnlyLaws.length) {
    await postJson('/api/laws', localOnlyLaws);
  }

  // Purge any book/section belonging to a book that's been tombstoned elsewhere.
  const mergedBooks = [...cloudBooks, ...localOnlyBooks].filter(b => !deletedBookIds.has(b.id));
  const mergedLaws = [...cloudLaws, ...localOnlyLaws].filter(
    l => !l.bookId || !deletedBookIds.has(l.bookId)
  );

  writeJson(CUSTOM_BOOKS_KEY, mergedBooks);
  writeJson(CUSTOM_LAWS_KEY, mergedLaws);

  if (Object.keys(remoteNotes).length > 0) {
    writeJson(NOTES_KEY, remoteNotes);
  } else if (Object.keys(localNotes).length > 0) {
    await Promise.all(Object.values(localNotes).map(note => postJson('/api/notes', note)));
    writeJson(NOTES_KEY, localNotes);
  }
}
