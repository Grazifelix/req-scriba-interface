import React, { useEffect } from 'react';
import { activeSourceAnalysis, useJobs } from '../api/jobs.ts';
import { SECTIONS } from './AnalysisReviewModal.tsx';

// Prévia da análise das fontes em andamento: os itens aparecem nas mesmas seções da revisão, só leitura e sem
// código (a mescla com a análise anterior pode mudar FN/RN). A lista vem do job, atualizada pelo polling de
// useJobs. Quando o job termina, o modal fecha e o JobStatusBanner abre a revisão da análise gravada.
export const AnalysisPreviewModal: React.FC<{ projectId: string; onClose: () => void }> = ({ projectId, onClose }) => {
  const { data: jobs, isSuccess } = useJobs(projectId);
  const job = activeSourceAnalysis(jobs ?? []);
  const items = job?.analysisPreview ?? [];
  const finished = isSuccess && !job;

  useEffect(() => {
    if (finished) onClose();
  }, [finished, onClose]);

  return (
    <div className="fixed inset-0 z-50 bg-[#213145]/40 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="analysis-preview-title"
        className="bg-white w-full max-w-3xl max-h-[90vh] rounded-2xl shadow-2xl flex flex-col animate-in fade-in zoom-in-95 duration-200 border border-outline-variant/30"
      >
        <div className="flex items-start gap-3 p-6 pb-4 border-b border-outline-variant/20">
          <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]">psychology</span>
          </div>
          <div>
            <h2 id="analysis-preview-title" className="text-base font-bold text-on-surface">
              Análise das fontes em andamento
            </h2>
            <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
              Prévia do entendimento da IA sobre o projeto, atualizada enquanto ela escreve. Os códigos (FN, RN) e a
              revisão ficam disponíveis quando a análise terminar.
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 flex flex-col gap-5">
          <div role="status" className="flex items-start gap-2 text-xs text-on-surface bg-primary-fixed/30 border border-primary/20 rounded-lg px-3 py-2.5">
            <span className="inline-block w-3.5 h-3.5 mt-0.5 border-2 border-primary border-t-transparent rounded-full animate-spin shrink-0"></span>
            <span>
              {items.length === 0
                ? 'A IA está lendo as fontes. Os itens aparecem aqui assim que ela começar a escrever.'
                : `${items.length} ${items.length === 1 ? 'item escrito' : 'itens escritos'} até agora.`}
            </span>
          </div>

          {SECTIONS.map((section) => {
            const sectionItems = items.filter((i) => i.type === section.type);
            return (
              <section key={section.type} aria-labelledby={`previa-${section.type}`} className="flex flex-col gap-2">
                <div>
                  <h3 id={`previa-${section.type}`} className="text-xs font-bold text-on-surface">
                    {section.title} <span className="text-on-surface-variant font-semibold">({sectionItems.length})</span>
                  </h3>
                  <p className="text-[11px] text-on-surface-variant">{section.hint}</p>
                </div>

                {sectionItems.length === 0 && (
                  <p className="text-[11px] text-on-surface-variant bg-surface rounded-lg px-3 py-2">Nenhum item ainda.</p>
                )}

                {sectionItems.map((item, index) => (
                  <div
                    key={index}
                    data-testid="analysis-preview-item"
                    className="p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/20 flex flex-col gap-1.5"
                  >
                    <span className="font-mono text-[11px] font-bold text-primary">(prévia)</span>
                    <p className="text-xs text-on-surface">{item.text}</p>
                    {section.complementLabel && item.complement && (
                      <p className="text-xs text-on-surface-variant">
                        {section.complementLabel}: {item.complement}
                      </p>
                    )}
                  </div>
                ))}
              </section>
            );
          })}
        </div>

        <div className="p-4 px-6 border-t border-outline-variant/20 flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[11px] text-on-surface-variant">
            A revisão abre automaticamente quando a análise terminar; você pode fechar e continuar navegando.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto px-4 py-2 rounded-lg text-xs font-semibold text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
