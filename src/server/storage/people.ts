/**
 * Person repository. Each person is a folder under people/<person>/ with:
 *   config.yml  profile.yml  goals.yml  salary.yml  stories.yml  growth.yml  searches.yml
 *   cv-general.json  career.json  linkedin.json  salary-advice.json  patterns.json  explore.json
 *   sources/  jobs/  docs/  companies/  inbox/  chats/  trash/  history/  tasks/  results/  exports/
 */
import { z } from 'zod';
import { ensureIds } from '../../core/profile.ts';
import {
  Company,
  Config,
  Cv,
  Goals,
  Growth,
  Profile,
  Salary,
  SavedSearch,
  Story,
} from '../../core/schema.ts';
import { NotFoundError } from '../errors.ts';
import {
  createPerson,
  listFiles,
  listPeople,
  movePersonToTrash,
  personPath,
  readData,
  readOptional,
  removeFile,
  SAFE_ID,
  writeData,
} from './store.ts';

/** File names inside a person's folder. */
export const PERSON_FILES = {
  config: 'config.yml',
  profile: 'profile.yml',
  goals: 'goals.yml',
  cv: 'cv-general.json',
  salary: 'salary.yml',
  stories: 'stories.yml',
  growth: 'growth.yml',
  searches: 'searches.yml',
  career: 'career.json',
  linkedin: 'linkedin.json',
  salaryAdvice: 'salary-advice.json',
  patterns: 'patterns.json',
  explore: 'explore.json',
} as const;
export type PersonFile = keyof typeof PERSON_FILES;
export const personFile = (person: string, name: PersonFile) => personPath(person, PERSON_FILES[name]);

/** The core data of a person: what almost every request needs. */
export async function loadPerson(id: string) {
  const config = await readData(personFile(id, 'config'));
  if (!config) throw new NotFoundError('errors.personNotFound');
  const cv = await readData(personFile(id, 'cv'));
  return {
    config: Config.parse(config),
    profile: ensureIds(Profile.parse((await readData(personFile(id, 'profile'))) ?? {})),
    goals: Goals.parse((await readData(personFile(id, 'goals'))) ?? {}),
    cv: cv ? Cv.parse(cv) : null,
  };
}
export type PersonData = Awaited<ReturnType<typeof loadPerson>>;

export async function createPersonWithConfig(config: Config): Promise<string> {
  const id = await createPerson(config.name);
  await writeData(personFile(id, 'config'), config);
  return id;
}

/** Removes a person from the list; their folder goes to the data folder's trash (recoverable). */
export async function deletePerson(id: string): Promise<void> {
  if (!(await readData(personFile(id, 'config')))) throw new NotFoundError('errors.personNotFound');
  await movePersonToTrash(id);
}

export async function listPeopleSummaries(): Promise<{ id: string; name: string }[]> {
  const out = [];
  for (const id of await listPeople()) {
    const config = await readOptional(personFile(id, 'config'), Config);
    if (config) out.push({ id, name: config.name });
  }
  return out;
}

export const readSalary = async (id: string) =>
  Salary.parse((await readData(personFile(id, 'salary'))) ?? {});

/** Lists stored as YAML arrays. A damaged file reads as empty rather than breaking the page. */
const LISTS = { stories: Story.array(), growth: Growth.array(), searches: SavedSearch.array() } as const;
type ListName = keyof typeof LISTS;

export async function readList<K extends ListName>(id: string, name: K): Promise<z.infer<(typeof LISTS)[K]>> {
  const raw = await readData(personFile(id, name));
  if (!Array.isArray(raw)) return [] as z.infer<(typeof LISTS)[K]>;
  const schema = LISTS[name].element;
  return raw.flatMap((x) => {
    const r = schema.safeParse(x);
    return r.success ? [r.data] : [];
  }) as z.infer<(typeof LISTS)[K]>;
}

export async function writeList(id: string, name: ListName, value: unknown) {
  await writeData(personFile(id, name), LISTS[name].parse(value));
}

// --- Companies: people/<person>/companies/<slug>.yml ---

const companyFile = (id: string, company: string) => {
  if (!SAFE_ID.test(company)) throw new NotFoundError('errors.companyNotFound');
  return personPath(id, 'companies', `${company}.yml`);
};

export async function listCompanies(id: string): Promise<Record<string, Company>> {
  const out: Record<string, Company> = {};
  for (const f of (await listFiles(personPath(id, 'companies'))).filter((x) => x.endsWith('.yml'))) {
    const company = await readOptional(personPath(id, 'companies', f), Company);
    if (company) out[f.slice(0, -4)] = company;
  }
  return out;
}

export const readCompany = (id: string, company: string) => readOptional(companyFile(id, company), Company);

/** Saves what the person edits. Monitor fields (seen, last check) are owned by the server and kept. */
export async function saveCompany(id: string, company: string, input: unknown) {
  const next = Company.parse(input);
  const previous = await readCompany(id, company);
  const monitor = previous
    ? {
        seen: previous.seen,
        lastChecked: previous.lastChecked,
        lastCount: previous.lastCount,
        lastError: previous.lastError,
      }
    : {};
  await writeData(companyFile(id, company), { ...next, ...monitor });
}

/** Overwrites the whole record, monitor fields included. Only the company monitor uses it. */
export const writeCompany = (id: string, company: string, value: Company) =>
  writeData(companyFile(id, company), value);

export const deleteCompany = (id: string, company: string) => removeFile(companyFile(id, company));
