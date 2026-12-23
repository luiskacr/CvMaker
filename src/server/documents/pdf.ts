/**
 * PDF creation and reading. PDFs are printed by the Chrome or Edge already installed on the computer
 * (through playwright-core), so the app does not ship its own browser.
 */
import { chromium, type Browser } from 'playwright-core';
import { extractText, getDocumentProxy } from 'unpdf';
import { letterPageHtml } from '../../core/letter.ts';
import { cvPageHtml } from '../../core/render.ts';
import type { Cv, Letter } from '../../core/schema.ts';
import { UserError } from '../errors.ts';

export async function pdfText(data: Uint8Array): Promise<{ text: string; pages: number }> {
  const pdf = await getDocumentProxy(new Uint8Array(data));
  const { text, totalPages } = await extractText(pdf, { mergePages: false });
  return { text: text.join('\n'), pages: totalPages };
}

async function launchBrowser(): Promise<Browser> {
  for (const channel of ['chrome', 'msedge', undefined]) {
    try {
      return await chromium.launch({ channel });
    } catch {
      // Try the next browser.
    }
  }
  throw new UserError('errors.installBrowser');
}

/** Prints an HTML page to a tagged PDF, offline and with JavaScript disabled. */
export async function htmlToPdf(html: string): Promise<Uint8Array> {
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext({ javaScriptEnabled: false, offline: true });
    const page = await context.newPage();
    await page.setContent(html);
    return new Uint8Array(await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true }));
  } finally {
    await browser.close();
  }
}

export const cvToPdf = (cv: Cv) => htmlToPdf(cvPageHtml(cv));
export const letterToPdf = (letter: Letter) => htmlToPdf(letterPageHtml(letter));

/** True if a Chrome or Edge browser can be launched (tests that print PDFs skip otherwise). */
export async function canPrintPdf(): Promise<boolean> {
  try {
    await (await launchBrowser()).close();
    return true;
  } catch {
    return false;
  }
}
