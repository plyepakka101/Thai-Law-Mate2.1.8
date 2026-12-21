import { LawSection } from '../types';
import { parseLaws } from './lawParser';
import { getLaws, getNotes } from './dataService';
import { getLocalItems } from './memorizeService';

/**
 * การนำเข้ากฎหมาย "ทั้งฉบับทับฉบับเดิม"
 *
 * บุ๊กมาร์ก (โน้ต/ไฮไลต์/ชุดท่องจำ/โฟลเดอร์) ผูกกับ id ของมาตรา ซึ่ง parseLaws สร้างแบบคงที่
 * เป็น `${bookId}-${เลขมาตรา}` ดังนั้นถ้าใช้ bookId เดิม บุ๊กมาร์กของมาตราที่ยังมีอยู่จะยังอยู่ครบ
 * ไฟล์นี้วิเคราะห์ว่ามาตราไหนเพิ่ม/ลบ/แก้ไข และบุ๊กมาร์กใดจะกลายเป็น "กำพร้า" (มาตราถูกยกเลิกหรือเปลี่ยนเลข)
 */

export interface SectionChange { id: string; sectionNumber: string; }
export interface OrphanBookmark { sectionId: string; kind: 'note' | 'memorize'; }

export interface ReplaceAnalysis {
  oldCount: number;
  newCount: number;
  added: SectionChange[];
  removed: SectionChange[];
  changed: SectionChange[];
  unchangedCount: number;
  bookmarkTotal: number;
  bookmarkKept: number;
  orphans: OrphanBookmark[];
  shrinkWarning: boolean;
  newLaws: LawSection[];
}

const normalize = (s: string) => s.replace(/\s+/g, ' ').trim();

export function analyzeReplacement(bookId: string, bookName: string, newContent: string): ReplaceAnalysis {
  const oldSecs = getLaws().filter(l => l.bookId === bookId);
  const newLaws = parseLaws(newContent.replace(/\r\n/g, '\n').trim(), bookId, bookName);
  const oldMap = new Map(oldSecs.map(s => [s.id, s]));
  const newMap = new Map(newLaws.map(s => [s.id, s]));

  const added: SectionChange[] = [];
  const removed: SectionChange[] = [];
  const changed: SectionChange[] = [];
  let unchangedCount = 0;

  for (const [id, sec] of newMap) {
    const prev = oldMap.get(id);
    if (!prev) added.push({ id, sectionNumber: sec.sectionNumber });
    else if (normalize(prev.content) !== normalize(sec.content)) changed.push({ id, sectionNumber: sec.sectionNumber });
    else unchangedCount++;
  }
  for (const [id, sec] of oldMap) {
    if (!newMap.has(id)) removed.push({ id, sectionNumber: sec.sectionNumber });
  }

  // บุ๊กมาร์กของเล่มนี้: โน้ต/ไฮไลต์ + รายการท่องจำ
  const prefix = `${bookId}-`;
  const bookmarks: OrphanBookmark[] = [];
  for (const [sectionId, note] of Object.entries(getNotes())) {
    if (sectionId.startsWith(prefix) && (note.text?.trim() || note.isHighlighted || note.textHighlights?.length)) {
      bookmarks.push({ sectionId, kind: 'note' });
    }
  }
  for (const item of getLocalItems()) {
    if (item.bookId === bookId || item.sectionId.startsWith(prefix)) bookmarks.push({ sectionId: item.sectionId, kind: 'memorize' });
  }
  const orphans = bookmarks.filter(b => !newMap.has(b.sectionId));

  return {
    oldCount: oldMap.size,
    newCount: newMap.size,
    added, removed, changed, unchangedCount,
    bookmarkTotal: bookmarks.length,
    bookmarkKept: bookmarks.length - orphans.length,
    orphans,
    shrinkWarning: oldMap.size > 0 && newMap.size < oldMap.size * 0.5,
    newLaws,
  };
}
