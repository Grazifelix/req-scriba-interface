import React from 'react';

interface ToastProps {
  message: string | null;
  icon?: string;
  /** Código da User Story a que o aviso se refere (ex.: "US-003"). */
  storyCode?: string;
  /** Abre a User Story; ausente quando o usuário já está nela. */
  onOpen?: () => void;
  onClose: () => void;
}

export const Toast: React.FC<ToastProps> = ({ message, icon = 'check_circle', storyCode, onOpen, onClose }) => {
  if (!message) return null;

  const content = (
    <>
      <span className="material-symbols-outlined text-[#6ffbbe] text-[20px]">{icon}</span>
      <span className="font-medium">
        {storyCode && <span className="font-bold">{storyCode} · </span>}
        {message}
      </span>
      {onOpen && <span className="material-symbols-outlined text-[16px] text-white/70">open_in_new</span>}
    </>
  );

  return (
    <div className="fixed bottom-6 right-6 z-50 bg-[#213145] text-[#eaf1ff] px-4 py-3 rounded-xl shadow-2xl font-sans text-sm flex items-center gap-3 border border-white/10 animate-in fade-in slide-in-from-bottom-4 duration-200">
      {onOpen ? (
        <button
          type="button"
          onClick={() => {
            onOpen();
            onClose();
          }}
          title={`Abrir ${storyCode ?? 'a User Story'}`}
          className="flex items-center gap-3 text-left rounded-lg -mx-2 -my-1 px-2 py-1 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
        >
          {content}
        </button>
      ) : (
        content
      )}
      <button
        onClick={onClose}
        className="ml-2 text-white/60 hover:text-white p-1 rounded transition-colors"
        aria-label="Fechar notificação"
      >
        <span className="material-symbols-outlined text-[16px]">close</span>
      </button>
    </div>
  );
};
