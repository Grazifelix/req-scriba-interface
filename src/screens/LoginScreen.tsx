import React, { useState } from 'react';
import { ApiError, errorMessage } from '../api/client.ts';
import { login, register } from '../api/account.ts';
import {
  EMAIL_MAX_LENGTH,
  NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  Session,
  validateEmail,
  validateNewPassword,
} from '../api/auth.ts';

type Mode = 'entrar' | 'cadastrar';
type Field = 'nome' | 'email' | 'senha' | 'confirmacao';
type FieldErrors = Partial<Record<Field, string>>;

interface LoginScreenProps {
  onAuthenticated: (session: Session) => void;
  notice?: string | null;
}

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 bg-surface rounded-lg text-sm text-on-surface focus:outline-none focus:bg-white focus:ring-2 focus:ring-primary/30 border border-outline-variant/30 shadow-xs';

const validate = (mode: Mode, nome: string, email: string, senha: string, confirmacao: string): FieldErrors => {
  const errors: FieldErrors = {};
  const emailError = validateEmail(email);
  if (emailError) errors.email = emailError;
  if (mode === 'entrar') {
    if (!senha) errors.senha = 'Informe a senha.';
    return errors;
  }
  if (!nome) errors.nome = 'Informe seu nome.';
  const passwordError = validateNewPassword(senha);
  if (passwordError) errors.senha = passwordError;
  else if (senha !== confirmacao) errors.confirmacao = 'As senhas não conferem.';
  return errors;
};

interface InputProps {
  id: Field;
  label: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  maxLength: number;
  autoComplete: string;
  autoFocus?: boolean;
}

const LabeledInput: React.FC<InputProps> = ({ id, label, type = 'text', value, onChange, error, maxLength, autoComplete, autoFocus }) => (
  <div className="flex flex-col gap-1.5">
    <label htmlFor={`input-${id}`} className="text-xs font-semibold text-on-surface">
      {label}
    </label>
    <input
      id={`input-${id}`}
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      maxLength={maxLength}
      autoComplete={autoComplete}
      autoFocus={autoFocus}
      aria-invalid={!!error}
      aria-describedby={error ? `${id}-error` : undefined}
      className={INPUT_CLASS}
    />
    {error && (
      <span id={`${id}-error`} role="alert" className="text-xs text-error">
        {error}
      </span>
    )}
  </div>
);

export const LoginScreen: React.FC<LoginScreenProps> = ({ onAuthenticated, notice }) => {
  const [mode, setMode] = useState<Mode>('entrar');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const change = (field: Field, setter: (v: string) => void) => (value: string) => {
    setter(value);
    setErrors((prev) => ({ ...prev, [field]: undefined }));
    setFormError(null);
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setErrors({});
    setFormError(null);
    setSenha('');
    setConfirmacao('');
  };

  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    const trimmedName = nome.trim();
    const trimmedEmail = email.trim();
    const found = validate(mode, trimmedName, trimmedEmail, senha, confirmacao);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    setFormError(null);
    try {
      const session =
        mode === 'entrar' ? await login(trimmedEmail, senha) : await register(trimmedName, trimmedEmail, senha);
      onAuthenticated(session);
    } catch (error) {
      if (error instanceof ApiError && error.codigo === 'conflito') setErrors({ email: error.message });
      else setFormError(errorMessage(error));
      setSubmitting(false);
    }
  };

  const isLogin = mode === 'entrar';

  return (
    <div className="min-h-screen bg-surface flex flex-col items-center justify-center px-4 py-10 font-sans text-on-surface antialiased">
      <div className="flex items-center gap-2.5 mb-6">
        <div className="w-10 h-10 rounded-lg bg-primary text-on-primary flex items-center justify-center shadow-sm">
          <span className="material-symbols-outlined text-[22px]">history_edu</span>
        </div>
        <div className="flex flex-col">
          <span className="text-lg font-bold text-on-surface leading-tight tracking-tight">ReqScriba</span>
          <span className="text-[11px] text-on-surface-variant font-medium leading-none">Criador de Requisitos</span>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="w-full max-w-sm bg-white rounded-xl p-6 shadow-xs border border-outline-variant/30 flex flex-col gap-4"
      >
        <div role="tablist" aria-label="Acesso" className="grid grid-cols-2 gap-1 p-1 bg-surface-container-low rounded-lg">
          {(['entrar', 'cadastrar'] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => switchMode(m)}
              className={`py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                mode === m ? 'bg-white text-primary shadow-xs' : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {m === 'entrar' ? 'Entrar' : 'Criar conta'}
            </button>
          ))}
        </div>

        {notice && (
          <p role="status" className="text-xs text-on-surface-variant bg-surface-container-low rounded-lg px-3 py-2">
            {notice}
          </p>
        )}

        {!isLogin && (
          <LabeledInput id="nome" label="Nome" value={nome} onChange={change('nome', setNome)} error={errors.nome}
            maxLength={NAME_MAX_LENGTH} autoComplete="name" autoFocus />
        )}
        <LabeledInput id="email" label="E-mail" type="email" value={email} onChange={change('email', setEmail)}
          error={errors.email} maxLength={EMAIL_MAX_LENGTH} autoComplete="email" autoFocus={isLogin} />
        <LabeledInput id="senha" label="Senha" type="password" value={senha} onChange={change('senha', setSenha)}
          error={errors.senha} maxLength={PASSWORD_MAX_LENGTH} autoComplete={isLogin ? 'current-password' : 'new-password'} />
        {!isLogin && (
          <LabeledInput id="confirmacao" label="Confirme a senha" type="password" value={confirmacao}
            onChange={change('confirmacao', setConfirmacao)} error={errors.confirmacao}
            maxLength={PASSWORD_MAX_LENGTH} autoComplete="new-password" />
        )}

        {formError && (
          <p role="alert" className="text-xs text-error">
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full px-5 py-2.5 rounded-lg bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold transition-all shadow-xs cursor-pointer disabled:opacity-60 disabled:cursor-wait"
        >
          {submitting ? 'Aguarde…' : isLogin ? 'Entrar' : 'Criar conta'}
        </button>
      </form>
    </div>
  );
};
