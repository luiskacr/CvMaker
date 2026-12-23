/**
 * Países y regiones donde se puede buscar, con sitios recomendados.
 * Investigado el 2026-12-09 (fuentes en docs/15-donde-buscar.md). verified=false: conocido pero no confirmado en esa investigación.
 */
export type Site = {
  name: string;
  url: string;
  kind: 'general' | 'tech' | 'remote' | 'gov' | 'startup' | 'multinational';
  noteEs: string;
  noteEn: string;
  verified: boolean;
  linkedin?: boolean;
};
export type Market = {
  id: string;
  es: string;
  en: string;
  place: string;
  paper: 'Letter' | 'A4';
  europe?: boolean;
  sites: Site[];
};

const LI = (geo: string): Site => ({
  name: 'LinkedIn',
  url: `https://www.linkedin.com/jobs/search/?location=${encodeURIComponent(geo)}`,
  kind: 'general',
  noteEs: 'Imprescindible para multinacionales. Copie el texto de la vacante a CvMaker.',
  noteEn: 'Essential for multinationals. Copy the job text into CvMaker.',
  verified: true,
  linkedin: true,
});
const INDEED = (host: string, verified = true): Site => ({
  name: 'Indeed',
  url: `https://${host}`,
  kind: 'general',
  noteEs: 'Agregador grande de vacantes.',
  noteEn: 'Large job aggregator.',
  verified,
});

export const MARKETS: Market[] = [
  {
    id: 'cr',
    es: 'Costa Rica',
    en: 'Costa Rica',
    place: 'Costa Rica',
    paper: 'Letter',
    sites: [
      LI('Costa Rica'),
      {
        name: 'Computrabajo',
        url: 'https://cr.computrabajo.com',
        kind: 'general',
        noteEs: 'Referencia para empleo local en todos los sectores.',
        noteEn: 'Reference for local jobs in all sectors.',
        verified: true,
      },
      {
        name: 'elempleo',
        url: 'https://www.elempleo.com/cr/ofertas-empleo/',
        kind: 'general',
        noteEs: 'Incluye multinacionales.',
        noteEn: 'Includes multinationals.',
        verified: true,
      },
      {
        name: 'TopTrabajos',
        url: 'https://www.toptrabajos.com/cr/',
        kind: 'general',
        noteEs: 'Filtros por modalidad (remoto, presencial).',
        noteEn: 'Filters by work mode (remote, on-site).',
        verified: true,
      },
      {
        name: 'CINDE Jobs',
        url: 'https://cindejobs.com/en',
        kind: 'multinational',
        noteEs: 'Multinacionales instaladas en el país; ferias con prueba de inglés.',
        noteEn: 'Multinationals in the country; job fairs with English test.',
        verified: true,
      },
    ],
  },
  {
    id: 'us',
    es: 'Estados Unidos',
    en: 'United States',
    place: 'United States',
    paper: 'Letter',
    sites: [
      LI('United States'),
      INDEED('www.indeed.com'),
      {
        name: 'Dice',
        url: 'https://www.dice.com',
        kind: 'tech',
        noteEs: 'Tecnología: software, datos, ciberseguridad.',
        noteEn: 'Tech: software, data, cybersecurity.',
        verified: true,
      },
      {
        name: 'Built In',
        url: 'https://builtin.com/jobs',
        kind: 'tech',
        noteEs: 'Empresas tecnológicas por ciudad.',
        noteEn: 'Tech companies by city.',
        verified: true,
      },
      {
        name: 'Wellfound',
        url: 'https://wellfound.com/jobs',
        kind: 'startup',
        noteEs: 'Startups; suele mostrar salario y acciones.',
        noteEn: 'Startups; often shows salary and equity.',
        verified: true,
      },
      {
        name: 'USAJOBS',
        url: 'https://www.usajobs.gov',
        kind: 'gov',
        noteEs: 'Gobierno federal (requiere ciudadanía en la mayoría).',
        noteEn: 'Federal government (most require citizenship).',
        verified: true,
      },
    ],
  },
  {
    id: 'ca',
    es: 'Canadá',
    en: 'Canada',
    place: 'Canada',
    paper: 'Letter',
    sites: [
      {
        name: 'Job Bank',
        url: 'https://www.jobbank.gc.ca',
        kind: 'gov',
        noteEs: 'Servicio nacional del gobierno.',
        noteEn: 'National government service.',
        verified: true,
      },
      LI('Canada'),
      INDEED('ca.indeed.com'),
      {
        name: 'Wellfound',
        url: 'https://wellfound.com/jobs',
        kind: 'startup',
        noteEs: 'Startups de EE. UU. y Canadá.',
        noteEn: 'US and Canada startups.',
        verified: true,
      },
    ],
  },
  {
    id: 'mx',
    es: 'México',
    en: 'Mexico',
    place: 'México',
    paper: 'Letter',
    sites: [
      LI('México'),
      {
        name: 'OCC Mundial',
        url: 'https://www.occ.com.mx',
        kind: 'general',
        noteEs: 'Bolsa grande de México.',
        noteEn: 'Large Mexican job board.',
        verified: false,
      },
      {
        name: 'Computrabajo',
        url: 'https://mx.computrabajo.com',
        kind: 'general',
        noteEs: 'Empleo local.',
        noteEn: 'Local jobs.',
        verified: false,
      },
      INDEED('mx.indeed.com', false),
    ],
  },
  {
    id: 'co',
    es: 'Colombia',
    en: 'Colombia',
    place: 'Colombia',
    paper: 'Letter',
    sites: [
      LI('Colombia'),
      {
        name: 'elempleo',
        url: 'https://www.elempleo.com/co/',
        kind: 'general',
        noteEs: 'Bolsa grande de Colombia.',
        noteEn: 'Large Colombian job board.',
        verified: false,
      },
      {
        name: 'Computrabajo',
        url: 'https://co.computrabajo.com',
        kind: 'general',
        noteEs: 'Empleo local.',
        noteEn: 'Local jobs.',
        verified: false,
      },
    ],
  },
  {
    id: 'es',
    es: 'España',
    en: 'Spain',
    place: 'España',
    paper: 'A4',
    europe: true,
    sites: [
      {
        name: 'InfoJobs',
        url: 'https://www.infojobs.net',
        kind: 'general',
        noteEs: 'Líder del mercado español.',
        noteEn: 'Spanish market leader.',
        verified: true,
      },
      {
        name: 'Tecnoempleo',
        url: 'https://www.tecnoempleo.com',
        kind: 'tech',
        noteEs: 'Tecnología.',
        noteEn: 'Tech.',
        verified: true,
      },
      LI('España'),
      INDEED('es.indeed.com', false),
    ],
  },
  {
    id: 'de',
    es: 'Alemania',
    en: 'Germany',
    place: 'Deutschland',
    paper: 'A4',
    europe: true,
    sites: [
      {
        name: 'StepStone',
        url: 'https://www.stepstone.de',
        kind: 'general',
        noteEs: 'La más usada en Alemania.',
        noteEn: 'Most used in Germany.',
        verified: true,
      },
      {
        name: 'WeAreDevelopers',
        url: 'https://www.wearedevelopers.com/jobs',
        kind: 'tech',
        noteEs: 'Tecnología en Alemania y Europa.',
        noteEn: 'Tech in Germany and Europe.',
        verified: true,
      },
      {
        name: 'XING',
        url: 'https://www.xing.com/jobs',
        kind: 'general',
        noteEs: 'Red profesional de Alemania, Austria y Suiza.',
        noteEn: 'Professional network for DACH.',
        verified: true,
      },
      LI('Germany'),
    ],
  },
  {
    id: 'uk',
    es: 'Reino Unido',
    en: 'United Kingdom',
    place: 'United Kingdom',
    paper: 'A4',
    europe: true,
    sites: [
      {
        name: 'Reed',
        url: 'https://www.reed.co.uk',
        kind: 'general',
        noteEs: 'General.',
        noteEn: 'General.',
        verified: true,
      },
      {
        name: 'Totaljobs',
        url: 'https://www.totaljobs.com',
        kind: 'general',
        noteEs: 'General.',
        noteEn: 'General.',
        verified: true,
      },
      {
        name: 'CWJobs',
        url: 'https://www.cwjobs.co.uk',
        kind: 'tech',
        noteEs: 'Tecnología.',
        noteEn: 'Tech.',
        verified: true,
      },
      LI('United Kingdom'),
    ],
  },
  {
    id: 'nl',
    es: 'Países Bajos',
    en: 'Netherlands',
    place: 'Nederland',
    paper: 'A4',
    europe: true,
    sites: [
      {
        name: 'Nationale Vacaturebank',
        url: 'https://www.nationalevacaturebank.nl',
        kind: 'general',
        noteEs: 'Bolsa grande (las fuentes no coinciden en cuál es la mayor).',
        noteEn: 'Large board (sources disagree on the largest).',
        verified: true,
      },
      {
        name: 'Werk.nl',
        url: 'https://www.werk.nl',
        kind: 'gov',
        noteEs: 'Del gobierno.',
        noteEn: 'Government-backed.',
        verified: true,
      },
      LI('Netherlands'),
    ],
  },
  {
    id: 'eu',
    es: 'Europa (varios países)',
    en: 'Europe (several countries)',
    place: 'Europe',
    paper: 'A4',
    europe: true,
    sites: [
      LI('European Union'),
      INDEED('www.indeed.com', true),
      {
        name: 'EURES',
        url: 'https://eures.europa.eu',
        kind: 'gov',
        noteEs: 'Portal europeo de movilidad laboral.',
        noteEn: 'European job mobility portal.',
        verified: false,
      },
      {
        name: 'WeAreDevelopers',
        url: 'https://www.wearedevelopers.com/jobs',
        kind: 'tech',
        noteEs: 'Tecnología en Europa.',
        noteEn: 'Tech in Europe.',
        verified: true,
      },
    ],
  },
  {
    id: 'remote-latam',
    es: 'Remoto desde Latinoamérica',
    en: 'Remote from Latin America',
    place: 'Latin America',
    paper: 'Letter',
    sites: [
      {
        name: 'Torre',
        url: 'https://torre.ai',
        kind: 'remote',
        noteEs: 'Remoto en Latinoamérica, perfiles por habilidades.',
        noteEn: 'Remote in LatAm, skills-based profiles.',
        verified: false,
      },
      {
        name: 'Get on Board',
        url: 'https://www.getonbrd.com',
        kind: 'tech',
        noteEs: 'Tecnología en Latinoamérica.',
        noteEn: 'Tech in LatAm.',
        verified: false,
      },
      {
        name: 'Remote OK',
        url: 'https://remoteok.com',
        kind: 'remote',
        noteEs: 'Muy usada por desarrolladores de la región.',
        noteEn: 'Popular with LatAm developers.',
        verified: true,
      },
      {
        name: 'We Work Remotely',
        url: 'https://weworkremotely.com',
        kind: 'remote',
        noteEs: 'Empresas con equipos distribuidos.',
        noteEn: 'Distributed-team companies.',
        verified: true,
      },
      LI('Latin America'),
    ],
  },
  {
    id: 'remote',
    es: 'Remoto global',
    en: 'Remote worldwide',
    place: 'Remote',
    paper: 'Letter',
    sites: [
      {
        name: 'We Work Remotely',
        url: 'https://weworkremotely.com',
        kind: 'remote',
        noteEs: 'Empresas con equipos distribuidos.',
        noteEn: 'Distributed-team companies.',
        verified: true,
      },
      {
        name: 'Remote OK',
        url: 'https://remoteok.com',
        kind: 'remote',
        noteEs: 'Remoto global.',
        noteEn: 'Global remote.',
        verified: true,
      },
      {
        name: 'Remotive',
        url: 'https://remotive.com',
        kind: 'remote',
        noteEs: 'Remoto curado.',
        noteEn: 'Curated remote.',
        verified: false,
      },
      {
        name: 'Himalayas',
        url: 'https://himalayas.app/jobs',
        kind: 'remote',
        noteEs: 'Remoto con salario visible.',
        noteEn: 'Remote with visible salary.',
        verified: false,
      },
      {
        name: 'Wellfound',
        url: 'https://wellfound.com/remote',
        kind: 'startup',
        noteEs: 'Startups remotas.',
        noteEn: 'Remote startups.',
        verified: true,
      },
    ],
  },
];
export const MARKET_IDS = MARKETS.map((m) => m.id) as [string, ...string[]];
export const marketOf = (id: string) => MARKETS.find((m) => m.id === id) ?? MARKETS[0];
const LEGACY: Record<string, string> = { cr: 'cr', us: 'us', eu: 'eu' };
export const legacyMarket = (m: string) => LEGACY[m] ?? 'cr';
export const marketsText = (ids: string[]) => ids.map((i) => marketOf(i).es).join(', ');
/** Búsqueda en Google limitada al sitio: funciona igual en todos, sin depender de cómo arma sus enlaces. */
export const siteSearch = (s: Site, q: string, m: Market) =>
  s.linkedin
    ? `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(q)}&location=${encodeURIComponent(m.place)}`
    : `https://www.google.com/search?q=${encodeURIComponent(`site:${new URL(s.url).hostname.replace(/^www\./, '')} ${q}`)}`;
