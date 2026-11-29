import React from 'react';
import type { AuthUser } from '../api/auth.ts';

interface ProfileScreenProps {
  user: AuthUser;
  onLogout: () => void;
  onBack: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({ user, onLogout, onBack }) => (
  <div className="w-full max-w-lg mx-auto px-4 sm:px-6 py-10">
    <div className="bg-white rounded-xl p-6 shadow-xs border border-outline-variant/30 flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-bold text-on-surface">Sua conta</h1>
        <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
          Seu nome fica registrado como responsável pelas alterações no histórico das User Stories. Você vê apenas
          os projetos criados por você.
        </p>
      </div>

      <dl className="flex flex-col gap-3 text-sm">
        <div>
          <dt className="text-xs font-semibold text-on-surface-variant">Nome</dt>
          <dd className="text-on-surface break-words">{user.nome}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-on-surface-variant">E-mail</dt>
          <dd className="text-on-surface break-all">{user.email}</dd>
        </div>
      </dl>

      <div className="flex items-center justify-end gap-3 pt-2 border-t border-outline-variant/20">
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 rounded-lg bg-surface hover:bg-surface-container text-on-surface-variant text-xs font-semibold transition-colors cursor-pointer"
        >
          Voltar
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold transition-all shadow-xs cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]">logout</span>
          Sair
        </button>
      </div>
    </div>
  </div>
);
