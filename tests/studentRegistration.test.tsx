import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthScreen } from '../src/components/AuthScreen';
import { parthaApi } from '../src/services/api';
import {
  extractIndianPhoneDigits,
  normalizeIndianPhone,
} from '../src/utils/phone';

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe('Indian phone helpers and Student/Alumni registration forms', () => {
  it('validates and normalizes 10-digit Indian phone numbers', () => {
    expect(extractIndianPhoneDigits('+91 98765-43210')).toBe('9876543210');
    expect(extractIndianPhoneDigits('98abc7654321099')).toBe('9876543210');
    expect(normalizeIndianPhone('9876543210')).toBe('+919876543210');
    expect(normalizeIndianPhone('+91 98765 43210')).toBe('+919876543210');
    expect(normalizeIndianPhone('12345')).toBeNull();
    expect(normalizeIndianPhone('')).toBe('');
  });

  it('auto-derives editable Semester from USN, enforces +91 phone, and toggles Password in Student registration', async () => {
    const registerSpy = vi
      .spyOn(parthaApi, 'registerStudent')
      .mockResolvedValue({
        token: 'test-token',
        user: {
          id: 'stu-1',
          role: 'student',
          name: 'Aarav Kulkarni',
          email: 'aarav@klsvdit.edu.in',
          isActive: true,
          subtitle: 'Sem 4 CSE(AIML) · 2VD24AI012',
          branch: 'CSE(AIML)',
        },
      });
    const onAuthenticated = vi.fn();

    const { getByLabelText, getByRole, queryByText } = render(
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
        onAuthenticated={onAuthenticated}
        initialMode="register"
        initialRole="student"
      />,
    );

    const nameInput = getByLabelText('Full Name') as HTMLInputElement;
    const usnInput = getByLabelText('USN') as HTMLInputElement;
    const branchSelect = getByLabelText('Branch') as HTMLSelectElement;
    const semesterSelect = getByLabelText('Semester') as HTMLSelectElement;
    const phoneInput = getByLabelText('Phone Number') as HTMLInputElement;
    const emailInput = getByLabelText('College Email') as HTMLInputElement;
    const passwordInput = getByLabelText('Password') as HTMLInputElement;
    const toggleBtn = getByRole('button', { name: 'Show password' });

    expect(Array.from(semesterSelect.options).map((o) => o.text)).toEqual([
      '1st Semester',
      '2nd Semester',
      '3rd Semester',
      '4th Semester',
      '5th Semester',
      '6th Semester',
      '7th Semester',
      '8th Semester',
    ]);
    expect(Array.from(branchSelect.options).map((o) => o.value)).toEqual([
      'CSE',
      'CSE(AIML)',
      'CSE(DS)',
      'ECE',
      'ME',
      'EEE',
      'CIVIL',
    ]);
    expect(queryByText('Select Your Mentorship Goals')).toBeNull();

    // Auto-derived semester and branch from USN with manual override preserved
    fireEvent.change(usnInput, { target: { value: '2vd24ci067' } });
    expect(semesterSelect.value).toBe('5');
    expect(branchSelect.value).toBe('CSE(AIML)');
    fireEvent.change(usnInput, { target: { value: '2vd23cd045' } });
    expect(semesterSelect.value).toBe('7');
    expect(branchSelect.value).toBe('CSE(DS)');
    fireEvent.change(semesterSelect, { target: { value: '4' } });
    fireEvent.change(branchSelect, { target: { value: 'CSE(AIML)' } });
    expect(semesterSelect.value).toBe('4');
    fireEvent.change(usnInput, { target: { value: '2vd23cd099' } });
    expect(semesterSelect.value).toBe('4');
    expect(branchSelect.value).toBe('CSE(AIML)');

    expect(passwordInput.type).toBe('password');
    fireEvent.click(toggleBtn);
    expect(passwordInput.type).toBe('text');
    fireEvent.click(getByRole('button', { name: 'Hide password' }));
    expect(passwordInput.type).toBe('password');

    fireEvent.change(nameInput, { target: { value: 'Aarav Kulkarni' } });
    fireEvent.change(phoneInput, { target: { value: '+91 98765 43210' } });
    expect(phoneInput.value).toBe('9876543210');
    fireEvent.change(emailInput, { target: { value: 'aarav@klsvdit.edu.in' } });
    fireEvent.change(passwordInput, { target: { value: 'secret123' } });

    fireEvent.submit(nameInput.closest('form')!);

    await waitFor(() => expect(registerSpy).toHaveBeenCalledTimes(1));
    expect(registerSpy).toHaveBeenCalledWith({
      name: 'Aarav Kulkarni',
      email: 'aarav@klsvdit.edu.in',
      phone: '+919876543210',
      usn: '2vd23cd099',
      branch: 'CSE(AIML)',
      semester: 4,
      password: 'secret123',
    });
    expect(onAuthenticated).toHaveBeenCalledTimes(1);
  });

  it('requires +91 10-digit phone and supports password toggle in Alumni registration', async () => {
    const registerAlumniSpy = vi
      .spyOn(parthaApi, 'registerAlumni')
      .mockResolvedValue({
        token: 'alu-token',
        user: {
          id: 'alu-1',
          role: 'alumni',
          name: 'Meera Joshi',
          email: 'meera@example.com',
          isActive: true,
          subtitle: 'Software Professional · 2023 CSE',
          branch: 'CSE',
        },
      });
    const onAuthenticated = vi.fn();

    const { getByLabelText, getByRole, queryByText } = render(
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
          onAuthenticated={onAuthenticated}
          initialMode="register"
          initialRole="alumni"
        />,
      );

    expect(queryByText('Phone Number (optional)')).toBeNull();
    const phoneInput = getByLabelText('Phone Number') as HTMLInputElement;
    expect(phoneInput.required).toBe(true);

    const passwordInput = getByLabelText('Password') as HTMLInputElement;
    expect(passwordInput.type).toBe('password');
    fireEvent.click(getByRole('button', { name: 'Show password' }));
    expect(passwordInput.type).toBe('text');

    const usnInput = getByLabelText('USN') as HTMLInputElement;
    const form = usnInput.closest('form')!;
    const textInputs = form.querySelectorAll('input[type="text"]');
    fireEvent.change(textInputs[0], { target: { value: 'Meera Joshi' } });
    fireEvent.change(usnInput, { target: { value: '2vd19cs014' } });
    fireEvent.change(phoneInput, { target: { value: '9876543210' } });
    fireEvent.change(getByLabelText('Email'), {
      target: { value: 'meera@example.com' },
    });
    fireEvent.change(passwordInput, { target: { value: 'pass1234' } });

    fireEvent.submit(form);

    await waitFor(() => expect(registerAlumniSpy).toHaveBeenCalledTimes(1));
    expect(registerAlumniSpy).toHaveBeenCalledWith({
      name: 'Meera Joshi',
      email: 'meera@example.com',
      phone: '+919876543210',
      regNumber: '2vd19cs014',
      graduationYear: 2023,
      branch: 'CSE',
      password: 'pass1234',
    });
    expect(onAuthenticated).toHaveBeenCalledTimes(1);
  });
});
