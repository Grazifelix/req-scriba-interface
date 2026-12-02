import React, { useState } from 'react';
import { MissingInfo } from '../types.ts';

interface SourceGapsCardProps {
  missingInfo: MissingInfo[];
  unsupportedClaims: string[];
  onOpenSources: () => void;
}

interface GapItem {
  label: string;
  text: string;
}

// Nome amigável de cada elemento/componente registrado pelo backend.
const ELEMENT_LABELS: Record<string, string> = {
  perfil: 'Quem usa',
  funcionalidade: 'O que precisa',
  beneficio: 'Para quê',
  conflito: 'Informação conflitante',
  fluxo_incompleto: 'Fluxo incompleto',
  duplicidade: 'Possível duplicidade',
  granularidade: 'História grande demais',
  geral: 'Geral',
};

const labelFor = (element: string) => ELEMENT_LABELS[element.trim().toLowerCase()] ?? 'Geral';

const unquote = (text: string) => text.trim().replace(/^"|"$/g, '');

// Mensagens técnicas da validação de rastreabilidade (app/domain/traceability.py e services/candidates.py)
// reescritas em linguagem simples; as demais seguem o formato "componente: descrição" ou texto livre.
const toClaimItem = (claim: string): GapItem => {
  const citation = claim.match(/^Citação não encontrada (?:no trecho \S+|nos trechos citados): (.*)$/s);
  if (citation) {
    return { label: 'Citação', text: `O texto citado não aparece na fonte original: “${unquote(citation[1])}”.` };
  }
  if (claim.startsWith('Referência a trecho inexistente')) {
    return { label: 'Fonte', text: 'A história aponta para um trecho que não existe nas fontes do projeto.' };
  }
  if (claim.startsWith('Nenhum trecho das fontes')) {
    return { label: 'Fonte', text: 'Nenhum áudio ou documento foi apontado como origem desta história.' };
  }
  const part = claim.match(/^(perfil|funcionalidade|beneficio|benefício)\s*:\s*(.+)$/is);
  if (part) {
    const key = part[1].toLowerCase() === 'benefício' ? 'beneficio' : part[1].toLowerCase();
    return { label: labelFor(key), text: part[2] };
  }
  return { label: 'Geral', text: claim };
};

const dedupe = (items: GapItem[]) =>
  items.filter((item, i) => items.findIndex((o) => o.label === item.label && o.text === item.text) === i);

const GapList: React.FC<{ title: string; hint: string; items: GapItem[] }> = ({ title, hint, items }) => (
  <div className="flex flex-col gap-2">
    <div>
      <h4 className="text-xs font-bold text-[#78350f]">{title}</h4>
      <p className="text-[11px] text-[#92400e]">{hint}</p>
    </div>
    <ul className="flex flex-col gap-1.5">
      {items.map((item, i) => (
        <li key={i} data-testid="source-gap" className="flex items-start gap-2 bg-white/70 rounded-lg border border-[#fde68a] px-3 py-2">
          <span className="shrink-0 px-2 py-0.5 rounded bg-[#fef3c7] text-[#92400e] border border-[#fde68a] text-[11px] font-semibold whitespace-nowrap">
            {item.label}
          </span>
          <span className="text-xs text-[#78350f] leading-relaxed">{item.text}</span>
        </li>
      ))}
    </ul>
  </div>
);

// Alerta do que falta nas fontes para a User Story: separa o que não foi encontrado do que foi escrito sem
// comprovação, com rótulos curtos e uma orientação de como resolver.
export const SourceGapsCard: React.FC<SourceGapsCardProps> = ({ missingInfo, unsupportedClaims, onOpenSources }) => {
  const missing = dedupe(missingInfo.map((m) => ({ label: labelFor(m.element), text: m.text })));
  const unsupported = dedupe(unsupportedClaims.map(toClaimItem));
  const total = missing.length + unsupported.length;
  const [expanded, setExpanded] = useState(false);
  const bodyId = 'source-gaps-body';
  if (total === 0) return null;

  return (
    <section data-testid="source-gaps" aria-labelledby="source-gaps-title" className="p-4 bg-[#fffbeb] border border-[#fcd34d] rounded-xl flex flex-col gap-4 shadow-xs">
      <div className={`flex flex-wrap items-center justify-between gap-3 ${expanded ? 'pb-3 border-b border-[#fde68a]' : ''}`}>
        <div className="flex items-start gap-2 min-w-0">
          <span className="material-symbols-outlined text-[18px] text-[#d97706] shrink-0">info</span>
          <div className="flex flex-col gap-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 id="source-gaps-title" className="text-sm font-bold text-[#78350f]">Faltam informações nas fontes</h3>
              <span className="px-2 py-0.5 rounded bg-[#fef3c7] text-[#92400e] border border-[#fde68a] text-[11px] font-semibold">
                {total} {total === 1 ? 'pendência' : 'pendências'}
              </span>
            </div>
            <p className="text-xs text-[#92400e] leading-relaxed">
              Os áudios e documentos do projeto não confirmam tudo o que esta User Story diz. Revise os pontos abaixo antes de aprovar.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-controls={bodyId}
          aria-label={expanded ? 'Recolher' : 'Expandir'}
          title={expanded ? 'Recolher' : 'Expandir'}
          className="p-1.5 rounded-lg bg-white/70 hover:bg-[#fef3c7] text-[#92400e] flex items-center border border-[#fde68a] transition-colors shadow-xs cursor-pointer"
        >
          <span className={`material-symbols-outlined text-[18px] transition-transform ${expanded ? 'rotate-180' : ''}`}>expand_more</span>
        </button>
      </div>

      {expanded && (
        <div id={bodyId} className="flex flex-col gap-4">
          {missing.length > 0 && (
            <GapList title="Não encontrado nas fontes" hint="Informações que a história precisa, mas ninguém mencionou." items={missing} />
          )}
          {unsupported.length > 0 && (
            <GapList title="Escrito sem comprovação" hint="Partes da história que nenhum trecho das fontes confirma." items={unsupported} />
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-[#fde68a]">
            <p className="text-xs text-[#78350f] flex items-start gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-[#d97706]">lightbulb</span>
              <span><strong>Como resolver:</strong> confirme esses pontos com o cliente e adicione a resposta como nova fonte, ou ajuste a história.</span>
            </p>
            <button onClick={onOpenSources} type="button" className="self-end sm:self-auto shrink-0 text-xs text-[#92400e] hover:text-[#451a03] transition-colors font-semibold flex items-center gap-1 cursor-pointer">
              <span>Ir para as fontes</span>
              <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
