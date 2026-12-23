import { z } from './i18n';
import type { PasswordRule, StrengthWords } from '@/components/ui/password-strength';

/* What a password needs, in one place. These are the rules the log in service itself checks (Supabase, Authentication, Password
   requirements): a rule missing here is a sign-up that is refused at the last step in English. A symbol is one on the keyboard. */
const TESTS: [string, (v: string) => boolean, string, string][] = [
  ['length', v => v.length >= 8, '8 characters or more', '8 aksara atau lebih'],
  ['lower', v => /[a-z]/.test(v), 'A small letter (a to z)', 'Satu huruf kecil (a hingga z)'],
  ['upper', v => /[A-Z]/.test(v), 'A capital letter (A to Z)', 'Satu huruf besar (A hingga Z)'],
  ['digit', v => /[0-9]/.test(v), 'A number', 'Satu nombor'],
  ['symbol', v => /[!-/:-@[-`{-~]/.test(v), 'A symbol, for example ! or #', 'Satu simbol, contohnya ! atau #'],
];
export const strongPassword = (p: string) => TESTS.every(t => t[1](p));
export const passwordRules = (ms: boolean): PasswordRule[] => TESTS.map(([id, test, en, my]) => ({ id, test, label: ms ? my : z(en) }));
export const strengthWords = (ms: boolean): StrengthWords => ms
  ? { name: 'Kekuatan kata laluan', levels: ['Belum diisi', 'Lemah', 'Sederhana', 'Baik', 'Kuat'], guessed: 'Mudah diteka', met: 'dipenuhi', notMet: 'belum dipenuhi', needed: 'Masih perlu', allMet: 'Semua keperluan dipenuhi.' }
  : { name: z('Password strength'), levels: [z('Nothing typed yet'), z('Weak'), z('Fair'), z('Good password'), z('Strong')], guessed: z('Easy to guess'), met: z('met'), notMet: z('not met yet'), needed: z('Still needed'), allMet: z('All requirements met.') };
