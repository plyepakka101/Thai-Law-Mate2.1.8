// Visual classification for Thai legal text lines.
// Enumerated sub-clauses are indented; ordinary lines are treated as paragraphs.
export type LineKind = 'para' | 'sub';

export interface LineInfo {
  kind: LineKind;
  paraNo?: number;
}

const SUB_REGEX = /^\\s*(?:[（(]\\s*[๐-๙0-9ก-ฮa-zA-Z]{1,3}(?:\\s*(?:ทวิ|ตรี|จัตวา|เบญจ|ฉอ|สัปต|สัตต|อัฐ|อัฏฐ|อัฎฐ|นพ|นว|ทศ))?(?:\\/[๐-๙0-9]+)?\\s*[）)]|[๐-๙0-9]{1,3}\\.\\s|[（(][ก-ฮ][）)])/;

export function classifyLines(lines: string[]): { infos: LineInfo[]; paraCount: number } {
  let paraNo = 0;
  const infos = lines.map((line): LineInfo => {
    if (SUB_REGEX.test(line) || !line.trim()) return { kind: 'sub' };
    paraNo += 1;
    return { kind: 'para', paraNo };
  });
  return { infos, paraCount: paraNo };
}
