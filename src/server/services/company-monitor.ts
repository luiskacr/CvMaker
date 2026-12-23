/**
 * Company monitor: checks the careers page of watched companies once a day and sends new matching
 * postings to the inbox. The person decides what to keep.
 */
import { translator } from '../../core/i18n.ts';
import type { Company } from '../../core/schema.ts';
import { listJobIds, readJobMeta } from '../storage/jobs.ts';
import { listCompanies, loadPerson, readCompany, readList, writeCompany } from '../storage/people.ts';
import { listPeople } from '../storage/store.ts';
import { addInboxItem, listInbox } from './inbox.ts';
import { fetchPosting, listPostings, type Posting } from './job-fetcher.ts';
import { getMarket } from './markets.ts';
import { NotFoundError } from '../errors.ts';

/** Postings sent to the inbox per check, so a large careers page does not flood it. */
const MAX_PROPOSALS_PER_CHECK = 15;
const DAY = 20 * 3600e3;

const normalize = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** "Data Engineer, Python" → ["data engineer", "python"]. */
export const keywordList = (k: string) =>
  k
    .split(',')
    .map((x) => normalize(x.trim()))
    .filter(Boolean);

export type CheckResult = { found: number; matched: number; proposed: number; error?: string };

export async function checkCompany(person: string, slug: string): Promise<CheckResult> {
  const company = await readCompany(person, slug);
  if (!company) throw new NotFoundError('errors.companyNotFound');
  const { config } = await loadPerson(person);
  const t = translator(config.uiLanguage);
  if (!company.careersUrl)
    return { found: 0, matched: 0, proposed: 0, error: t('companyMonitor.noCareersPage') };

  // Job APIs filter by country code; regions (remote, Europe) have none and do not filter.
  const countries = [
    ...new Set(config.markets.map((m) => getMarket(m).country.toLowerCase()).filter(Boolean)),
  ];
  let postings: Posting[];
  try {
    postings = await listPostings(company.careersUrl, countries);
  } catch (e) {
    const error = (e as Error).message;
    await writeCompany(person, slug, { ...company, lastChecked: new Date().toISOString(), lastError: error });
    return { found: 0, matched: 0, proposed: 0, error };
  }

  // The company's keywords; if it has none, those of the saved searches; if there are none, everything matches.
  const searches = await readList(person, 'searches');
  const keywords = keywordList(company.keywords).length
    ? keywordList(company.keywords)
    : searches.flatMap((s) => keywordList(s.keywords));
  const hits = (p: Posting) => keywords.filter((k) => normalize(`${p.title} ${p.location}`).includes(k));
  const matched = postings.filter((p) => !keywords.length || hits(p).length > 0);
  const seen = new Set(company.seen);
  const fresh = matched.filter((p) => !seen.has(p.id));

  const known = await knownUrls(person);
  let proposed = 0;
  for (const p of fresh.slice(0, MAX_PROPOSALS_PER_CHECK)) {
    if (known.has(p.url)) continue;
    const detail = await postingDetail(p, company);
    const text =
      detail.text.length >= 80
        ? detail.text
        : `${p.title}\n${p.location}\n${t('companyMonitor.jobPostedOnTheCareersPage', { name: company.name })} ${p.url}`;
    await addInboxItem(person, {
      title: p.title.slice(0, 200),
      company: company.name,
      location: p.location,
      url: p.url,
      text: text.slice(0, 50000),
      note: keywords.length
        ? `${t('companyMonitor.matches')}: ${hits(p).join(', ')}`
        : t('companyMonitor.newOnTheCareersPage'),
      agent: t('companyMonitor.companyMonitor'),
    });
    proposed++;
  }

  await writeCompany(person, slug, {
    ...company,
    lastChecked: new Date().toISOString(),
    lastCount: postings.length,
    lastError: '',
    seen: [...new Set([...company.seen, ...postings.map((p) => p.id)])].slice(-5000),
  });
  return { found: postings.length, matched: matched.length, proposed };
}

/** Links already saved as jobs or waiting in the inbox. */
async function knownUrls(person: string): Promise<Set<string>> {
  const urls = new Set((await listInbox(person)).map((x) => x.url));
  for (const id of await listJobIds(person)) {
    const meta = await readJobMeta(person, id);
    if (meta?.url) urls.add(meta.url);
  }
  return urls;
}

/** The full posting when the source has a detail page; the summary from the list otherwise. */
async function postingDetail(p: Posting, company: Company): Promise<Posting> {
  if (p.source === `${new URL(company.careersUrl).hostname} (links)`) return p;
  try {
    return { ...p, ...(await fetchPosting(p.url)), url: p.url };
  } catch {
    return p;
  }
}

/** Daily check of the watched companies of every person. */
export async function dailyCompanyCheck() {
  for (const person of await listPeople()) {
    for (const [slug, c] of Object.entries(await listCompanies(person))) {
      const due = !c.lastChecked || Date.now() - new Date(c.lastChecked).getTime() > DAY;
      if (c.watch && c.careersUrl && due) await checkCompany(person, slug);
    }
  }
}
