/**
 * Exported files must be readable by machines: every text present and in order.
 * PDFs are printed with the installed Chrome or Edge; without one, these tests are skipped.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { newLetter } from '../../src/core/letter.ts';
import { buildCv } from '../../src/core/profile.ts';
import { TEMPLATES } from '../../src/core/templates.ts';
import { exportCv, exportLetter } from '../../src/server/documents/export.ts';
import { canPrintPdf } from '../../src/server/documents/pdf.ts';
import { profile } from '../helpers/fixtures.ts';

const skip = (await canPrintPdf()) ? false : 'Chrome or Edge is not installed';

describe('CV exports are readable', { skip }, () => {
  for (const template of TEMPLATES) {
    it(`PDF and DOCX: ${template.id}`, async () => {
      const cv = buildCv(profile, {
        language: 'es',
        template: template.id,
        paper: template.id === 'europe' ? 'A4' : 'Letter',
      });
      for (const format of ['pdf', 'docx'] as const) {
        const { checks } = await exportCv(cv, format);
        assert.deepEqual(
          checks.filter((c) => !c.ok),
          [],
          `${template.id} ${format}`,
        );
      }
    });
  }
});

describe('letter exports are readable', { skip }, () => {
  it('PDF and DOCX contain every paragraph', async () => {
    const letter = {
      ...newLetter(profile, 'en'),
      recipient: 'Zeta',
      body: 'First paragraph.\n\nSecond paragraph with ñ and é.',
    };
    for (const format of ['pdf', 'docx'] as const) {
      const { checks } = await exportLetter(letter, format);
      assert.ok(
        checks.every((c) => c.ok),
        `${format}: ${JSON.stringify(checks)}`,
      );
    }
  });
});
