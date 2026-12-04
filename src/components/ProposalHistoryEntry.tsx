import React from 'react';
import { ProposalHistoryItem } from '../types.ts';
import { StoryText } from './StoryText.tsx';

const DECISIONS: Record<string, { label: string; icon: string; color: string }> = {
  aprovada: { label: 'Proposta aprovada', icon: 'check_circle', color: 'text-tertiary' },
  rejeitada: { label: 'Proposta rejeitada', icon: 'cancel', color: 'text-error' },
  cancelada: { label: 'Proposta cancelada', icon: 'block', color: 'text-on-surface-variant' },
};

const formatDate = (iso: string) => new Date(iso).toLocaleString('pt-BR');

const outcome = (p: ProposalHistoryItem): string | null => {
  if (p.status === 'aprovada') {
    if (p.createdThisStory) return 'Criou esta User Story (v1).';
    if (p.appliedVersion) return `Aplicada na v${p.appliedVersion}.`;
    return 'Evidências da nova fonte vinculadas; o texto da User Story não mudou.';
  }
  if (p.status === 'rejeitada') return 'A User Story foi mantida.';
  return null;
};

// Evento de uma proposta das novas fontes no histórico da User Story: o recebimento da proposta ou a decisão.
export const ProposalHistoryEntry: React.FC<{ proposal: ProposalHistoryItem; event: 'created' | 'decided' }> = ({ proposal, event }) => {
  const decision = DECISIONS[proposal.status];
  const isDecision = event === 'decided' && decision;
  const title = isDecision ? decision.label : proposal.isCriteriaReview ? 'Proposta de critérios recebida' : 'Proposta das novas fontes recebida';
  const result = isDecision ? outcome(proposal) : null;

  return (
    <div data-testid="proposal-history" className="bg-secondary-fixed/10 rounded-xl p-4 border border-dashed border-secondary/30 flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`material-symbols-outlined text-[18px] ${isDecision ? decision.color : 'text-secondary'}`}>
            {isDecision ? decision.icon : 'difference'}
          </span>
          <span className="text-xs font-semibold text-on-surface">{title}</span>
          <span className="px-2 py-0.5 rounded-full bg-secondary-fixed/40 text-secondary text-[11px] font-semibold">{proposal.typeLabel}</span>
          <span className="text-[11px] text-on-surface-variant flex items-center gap-1">
            <span className="material-symbols-outlined text-[13px]">{isDecision ? 'person' : 'smart_toy'}</span>
            {isDecision ? `por ${proposal.decidedBy ?? 'analista'}` : 'pela IA'}
          </span>
          {!isDecision && proposal.status === 'pendente' && (
            <span className="text-[11px] text-[#92400e] font-semibold">· Aguardando decisão</span>
          )}
        </div>
        <span className="text-xs text-outline font-medium flex items-center gap-1">
          <span className="material-symbols-outlined text-[14px]">schedule</span>
          {formatDate(isDecision ? proposal.decidedAt ?? proposal.createdAt : proposal.createdAt)}
        </span>
      </div>

      {isDecision ? (
        <>
          {result && <p className="text-xs text-on-surface">{result}</p>}
          {proposal.reason && <p className="text-[11px] text-on-surface-variant"><span className="font-semibold">Motivo:</span> {proposal.reason}</p>}
        </>
      ) : (
        <>
          <p className="text-xs text-on-surface"><span className="font-semibold">Justificativa da IA:</span> {proposal.justification}</p>
          {proposal.proposedText && !proposal.isCriteriaReview && (
            <div className="bg-white p-3 rounded-lg border border-secondary/20">
              <p className="text-xs text-on-surface leading-relaxed"><StoryText text={proposal.proposedText} /></p>
            </div>
          )}
          {proposal.sources.length > 0 && (
            <span className="text-[11px] text-on-surface-variant flex items-center gap-1">
              <span className="material-symbols-outlined text-[13px]">source</span>
              Fontes: {proposal.sources.join(', ')}
            </span>
          )}
        </>
      )}
    </div>
  );
};
