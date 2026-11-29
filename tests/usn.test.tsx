import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthScreen } from '../src/components/AuthScreen';
import {
  deriveBranchFromUsn,
  deriveGraduationYearFromUsn,
  deriveSemesterFromUsn,
  syncBranchWithUsn,
  syncGraduationYearWithUsn,
  syncSemesterWithUsn,
} from '../src/utils/usn';

afterEach(() => {
  cleanup();
});

describe('USN branch, graduation year, and semester derivation', () => {
  it('derives branch from 2VD<yy><bb> USNs', () => {
    expect(deriveBranchFromUsn('2vd24cs067')).toBe('CSE');
    expect(deriveBranchFromUsn('2vd24ci012')).toBe('CSE(AIML)');
    expect(deriveBranchFromUsn('2vd24cd015')).toBe('CSE(DS)');
    expect(deriveBranchFromUsn('2vd24ec033')).toBe('ECE');
    expect(deriveBranchFromUsn('2vd24ee018')).toBe('EEE');
    expect(deriveBranchFromUsn('2vd24me009')).toBe('ME');
    expect(deriveBranchFromUsn('2vd24cv021')).toBe('CIVIL');
    expect(deriveBranchFromUsn('2vd24xx001')).toBeNull();
    expect(deriveBranchFromUsn('2vd24c')).toBeNull();
  });

  it('derives admission year + 4 from 2VD<yy> USNs', () => {
    expect(deriveGraduationYearFromUsn('2vd24cs067')).toBe(2028);
    expect(deriveGraduationYearFromUsn(' 2VD19CS014 ')).toBe(2023);
    expect(deriveGraduationYearFromUsn('2VD98CS001')).toBe(2002);
    expect(deriveGraduationYearFromUsn('2VD2')).toBeNull();
    expect(deriveGraduationYearFromUsn('1RV24CS001')).toBeNull();
    expect(deriveGraduationYearFromUsn('2VD32CS001')).toBeNull();
  });

  it('derives current semester (1..8) from 2VD<yy> USNs by academic term', () => {
    const nov2026 = new Date('2026-11-29T12:00:00Z');
    expect(deriveSemesterFromUsn('2vd26cs001', nov2026)).toBe(1);
    expect(deriveSemesterFromUsn('2vd25cs010', nov2026)).toBe(3);
    expect(deriveSemesterFromUsn('2vd24cs067', nov2026)).toBe(5);
    expect(deriveSemesterFromUsn('2vd23cs045', nov2026)).toBe(7);
    expect(deriveSemesterFromUsn('2vd22cs001', nov2026)).toBeNull();

    const feb2027 = new Date('2027-02-15T12:00:00Z');
    expect(deriveSemesterFromUsn('2vd24cs067', feb2027)).toBe(6);
    expect(deriveSemesterFromUsn('2vd23cs045', feb2027)).toBe(8);
  });

  it('preserves manual edits when USN code/year prefix does not change', () => {
    expect(syncBranchWithUsn('', '2vd24ci012', 'CSE')).toBe('CSE(AIML)');
    expect(syncBranchWithUsn('2vd24ci012', '2vd24ci099', 'ECE')).toBe('ECE');
    expect(syncBranchWithUsn('2vd24ci012', '2vd24cv012', 'ECE')).toBe('CIVIL');

    expect(syncGraduationYearWithUsn('', '2vd24cs067', 2022)).toBe(2028);
    expect(syncGraduationYearWithUsn('2vd24cs067', '2vd24cs068', 2029)).toBe(
      2029,
    );
    expect(syncGraduationYearWithUsn('2vd24cs067', '2vd23cs067', 2029)).toBe(
      2027,
    );

    const nov2026 = new Date('2026-11-29T12:00:00Z');
    expect(syncSemesterWithUsn('', '2vd24cs067', 1, nov2026)).toBe(5);
    expect(syncSemesterWithUsn('2vd24cs067', '2vd24cs068', 4, nov2026)).toBe(4);
    expect(syncSemesterWithUsn('2vd24cs067', '2vd23cs067', 4, nov2026)).toBe(7);
  });

  it('auto-fills and allows editing graduation year and branch in Alumni registration', () => {
    const { getByLabelText, getByDisplayValue } = render(
      <AuthScreen
        dbHealth={{
          status: 'ok',
          platform: 'PARTHA',
          databaseConfigured: true,
          databaseConnected: true,
        }}
        bootstrapStatus={{ hasAdmin: true, passcodeConfigured: true }}
        checkingConnection={false}
        onRetryHealth={vi.fn(async () => {})}
        onAuthenticated={vi.fn()}
        initialMode="register"
        initialRole="alumni"
      />,
    );

    const usnInput = getByLabelText('USN') as HTMLInputElement;
    const gradYearInput = getByDisplayValue('2022') as HTMLInputElement;
    const branchSelect = getByDisplayValue('CSE') as HTMLSelectElement;

    fireEvent.change(usnInput, { target: { value: '2vd24ci067' } });
    expect(gradYearInput.value).toBe('2028');
    expect(branchSelect.value).toBe('CSE(AIML)');

    fireEvent.change(gradYearInput, { target: { value: '2029' } });
    fireEvent.change(branchSelect, { target: { value: 'ECE' } });
    fireEvent.change(usnInput, { target: { value: '2vd24ci068' } });
    expect(gradYearInput.value).toBe('2029');
    expect(branchSelect.value).toBe('ECE');
  });
});
