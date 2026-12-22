import type { CandidateEvent, Car, CreateCarInput, CreateEventInput, Event } from '@carlog/contracts';

// Plates are typed in either alphabet; these Cyrillic letters look the same as Latin ones.
const LATIN: Record<string, string> = {
  А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X', І: 'I',
};

const code = (v: string | undefined): string =>
  (v ?? '').toUpperCase().replace(/[^\p{L}\p{N}]/gu, '').replace(/\p{Script=Cyrillic}/gu, (ch) => LATIN[ch] ?? ch);
const words = (v: string | undefined): string => (v ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

type CarIdentity = Pick<CreateCarInput, 'make' | 'model' | 'year' | 'vin' | 'licensePlate'>;

// 3: same VIN, 2: same plate, 1: same make, model and year with nothing against it, 0: another car.
function carMatch(a: CarIdentity, b: CarIdentity): 0 | 1 | 2 | 3 {
  const [vinA, vinB, plateA, plateB] = [code(a.vin), code(b.vin), code(a.licensePlate), code(b.licensePlate)];
  if (vinA && vinB) return vinA === vinB ? 3 : 0;
  if (plateA && plateB) return plateA === plateB ? 2 : 0;
  return words(a.make) === words(b.make) && words(a.model) === words(b.model) && a.year === b.year ? 1 : 0;
}

/** The car in the garage that `car` most likely is; `certain` when the VIN or the plate says so. */
export function findSameCar(car: CarIdentity, garage: Car[]): { car: Car; certain: boolean } | null {
  let best: { car: Car; score: number } | null = null;
  for (const candidate of garage) {
    const score = carMatch(car, candidate);
    if (score > (best?.score ?? 0)) best = { car: candidate, score };
  }
  return best ? { car: best.car, certain: best.score > 1 } : null;
}

// Records are copied into an export file as they are, so only a full match counts: a record
// wrongly taken for a known one would be left out without the owner noticing.
const recordKey = (e: CreateEventInput): string => JSON.stringify([
  e.date, e.category, e.mileage, e.cost, e.currency, words(e.title), e.works.map((w) => words(w.description)),
]);

/** Records of an export file that the car does not have yet. */
export function missingRecords(fromFile: CreateEventInput[], existing: Event[]): CreateEventInput[] {
  const known = new Set(existing.map(recordKey));
  return fromFile.filter((e) => !known.has(recordKey(e)));
}

// 0 means "not recorded" for both mileage and cost, so it neither confirms nor rules out.
const conflict = (a: number, b: number): boolean => a > 0 && b > 0 && a !== b;

/**
 * A record already in the history that a draft read from text or a photo seems to repeat.
 * Titles and works are worded differently on every reading, so they are not compared; the
 * result is only a hint for the owner, never a reason to drop the draft.
 */
export function findSimilarRecord(draft: CandidateEvent, existing: Event[]): Event | undefined {
  const mileage = draft.mileage ?? 0;
  return existing.find((e) => {
    if (!draft.date || e.date !== draft.date || conflict(e.mileage, mileage) || conflict(e.cost, draft.cost)) return false;
    const samePrice = e.cost > 0 && e.cost === draft.cost && e.currency === draft.currency;
    return e.category === draft.category || (samePrice && e.mileage > 0 && e.mileage === mileage);
  });
}
