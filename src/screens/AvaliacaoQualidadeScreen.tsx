import React, { useState } from 'react';
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { errorMessage } from '../api/client.ts';
import { useAiBusyStoryIds } from '../api/jobs.ts';
import { PROJECTS_QUERY_KEY } from '../api/projects.ts';
import {
  applyRewrite,
  approveStory,
  auditEvidence,
  confirmCriterion,
  criteriaGenerationMutationKey,
  criteriaPayload,
  dismissRewrite,
  evaluateStory,
  evaluationMutationKey,
  evidenceAuditMutationKey,
  formatScore,
  generateCriteria,
  getDismissedRewrites,
  pendingRewrite,
  rejectStory,
  storiesKey,
  storyKey,
  structuralValidationKey,
  updateStory,
  useStory,
  useStructuralValidation,
} from '../api/stories.ts';
import {
  approveSuggestion,
  rejectSuggestion,
  suggestionsKey,
  usePendingSuggestions,
  useStoryProposalHistory,
  useSuggestion,
} from '../api/suggestions.ts';
import { AcceptanceCriteriaCard } from '../components/AcceptanceCriteriaCard.tsx';
import { EvidenceAuditPanel } from '../components/EvidenceAuditPanel.tsx';
import { ImpactProposalPanel } from '../components/ImpactProposalPanel.tsx';
import { ProposalHistoryEntry } from '../components/ProposalHistoryEntry.tsx';
import { VersionComparisonPanel } from '../components/VersionComparisonPanel.tsx';
import { SourceEvidenceList } from '../components/SourceEvidenceList.tsx';
import { SourceGapsCard } from '../components/SourceGapsCard.tsx';
import { StoryText } from '../components/StoryText.tsx';
import { SuggestionPanel, splitSuggestionParts } from '../components/SuggestionPanel.tsx';
import { SuggestionIndicator } from '../components/SuggestionIndicator.tsx';
import {
  HeuristicCategory, HeuristicItem, Project, ProposalHistoryItem, ScreenType, ShowToast, StoryVersion, TestCriterion,
} from '../types.ts';

const TOTAL_CRITERIA = 13;

type HistoryEntry =
  | { kind: 'version'; at: string; version: StoryVersion }
  | { kind: 'proposal'; at: string; event: 'created' | 'decided'; proposal: ProposalHistoryItem };

// Histórico da User Story: versões e propostas das novas fontes (recebimento e decisão), da mais recente à mais antiga.
const buildHistory = (versions: StoryVersion[], proposals: ProposalHistoryItem[]): HistoryEntry[] => {
  const entries: HistoryEntry[] = versions.map((version) => ({ kind: 'version', at: version.createdAt, version }));
  for (const proposal of proposals) {
    // A nova necessidade que criou a User Story nasceu antes dela: só a decisão entra no histórico.
    if (!proposal.createdThisStory) entries.push({ kind: 'proposal', at: proposal.createdAt, event: 'created', proposal });
    if (proposal.status !== 'pendente' && proposal.decidedAt) {
      entries.push({ kind: 'proposal', at: proposal.decidedAt, event: 'decided', proposal });
    }
  }
  return entries.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
};

const HEURISTIC_COLUMNS: Array<{ category: HeuristicCategory; icon: string; color: string }> = [
  { category: '1. Estrutura do Texto', icon: 'spellcheck', color: 'text-primary' },
  { category: '2. Sentido e Negócio', icon: 'chat', color: 'text-secondary' },
  { category: '3. Prática e Execução', icon: 'verified', color: 'text-tertiary' },
];

const HeuristicCard: React.FC<{ item: HeuristicItem }> = ({ item }) => {
  const met = item.status === 'Atendido';
  return (
    <div className={`p-2.5 rounded-lg border flex flex-col gap-1 transition-all ${met ? 'bg-white border-surface-container' : 'bg-secondary-fixed/15 border-secondary-fixed/40'}`}>
      <div className="flex items-center justify-between gap-2">
        <span className={`text-xs font-semibold ${met ? 'text-on-surface' : 'text-secondary font-bold'}`}>{item.name}</span>
        <span className={`text-[11px] font-semibold flex items-center gap-0.5 shrink-0 ${met ? 'text-tertiary' : 'text-secondary'}`}>
          <span className="material-symbols-outlined text-[13px]">{met ? 'check' : 'warning'}</span>
          {item.status}
        </span>
      </div>
      <p className="text-xs text-on-surface-variant leading-relaxed">{item.description}</p>
      {item.tip && (
        <span className="text-[11px] text-secondary font-medium mt-0.5 flex items-center gap-1">
          <span className="material-symbols-outlined text-[13px]">arrow_forward</span>
          {item.tip}
        </span>
      )}
    </div>
  );
};

interface AvaliacaoQualidadeScreenProps {
  project: Project;
  storyId: string;
  onNavigate: (screen: ScreenType) => void;
  showToast: ShowToast;
}

export const AvaliacaoQualidadeScreen: React.FC<AvaliacaoQualidadeScreenProps> = ({
  project,
  storyId,
  onNavigate,
  showToast,
}) => {
  const queryClient = useQueryClient();
  const { data: story, isPending, error } = useStory(storyId);
  // Todo pop-up desta tela identifica a User Story e leva até ela se o usuário estiver em outra tela.
  const storyToast = (msg: string, icon?: string) =>
    showToast(msg, icon, story ? { id: storyId, code: story.code, projectId: project.id } : undefined);
  const { data: structuralIssues = [] } = useStructuralValidation(storyId);
  const { data: suggestions = [] } = usePendingSuggestions(project.id);
  const { data: proposalHistory = [] } = useStoryProposalHistory(project.id, storyId);
  const aiBusyIds = useAiBusyStoryIds(project.id);

  const [isEditing, setIsEditing] = useState(false);
  const [comoInput, setComoInput] = useState('');
  const [queroInput, setQueroInput] = useState('');
  const [paraInput, setParaInput] = useState('');
  const [newRuleModalOpen, setNewRuleModalOpen] = useState(false);
  const [newRuleTitle, setNewRuleTitle] = useState('');
  const [newRuleCriterion, setNewRuleCriterion] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isApplyingRewrite, setIsApplyingRewrite] = useState(false);
  const [comparedVersion, setComparedVersion] = useState<number | null>(null);
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const [dismissedRewrites, setDismissedRewrites] = useState(getDismissedRewrites);

  const refreshStory = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: storyKey(storyId) }),
      queryClient.invalidateQueries({ queryKey: structuralValidationKey(storyId) }),
      queryClient.invalidateQueries({ queryKey: storiesKey(project.id) }),
      queryClient.invalidateQueries({ queryKey: suggestionsKey(project.id) }),
      queryClient.invalidateQueries({ queryKey: PROJECTS_QUERY_KEY }),
    ]);

  // A avaliação roda o LLM dentro da requisição e continua se o usuário sair desta tela.
  const evaluation = useMutation({
    mutationKey: evaluationMutationKey(storyId),
    mutationFn: (_previousScore: number | null) => evaluateStory(storyId),
    onSuccess: async (score, previousScore) => {
      await refreshStory();
      storyToast(
        previousScore === null
          ? `Análise concluída: qualidade de ${formatScore(score)}.`
          : `Análise concluída: qualidade de ${formatScore(previousScore)} para ${formatScore(score)}.`,
        'verified'
      );
    },
    onError: async (e) => {
      await refreshStory();
      storyToast(`A análise falhou: ${errorMessage(e)} Tente de novo em "Analisar a qualidade".`, 'error');
    },
  });
  const isAnalyzing = useIsMutating({ mutationKey: evaluationMutationKey(storyId) }) > 0;

  // Geração de critérios e auditoria como mutações com chave: a US mostra o carregamento em qualquer tela
  // (useAiBusyStoryIds) e o resultado chega mesmo se o usuário sair desta tela antes do fim.
  const criteriaGeneration = useMutation({
    mutationKey: criteriaGenerationMutationKey(storyId),
    mutationFn: (criterionIds?: number[]) => generateCriteria(storyId, criterionIds),
    onSuccess: async (result) => {
      await refreshStory();
      if (result.proposta_criterios_id) {
        storyToast('User Story aprovada: os novos critérios viraram uma proposta para você revisar.', 'rule');
        return;
      }
      const total = result.criterios_aceitacao.length;
      storyToast(
        total > 0 ? `${total} critério(s) de aceitação vigente(s).` : 'As fontes não trazem base para critérios; veja as lacunas registradas.',
        total > 0 ? 'auto_awesome' : 'info'
      );
    },
    onError: (e) => storyToast(errorMessage(e), 'error'),
  });
  const isGeneratingCriteria = useIsMutating({ mutationKey: criteriaGenerationMutationKey(storyId) }) > 0;

  const evidenceAudit = useMutation({
    mutationKey: evidenceAuditMutationKey(storyId),
    mutationFn: () => auditEvidence(storyId),
    onSuccess: async () => {
      await refreshStory();
      storyToast('Auditoria concluída. Revise os itens sinalizados.', 'fact_check');
    },
    onError: (e) => storyToast(errorMessage(e), 'error'),
  });
  const isAuditing = useIsMutating({ mutationKey: evidenceAuditMutationKey(storyId) }) > 0;

  const storySuggestions = suggestions.filter((s) => s.storyId === storyId);
  const index = Math.min(suggestionIndex, Math.max(0, storySuggestions.length - 1));
  const updateSuggestion = storySuggestions[index] ?? null;
  const { data: suggestionDetail } = useSuggestion(updateSuggestion?.id ?? null);

  if (isPending) {
    return <p role="status" className="p-10 text-center text-xs text-on-surface-variant">Carregando User Story...</p>;
  }
  if (error || !story) {
    return <p role="alert" className="p-10 text-center text-xs text-error">{errorMessage(error)}</p>;
  }

  // Reescrita da avaliação: só aparece sem sugestão de atualização pendente e se ainda mudar o texto.
  const pendingStoryRewrite = pendingRewrite(story, dismissedRewrites);
  // A reescrita da avaliação fica na "Sugestão de Melhoria de Texto"; as propostas das novas fontes, no componente próprio.
  const rewrite = pendingStoryRewrite;
  const recommendationCount = storySuggestions.length + (pendingStoryRewrite ? 1 : 0);

  const isBusy = isSaving || isAnalyzing || isGeneratingCriteria || isAuditing;
  const isApproved = story.status === 'Aprovada';
  const outdatedCount = story.criteria.filter((c) => c.outdated).length;

  const runChange = async (change: () => Promise<unknown>, successMessage?: string): Promise<boolean> => {
    setIsSaving(true);
    try {
      await change();
      await refreshStory();
      if (successMessage) storyToast(successMessage);
      return true;
    } catch (e) {
      storyToast(errorMessage(e), 'error');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveStructured = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    const saved = await runChange(
      () =>
        updateStory(storyId, {
          ...(comoInput.trim() ? { perfil: comoInput.trim() } : {}),
          funcionalidade: queroInput.trim(),
          ...(paraInput.trim() ? { beneficio: paraInput.trim() } : {}),
        }),
      'User Story atualizada. A nota fica desatualizada até a próxima análise.'
    );
    if (saved) setIsEditing(false);
  };

  // Aplicar: a sugestão vira a versão atual e os 13 critérios são reavaliados. Nunca aprova a história.
  // Reescrita que divide a história: a primeira parte fica nesta User Story e as demais viram novas.
  // Reescrita da avaliação QUS ("Sugestão de Melhoria de Texto"): a sugestão vira a versão atual e os 13 critérios
  // são reavaliados. Reescrita que divide a história: a 1ª parte fica nesta User Story e as demais viram novas.
  const handleApplyRewrite = async () => {
    // Aviso imediato: na divisão a API chama o LLM para os critérios de cada parte, o que pode demorar.
    const splits = splitSuggestionParts(rewrite).length > 1;
    storyToast(
      splits ? 'Aplicando a sugestão e gerando os critérios das novas User Stories...' : 'Aplicando a sugestão...',
      'sync'
    );
    let createdCodes: string[] = [];
    setIsApplyingRewrite(true);
    const applied = await runChange(async () => {
      createdCodes = await applyRewrite(storyId, rewrite ?? '');
    }).finally(() => setIsApplyingRewrite(false));
    if (!applied) return;
    const created = createdCodes.length ? ` Criadas: ${createdCodes.join(', ')}.` : '';
    storyToast(`Sugestão aplicada.${created} Reavaliando os 13 critérios...`, 'sync');
    evaluation.mutate(story.qualityScore);
  };

  const handleRejectRewrite = () => {
    if (!rewrite) return;
    dismissRewrite(storyId, rewrite);
    setDismissedRewrites(getDismissedRewrites());
    storyToast('Sugestão rejeitada. A User Story foi mantida.');
  };

  // Proposta das novas fontes: aprovar pode pedir confirmação (proposta desatualizada). Só reavalia a qualidade
  // quando o texto da User Story muda.
  const handleApproveProposal = async () => {
    if (!updateSuggestion) return;
    let cancelled = false;
    const applied = await runChange(async () => {
      cancelled = (await approveSuggestion(updateSuggestion.id)).cancelled;
    });
    if (!applied || cancelled) return;
    setSuggestionIndex(0);
    if (updateSuggestion.criteriaReview) {
      storyToast('Novos critérios aplicados. Os anteriores ficam no histórico de versões.', 'checklist');
    } else if (['confirmacao', 'complementacao', 'contradicao'].includes(updateSuggestion.type)) {
      storyToast('Evidências da nova fonte vinculadas. O texto da User Story não mudou.', 'link');
    } else {
      storyToast('Proposta aplicada. Reavaliando os 13 critérios...', 'sync');
      evaluation.mutate(story.qualityScore);
    }
  };

  const handleRejectProposal = async () => {
    if (!updateSuggestion) return;
    await runChange(() => rejectSuggestion(updateSuggestion.id), 'Proposta rejeitada. A User Story foi mantida.');
    setSuggestionIndex(0);
  };

  const handleAddRule = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!newRuleCriterion.trim()) return;
    const newRule: TestCriterion = {
      id: '',
      title: newRuleTitle.trim(),
      criterion: newRuleCriterion.trim(),
      sources: [],
      warnings: [],
      aiGenerated: false,
      outdated: false,
      outdatedReason: null,
      storyVersion: null,
      validatedVersion: null,
    };
    const saved = await runChange(
      () => updateStory(storyId, { criterios_aceitacao: criteriaPayload([...story.criteria, newRule]) }),
      'Novo critério de aceite adicionado!'
    );
    if (saved) {
      setNewRuleModalOpen(false);
      setNewRuleTitle('');
      setNewRuleCriterion('');
    }
  };

  const handleDeleteRule = (id: string) =>
    runChange(
      () => updateStory(storyId, { criterios_aceitacao: criteriaPayload(story.criteria.filter((c) => c.id !== id)) }),
      'Critério removido.'
    );

  // Critérios gerados pela IA a partir das evidências: os desatualizados (ou os escolhidos) são substituídos e os
  // válidos mantidos; o que sai fica preservado no histórico. User Story aprovada: vira proposta para revisão.
  const handleGenerateCriteria = async (criterionIds?: number[]) => {
    const replacesValid = !criterionIds && outdatedCount === 0 && story.criteria.length > 0;
    if (replacesValid && !window.confirm('Os critérios atuais serão substituídos pelos gerados pela IA. A versão anterior fica no histórico. Continuar?')) return;
    storyToast('Gerando critérios de aceitação a partir das evidências...', 'sync');
    criteriaGeneration.mutate(criterionIds);
  };

  // Auditoria semântica: avalia se os trechos sustentam cada componente e cada critério; não altera nada.
  const handleAudit = () => {
    storyToast('Auditando as evidências da User Story...', 'sync');
    evidenceAudit.mutate();
  };

  const handleConfirmCriterion = (criterionId: number) =>
    runChange(() => confirmCriterion(storyId, criterionId), 'Critério confirmado para a versão atual.');

  const metCount = story.heuristics.filter((h) => h.status === 'Atendido').length;
  const attentionCount = story.heuristics.length - metCount;

  return (
    <div className="w-full bg-surface pb-16">
      <section className="w-full py-6 bg-white shadow-xs border-b border-outline-variant/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Duas colunas: controles e título à esquerda; o card de qualidade ocupa toda a altura à direita. */}
          <div className="flex flex-col md:flex-row gap-4 border-b border-surface-container pb-4">
          <div className="flex-1 min-w-0 flex flex-col gap-4">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <button onClick={() => onNavigate('visao-geral')} className="text-on-surface-variant hover:text-primary transition-colors flex items-center gap-1 cursor-pointer">
              <span className="material-symbols-outlined text-[16px]">arrow_back</span>
              <span>Backlog</span>
            </button>
            <span className="text-outline-variant">/</span>
            <span className="text-primary">{story.code} Revisão de Clareza</span>
          </div>

            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Título com o botão de editar ao lado; estrela e status à direita. */}
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="px-2 py-0.5 rounded bg-primary text-on-primary text-xs font-bold font-mono">{story.code}</span>
                  <h1 className="text-xl sm:text-2xl font-bold text-on-surface tracking-tight">{story.title}</h1>
                {!isEditing && (
                  <button
                    onClick={() => {
                      setComoInput(story.actor);
                      setQueroInput(story.action);
                      setParaInput(story.benefit);
                      setIsEditing(true);
                    }}
                    type="button"
                    aria-label="Editar User Story"
                    title="Editar User Story"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg hover:bg-surface-container text-primary border border-surface-container transition-colors shadow-xs cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">edit</span>
                  </button>
                )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <SuggestionIndicator count={recommendationCount} loading={aiBusyIds.has(storyId)} />
                  <span data-testid="story-status" className={`px-2.5 py-0.5 rounded-full text-xs font-semibold flex items-center gap-1 ${
                    story.status === 'Aprovada' ? 'bg-tertiary-fixed text-on-tertiary-fixed-variant' : story.status === 'Desaprovada' ? 'bg-error-container text-on-error-container' : 'bg-primary-fixed text-on-primary-fixed'
                  }`}>
                    <span className="w-1.5 h-1.5 rounded-full bg-current inline-block"></span>
                    {story.status}
                  </span>
                </div>
              </div>

              {!isEditing && (
                <p data-testid="story-text" className="text-sm text-on-surface-variant italic mt-1 leading-relaxed"><StoryText text={story.summary} /></p>
              )}

              {isEditing && (
                <form onSubmit={handleSaveStructured} className="mt-2 p-4 bg-surface-container-low rounded-xl border border-primary/20 flex flex-col gap-3 shadow-xs">
                  <div className="flex items-center justify-between pb-1 border-b border-surface-container">
                    <span className="text-xs text-primary font-semibold flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[18px]">tune</span>
                      Edição da User Story
                    </span>
                    <span className="text-[11px] text-outline">Formato Ágil</span>
                  </div>
                  {([
                    ['input-story-como', 'Como', comoInput, setComoInput, 'Ex: cliente correntista', false],
                    ['input-story-quero', 'Quero', queroInput, setQueroInput, 'Ex: entrar no aplicativo usando reconhecimento facial', true],
                    ['input-story-para', 'Para', paraInput, setParaInput, 'Ex: acessar a conta rapidamente sem digitar senha', false],
                  ] as const).map(([id, label, value, setValue, placeholder, required]) => (
                    <div key={id} className="flex flex-col gap-1">
                      <label htmlFor={id} className="text-xs font-semibold text-on-surface">{label}</label>
                      <input
                        id={id}
                        type="text"
                        value={value}
                        maxLength={500}
                        onChange={(e) => setValue(e.target.value)}
                        placeholder={placeholder}
                        required={required}
                        className="w-full px-3.5 py-2 text-xs bg-white border border-surface-container rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 text-on-surface shadow-xs"
                      />
                    </div>
                  ))}
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button type="button" onClick={() => setIsEditing(false)} className="px-3.5 py-1.5 rounded-lg border border-surface-container hover:bg-surface-container text-on-surface-variant text-xs font-semibold transition-colors cursor-pointer">
                      Cancelar
                    </button>
                    <button type="submit" disabled={isBusy} className="px-4 py-1.5 rounded-lg bg-primary hover:bg-primary-container text-white text-xs font-semibold flex items-center gap-1 shadow-xs transition-colors disabled:opacity-50 cursor-pointer">
                      <span className="material-symbols-outlined text-[16px]">save</span>
                      Salvar Alterações
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

            {/* Mesmo visual do card "Análise Geral" da Visão Geral. */}
            <div className="flex shrink-0 md:self-stretch md:min-w-[280px]">
              <div className="w-full h-full p-4 rounded-xl bg-white border border-outline-variant/30 shadow-xs flex items-center justify-between gap-4">
                <div className="flex flex-col">
                  <span className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Qualidade da User Story</span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span data-testid="story-score" className="text-3xl font-bold text-on-surface tracking-tight">{formatScore(story.qualityScore)}</span>
                    {(story.qualityOutdated || isAnalyzing) && (
                      <span className="px-2 py-0.5 rounded-full bg-[#fef3c7] text-[#92400e] text-xs font-semibold" title="A User Story mudou desde a última análise. Use Analisar a qualidade.">
                        {isAnalyzing ? 'Analisando...' : 'Desatualizada'}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-secondary mt-1 flex items-center gap-1 font-medium">
                    <span className="material-symbols-outlined text-[16px]">verified</span>
                    {story.qualityLabel}
                  </span>
                </div>
                <div className="w-12 h-12 rounded-xl bg-secondary-fixed flex items-center justify-center text-on-secondary-fixed shadow-xs shrink-0">
                  <span className="material-symbols-outlined text-[26px]">auto_awesome</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-6">
        <div className="bg-white rounded-xl p-4 shadow-xs border border-surface-container flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">rule_settings</span>
            </div>
            <div className="flex flex-col">
              <span className="text-xs font-bold text-on-surface">Ações da Tarefa</span>
              <span className="text-xs text-on-surface-variant">Defina a aprovação ou execute nova verificação dos requisitos</span>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button onClick={() => evaluation.mutate(story.qualityScore)} disabled={isBusy} type="button" className="px-3.5 py-1.5 rounded-lg hover:bg-surface-container text-secondary text-xs font-semibold border border-surface-container transition-colors shadow-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer">
              <span className="material-symbols-outlined text-[18px]">auto_awesome</span>
              <span>{isAnalyzing ? 'Analisando...' : 'Analisar a qualidade'}</span>
            </button>
            <button onClick={handleAudit} disabled={isBusy} type="button" className="px-3.5 py-1.5 rounded-lg hover:bg-surface-container text-secondary text-xs font-semibold border border-surface-container transition-colors shadow-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer">
              <span className={`material-symbols-outlined text-[18px] ${isAuditing ? 'animate-spin' : ''}`}>{isAuditing ? 'progress_activity' : 'policy'}</span>
              <span>{isAuditing ? 'Auditando...' : 'Auditar'}</span>
            </button>
            <button onClick={() => runChange(() => rejectStory(storyId), 'User Story desaprovada.')} disabled={isBusy} type="button" className="px-3.5 py-1.5 rounded-lg hover:bg-surface-container text-error text-xs font-semibold border border-surface-container transition-colors shadow-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer">
              <span className="material-symbols-outlined text-[18px]">thumb_down</span>
              <span>Desaprovar</span>
            </button>
            <button onClick={() => runChange(() => approveStory(storyId), 'User Story aprovada.')} disabled={isBusy} type="button" className="px-4 py-1.5 rounded-lg bg-primary hover:bg-primary-container text-white text-xs font-semibold transition-colors shadow-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer">
              <span className="material-symbols-outlined text-[18px]">check_circle</span>
              <span>Aprovar</span>
            </button>
          </div>
        </div>

        <EvidenceAuditPanel
          audit={story.evidenceAudit}
          issues={structuralIssues}
          texts={{ perfil: story.actor, funcionalidade: story.action, beneficio: story.benefit }}
          auditing={isAuditing}
        />

        <AcceptanceCriteriaCard
          criteria={story.criteria}
          gaps={story.criteriaGaps}
          audits={story.evidenceAudit?.criteria}
          busy={isBusy}
          generating={isGeneratingCriteria}
          approved={isApproved}
          onGenerate={handleGenerateCriteria}
          onAdd={() => setNewRuleModalOpen(true)}
          onDelete={handleDeleteRule}
          onConfirm={handleConfirmCriterion}
        />

        <SuggestionPanel
          currentText={story.summary}
          suggestionText={rewrite}
          notice="Reescrita sugerida pela avaliação de qualidade."
          busy={isBusy}
          applying={isApplyingRewrite}
          onApply={handleApplyRewrite}
          onReject={handleRejectRewrite}
        />

        {updateSuggestion && (
          <ImpactProposalPanel
            suggestion={suggestionDetail ?? updateSuggestion}
            currentText={story.summary}
            busy={isBusy}
            position={{
              index,
              total: storySuggestions.length,
              onPrevious: () => setSuggestionIndex(index - 1),
              onNext: () => setSuggestionIndex(index + 1),
            }}
            onApprove={handleApproveProposal}
            onReject={handleRejectProposal}
          />
        )}

        <SourceGapsCard
          missingInfo={story.missingInfo}
          unsupportedClaims={story.unsupportedClaims}
          onOpenSources={() => onNavigate('projeto-fontes')}
        />

        <SourceEvidenceList
          audioEvidence={story.audioEvidence}
          documentEvidence={story.documentEvidence}
          onOpenSources={() => onNavigate('projeto-fontes')}
        />

        <section className="bg-white rounded-xl p-6 shadow-xs border border-surface-container flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-surface-container">
            <div>
              <h2 className="text-base font-bold text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-[20px]">fact_check</span>
                <span>Análise de Qualidade da User Story</span>
              </h2>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Veja se a User Story está clara, objetiva e pronta para desenvolvimento sem complicações.
              </p>
            </div>
            {story.heuristics.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap">
                <span data-testid="heuristics-met" className="px-3 py-0.5 rounded-full bg-tertiary/10 text-tertiary text-xs font-semibold flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]">check_circle</span>
                  {metCount} de {TOTAL_CRITERIA} Atendidos
                </span>
                <span className="px-3 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed-variant text-xs font-semibold flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]">warning</span>
                  {attentionCount} Requerem Atenção
                </span>
              </div>
            )}
          </div>

          {story.heuristics.length === 0 ? (
            <p className="text-xs text-on-surface-variant text-center py-3">
              Esta User Story ainda não foi avaliada. Use "Analisar a qualidade" para verificar os {TOTAL_CRITERIA} critérios.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {HEURISTIC_COLUMNS.map(({ category, icon, color }) => {
                const items = story.heuristics.filter((h) => h.category === category);
                return (
                  <div key={category} className="bg-white rounded-xl p-4 border border-outline-variant/30 shadow-xs flex flex-col gap-3">
                    <div className="flex items-center justify-between border-b border-surface-container pb-2">
                      <div className="flex items-center gap-1.5">
                        <span className={`material-symbols-outlined text-[18px] ${color}`}>{icon}</span>
                        <span className="text-xs font-bold text-on-surface">{category}</span>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-surface-container-high text-on-surface-variant text-[11px] font-semibold">{items.length} Critérios</span>
                    </div>
                    <div className="flex flex-col gap-2">
                      {items.map((item) => <HeuristicCard key={item.id} item={item} />)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="bg-white rounded-xl p-6 shadow-xs border border-surface-container flex flex-col gap-4">
          <div className="flex items-center gap-3 pb-2 border-b border-surface-container">
            <div className="w-8 h-8 rounded-lg bg-surface-container-high text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">history</span>
            </div>
            <div>
              <h2 className="text-base font-bold text-on-surface">Histórico de Versões</h2>
              <p className="text-xs text-on-surface-variant">Acompanhe as mudanças e as propostas das novas fontes ao longo do tempo</p>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {buildHistory(story.versions, proposalHistory).map((entry) => {
              if (entry.kind === 'proposal') {
                return <ProposalHistoryEntry key={`p${entry.proposal.id}-${entry.event}`} proposal={entry.proposal} event={entry.event} />;
              }
              const ver = entry.version;
              return (
              <div key={ver.version} data-testid="version" className={`bg-white rounded-xl p-4 border flex flex-col gap-2 shadow-xs ${ver.isCurrent ? 'border-primary/30' : 'border-outline-variant/30'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`px-2 py-0.5 rounded font-mono font-bold text-xs ${ver.isCurrent ? 'bg-primary text-white' : 'bg-surface-container-high text-on-surface'}`}>{ver.version}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold flex items-center gap-1 ${ver.isCurrent ? 'bg-primary/10 text-primary' : 'bg-surface-container-high text-on-surface-variant'}`}>
                      <span className="material-symbols-outlined text-[13px]">{ver.isAi ? 'smart_toy' : 'person'}</span>
                      {ver.type}
                    </span>
                    <span className="text-[11px] text-on-surface-variant">por {ver.author}</span>
                    {ver.statusLabel && <span className="text-[11px] text-on-surface-variant">· {ver.statusLabel}</span>}
                  </div>
                  <span className="text-xs text-outline font-medium flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px]">schedule</span>
                    {ver.timestamp}
                  </span>
                </div>
                <div className="bg-white p-3 rounded-lg border border-surface-container mt-1">
                  <p className="text-xs text-on-surface leading-relaxed"><StoryText text={ver.text} /></p>
                </div>
                {ver.sources.length > 0 && (
                  <span className="text-[11px] text-on-surface-variant flex items-center gap-1">
                    <span className="material-symbols-outlined text-[13px]">source</span>
                    Motivada por: {ver.sources.join(', ')}
                  </span>
                )}
                {ver.number > 1 && (
                  <button
                    type="button"
                    onClick={() => setComparedVersion(comparedVersion === ver.number ? null : ver.number)}
                    className="self-start text-[11px] text-primary hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[14px]">compare</span>
                    {comparedVersion === ver.number ? 'Ocultar comparação' : `Comparar com v${ver.number - 1}`}
                  </button>
                )}
                {comparedVersion === ver.number && <VersionComparisonPanel storyId={storyId} from={ver.number - 1} to={ver.number} />}
              </div>
              );
            })}
          </div>
        </section>
      </div>

      {newRuleModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#213145]/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl p-6 flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-200 border border-outline-variant/30">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-primary">
                <span className="material-symbols-outlined text-[24px]">add_task</span>
                <h2 className="text-lg font-bold text-on-surface">Adicionar Critério de Teste</h2>
              </div>
              <button onClick={() => setNewRuleModalOpen(false)} className="p-1 rounded-lg text-outline hover:text-on-surface hover:bg-surface-container transition-colors cursor-pointer">
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <form onSubmit={handleAddRule} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="input-rule-title" className="text-xs font-semibold text-on-surface">Título da Regra</label>
                <input
                  id="input-rule-title"
                  type="text"
                  value={newRuleTitle}
                  maxLength={200}
                  onChange={(e) => setNewRuleTitle(e.target.value)}
                  placeholder="Ex: Tempo de Resposta, Limite Noturno"
                  className="w-full px-3 py-2 bg-surface rounded-lg text-xs text-on-surface border border-outline-variant/30 focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="input-rule-criterion" className="text-xs font-semibold text-on-surface">Critério de aceite</label>
                <textarea
                  id="input-rule-criterion"
                  value={newRuleCriterion}
                  maxLength={2000}
                  onChange={(e) => setNewRuleCriterion(e.target.value)}
                  placeholder={"Estrutura Gherkin (Dado / Quando / Então):\n• Dado que [contexto ou estado inicial do sistema]\n• Quando [a ação executada pelo usuário]\n• Então [o resultado esperado e observável do sistema]"}
                  rows={5}
                  required
                  className="w-full px-3 py-2.5 bg-surface rounded-lg text-xs text-on-surface border border-outline-variant/30 focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none font-sans leading-relaxed"
                />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setNewRuleModalOpen(false)} className="px-4 py-2 rounded-lg hover:bg-surface-container text-on-surface-variant text-xs font-semibold cursor-pointer">
                  Cancelar
                </button>
                <button type="submit" disabled={isSaving} className="px-5 py-2 rounded-lg bg-primary hover:bg-primary-container text-white text-xs font-semibold shadow-xs disabled:opacity-50 cursor-pointer">
                  Salvar Regra
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
