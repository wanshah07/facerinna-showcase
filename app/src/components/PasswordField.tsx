import { useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useLang, z } from '../lib/i18n';

/** A password box with an eye button that shows or hides what was typed. The button is a real button that
    never sends the form, is reached with the keyboard after the box, and tells a screen reader whether the
    password is showing (aria-pressed). Its name stays the same in both states, as a toggle's should. */
export function PasswordField({ id, className = 'field', ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { id: string }) {
  const { lang } = useLang(); const ms = lang === 'ms';
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input {...rest} id={id} type={show ? 'text' : 'password'} className={`${className} !pr-12`} />
      <button type="button" data-testid={`${id}-eye`} aria-controls={id} aria-pressed={show} onClick={() => setShow(v => !v)}
        aria-label={ms ? 'Tunjukkan kata laluan' : z('Show password')}
        title={show ? (ms ? 'Sembunyikan kata laluan' : z('Hide password')) : (ms ? 'Tunjukkan kata laluan' : z('Show password'))}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-xl text-ink-soft hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-deep">
        {show ? <EyeOff className="h-[1.125rem] w-[1.125rem]" aria-hidden /> : <Eye className="h-[1.125rem] w-[1.125rem]" aria-hidden />}
      </button>
    </div>
  );
}
