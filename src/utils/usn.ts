import type { BranchCode } from '../types';

const USN_BRANCH_MAP: Record<string, BranchCode> = {
  CS: 'CSE',
  CI: 'CSE(AIML)',
  CD: 'CSE(DS)',
  EC: 'ECE',
  EE: 'EEE',
  ME: 'ME',
  CV: 'CIVIL',
};

function parseUsnAdmissionYear(usn: string): number | null {
  const match = usn.trim().toUpperCase().match(/^2VD(\d{2})/);
  if (!match) return null;
  const twoDigitYear = Number.parseInt(match[1], 10);
  return twoDigitYear >= 90 ? 1900 + twoDigitYear : 2000 + twoDigitYear;
}

/**
 * Derives branch from a KLS VDIT USN (e.g. "2VD24CS067" -> "CSE",
 * "2VD24CI012" -> "CSE(AIML)", "2VD24CD012" -> "CSE(DS)", "2VD24CV012" -> "CIVIL").
 */
export function deriveBranchFromUsn(usn: string): BranchCode | null {
  const match = usn.trim().toUpperCase().match(/^2VD\d{2}([A-Z]{2})/);
  if (!match) return null;
  return USN_BRANCH_MAP[match[1]] ?? null;
}

/**
 * Derives expected graduation year (+4 years) from a KLS VDIT USN
 * (e.g. "2VD24CS067" -> 2024 + 4 = 2028), or null when not applicable.
 */
export function deriveGraduationYearFromUsn(usn: string): number | null {
  const admissionYear = parseUsnAdmissionYear(usn);
  if (admissionYear === null) return null;
  const graduationYear = admissionYear + 4;
  if (graduationYear < 1995 || graduationYear > 2035) {
    return null;
  }
  return graduationYear;
}

/**
 * Derives the current semester (1..8) from a KLS VDIT USN using the current
 * academic term (Jul–Dec odd semesters 1/3/5/7, Jan–Jun even semesters 2/4/6/8).
 */
export function deriveSemesterFromUsn(
  usn: string,
  referenceDate: Date = new Date(),
): number | null {
  const admissionYear = parseUsnAdmissionYear(usn);
  if (admissionYear === null) return null;
  const year = referenceDate.getFullYear();
  const isOddTerm = referenceDate.getMonth() >= 6;
  const academicStartYear = isOddTerm ? year : year - 1;
  const semester = (academicStartYear - admissionYear) * 2 + (isOddTerm ? 1 : 2);
  if (semester < 1 || semester > 8) {
    return null;
  }
  return semester;
}

/**
 * Returns the updated branch when the USN's derived branch changes, while
 * preserving manual edits when the USN branch code is unchanged.
 */
export function syncBranchWithUsn(
  prevUsn: string,
  nextUsn: string,
  currentBranch: BranchCode,
): BranchCode {
  const prevDerived = deriveBranchFromUsn(prevUsn);
  const nextDerived = deriveBranchFromUsn(nextUsn);
  if (nextDerived !== null && nextDerived !== prevDerived) {
    return nextDerived;
  }
  return currentBranch;
}

/**
 * Returns the updated graduation year when the USN's derived graduation year
 * changes, while preserving manual edits when the USN year prefix is unchanged.
 */
export function syncGraduationYearWithUsn(
  prevUsn: string,
  nextUsn: string,
  currentGradYear: number,
): number {
  const prevDerived = deriveGraduationYearFromUsn(prevUsn);
  const nextDerived = deriveGraduationYearFromUsn(nextUsn);
  if (nextDerived !== null && nextDerived !== prevDerived) {
    return nextDerived;
  }
  return currentGradYear;
}

/**
 * Returns the updated semester when the USN's derived semester changes, while
 * preserving manual edits when the USN year prefix is unchanged.
 */
export function syncSemesterWithUsn(
  prevUsn: string,
  nextUsn: string,
  currentSemester: number,
  referenceDate: Date = new Date(),
): number {
  const prevDerived = deriveSemesterFromUsn(prevUsn, referenceDate);
  const nextDerived = deriveSemesterFromUsn(nextUsn, referenceDate);
  if (nextDerived !== null && nextDerived !== prevDerived) {
    return nextDerived;
  }
  return currentSemester;
}
