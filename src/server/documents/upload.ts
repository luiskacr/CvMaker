/** Turns uploaded files (CV, LinkedIn export, transcripts) into plain text. */
import { strFromU8, unzipSync } from 'fflate';
import { UserError } from '../errors.ts';
import { docxText } from './docx.ts';
import { pdfText } from './pdf.ts';

/** From the official LinkedIn export, only profile data is read: never messages or connections. */
const LINKEDIN_PROFILE_FILES = [
  'Profile.csv',
  'Positions.csv',
  'Education.csv',
  'Skills.csv',
  'Certifications.csv',
  'Languages.csv',
  'Projects.csv',
];

export async function readUpload(name: string, data: Uint8Array): Promise<string> {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  let text = '';
  try {
    if (ext === 'pdf') text = (await pdfText(data)).text;
    else if (ext === 'docx') text = await docxText(data);
    else if (ext === 'zip') text = linkedinExport(data);
    else if (['txt', 'md', 'csv'].includes(ext)) text = new TextDecoder().decode(data);
    else if (ext === 'vtt' || ext === 'srt') text = cleanSubtitles(new TextDecoder().decode(data));
    else {
      throw new UserError('errors.uploadTypes');
    }
  } catch (e) {
    if (e instanceof UserError) throw e;
    throw new UserError('errors.fileUnreadable');
  }
  if (text.trim().length < 30) {
    throw new UserError('errors.noText');
  }
  return text;
}

function linkedinExport(data: Uint8Array): string {
  const baseName = (n: string) => n.split('/').pop() ?? '';
  const files = unzipSync(data, {
    filter: (f) => LINKEDIN_PROFILE_FILES.includes(baseName(f.name)) && f.originalSize < 5e6,
  });
  return Object.entries(files)
    .map(([n, d]) => `## ${baseName(n)}\n${strFromU8(d)}`)
    .join('\n\n');
}

/** Removes cue numbers, timestamps and headers from WebVTT/SRT subtitles, keeping what was said. */
export function cleanSubtitles(text: string): string {
  return text
    .replace(/^WEBVTT.*$/gm, '')
    .replace(/^NOTE\b.*$/gm, '')
    .replace(/^\d+\s*$/gm, '')
    .replace(/^[\d:.,]+ --> [\d:.,]+.*$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
