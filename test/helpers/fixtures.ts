/** Sample data for tests. Fictional person: never use real data from data/ in tests. */
import { ensureIds } from '../../src/core/profile.ts';
import { Config, Profile } from '../../src/core/schema.ts';

export const profile = ensureIds(
  Profile.parse({
    contact: {
      name: 'Ana Núñez Peña',
      email: 'ana@example.com',
      phone: '+506 8888 0000',
      location: 'San José, Costa Rica',
      links: ['linkedin.com/in/ana-example'],
    },
    headline: 'Senior Software Engineer',
    summary: 'Engineer with experience in payment & logistics platforms.',
    experience: [
      {
        company: 'Acme',
        title: 'Senior Engineer',
        location: 'Heredia',
        start: '2021-03',
        bullets: [
          { text: 'Cut the wait time from 40 s to 2 s with an asynchronous queue.' },
          { text: 'Mentored 3 <junior> engineers.' },
        ],
      },
      {
        company: 'Beta',
        title: 'Developer',
        location: 'San José',
        start: '2017-01',
        end: '2020-02',
        bullets: [{ text: 'Maintained APIs in Node.js and PostgreSQL.' }],
      },
    ],
    education: [
      { school: 'Universidad de Costa Rica', degree: 'BSc in Computer Science', start: '2013', end: '2017' },
    ],
    skills: [{ label: 'Languages', text: 'TypeScript, SQL, Python' }],
    languages: [{ label: 'English', text: 'C1' }],
    certifications: [{ label: 'AWS SAA', text: '2024' }],
  }),
);

export const config = Config.parse({ name: 'Ana', uiLanguage: 'en', cvLanguage: 'en', markets: ['cr'] });

/** A job posting long enough to be accepted (80+ characters). */
export const posting = `Backend Engineer at Zeta.
Requirements: 4+ years with Node.js, PostgreSQL, AWS. Nice to have: Kubernetes.
Remote from Latin America.`;

/** A valid answer for the "job" task, as an AI or a chat would return it. */
export const jobAnalysis = {
  title: 'Backend Engineer',
  company: 'Zeta',
  location: 'Remote',
  language: 'en',
  seniority: 'Senior',
  summary: 'Backend role',
  remote: { mode: 'remote', regions: 'LatAm', fitsMarket: 'yes' },
  salary: '',
  requirements: [
    { id: '', text: 'Node.js', kind: 'essential', status: 'meets', evidence: ['exp-2'], note: '' },
    { id: '', text: 'Kubernetes', kind: 'nice', status: 'missing', evidence: [], note: '' },
    { id: '', text: 'AWS', kind: 'essential', status: 'meets', evidence: [], note: '' },
  ],
  keywords: [{ term: 'Node.js', found: true }],
  knockouts: [],
  decision: { value: 'apply', why: 'Meets the essentials' },
};
