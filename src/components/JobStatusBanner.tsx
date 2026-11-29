import React, { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { latestAnalysisKey } from '../api/analyses.ts';
import { GENERATION_STAGES, isJobActive, useJobs } from '../api/jobs.ts';
import { CATEGORY_LABELS } from '../api/suggestions.ts';
import { PROJECTS_QUERY_KEY } from '../api/projects.ts';
import { isSourceActive, useAudios, useDocuments } from '../api/sources.ts';
import { storiesKey, useStories } from '../api/stories.ts';
import { suggestionsKey } from '../api/suggestions.ts';
import { Job, ScreenType } from '../types.ts';
import { AnalysisReviewModal } from './AnalysisReviewModal.tsx';
import { QualityEvaluationPrompt } from './QualityEvaluationPrompt.tsx';

const STALE_AFTER_MS = 30 * 60 * 1000;

const finishedMessage = (job: Job): string => {
  if (job.status === 'erro') return `${job.typeLabel}: ${job.errorMessage ?? 'falhou.'}`;
  if (job.type === 'analise_fontes') {
    return job.analysisId
      ? `${job.typeLabel} concluída. Revise o resultado para criar as tarefas do sistema.`
      : `${job.typeLabel} concluída: ${job.resultMessage ?? 'nenhuma informação identificada.'}`;
  }
  if (job.type === 'avaliacao_qualidade') {
    const failures = job.failureCount > 0 ? ` ${job.failureCount} história(s) não puderam ser avaliadas.` : '';
    return `${job.typeLabel} concluída: ${job.createdCount} história(s) avaliada(s).${failures}`;
  }
  if (job.type === 'auditoria_evidencias') {
    const failures = job.failureCount > 0 ? ` ${job.failureCount} história(s) não puderam ser auditadas.` : '';
    return `${job.typeLabel} concluída: ${job.createdCount} história(s) auditada(s).${failures}`;
  }
  if (job.type === 'geracao_criterios') {
    const failures = job.failureCount > 0 ? ` ${job.failureCount} história(s) falharam; gere os critérios delas de novo.` : '';
    return `${job.typeLabel} concluída: ${job.resultMessage ?? `${job.createdCount} história(s) atualizada(s).`}${failures}`;
  }
  if (job.type === 'analise_atualizacao' && job.createdCount > 0) {
    const parts = Object.entries(job.categoryCounts)
      .filter(([, n]) => n > 0)
      .map(([category, n]) => `${n} ${(CATEGORY_LABELS[category] ?? category).toLowerCase()}`);
    const failures = job.failureCount > 0 ? ` ${job.failureCount} lote(s) falharam.` : '';
    return `${job.typeLabel} concluída: ${job.createdCount} proposta(s) para revisar (${parts.join(', ')}).${failures}`;
  }
  const noun = job.isAnalysis ? 'sugestão(ões)' : 'história(s)';
  const failures = job.failureCount > 0 ? ` ${job.failureCount} etapa(s) falharam.` : '';
  const criteria = job.criteriaFailureCount > 0 ? ' Os critérios de aceitação não foram gerados para parte das histórias; gere-os na revisão.' : '';
  return `${job.typeLabel} concluída: ${job.resultMessage ?? `${job.createdCount} ${noun} criada(s).`}${failures}${criteria}`;
};

type FinishedSource = { kind: 'áudio' | 'documento'; title: string; failed: boolean; errorMessage: string | null };

const sourcesToast = (sources: FinishedSource[]): { message: string; icon: string } => {
  const failed = sources.filter((s) => s.failed);
  if (sources.length === 1) {
    const [s] = sources;
    const label = s.kind === 'áudio' ? 'Áudio' : 'Documento';
    return s.failed
      ? { message: `Falha ao processar o ${s.kind} "${s.title}": ${s.errorMessage ?? 'erro desconhecido.'}`, icon: 'error' }
      : { message: `${label} "${s.title}" processado com sucesso.`, icon: s.kind === 'áudio' ? 'mic' : 'description' };
  }
  if (failed.length === 0) return { message: `${sources.length} fontes processadas com sucesso.`, icon: 'task_alt' };
  return { message: `${sources.length - failed.length} fonte(s) processada(s); ${failed.length} falharam. Veja o motivo na lista.`, icon: 'error' };
};

export const JobStatusBanner: React.FC<{
  projectId: string;
  onNavigate: (screen: ScreenType) => void;
  showToast: (msg: string, icon?: string) => void;
}> = ({ projectId, onNavigate, showToast }) => {
  const queryClient = useQueryClient();
  const { data: jobs = [] } = useJobs(projectId);
  const { data: stories = [] } = useStories(projectId);
  const followed = useRef(new Set<string>());
  const [finished, setFinished] = useState<Job | null>(null);
  const [storiesToEvaluate, setStoriesToEvaluate] = useState<number[]>([]);
  const [analysisToReview, setAnalysisToReview] = useState<Job | null>(null);
  const { data: audios = [] } = useAudios(projectId);
  const { data: documents = [] } = useDocuments(projectId);
  const active = jobs.find(isJobActive);
  const processingAudios = audios.filter((a) => isSourceActive(a.status)).length;
  const processingDocuments = documents.filter((d) => isSourceActive(d.status)).length;
  const followedSources = useRef(new Set<string>());
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  // Avisa com um pop-up quando uma fonte vista em processamento termina (ou falha).
  useEffect(() => {
    const done: FinishedSource[] = [];
    const track = (key: string, kind: FinishedSource['kind'], s: (typeof audios)[number] | (typeof documents)[number]) => {
      if (isSourceActive(s.status)) followedSources.current.add(key);
      else if (followedSources.current.delete(key)) {
        done.push({ kind, title: s.title, failed: s.status === 'erro', errorMessage: s.errorMessage });
      }
    };
    audios.forEach((a) => track(`audio:${a.id}`, 'áudio', a));
    documents.forEach((d) => track(`documento:${d.id}`, 'documento', d));
    if (done.length > 0) {
      const { message, icon } = sourcesToast(done);
      showToastRef.current(message, icon);
    }
  }, [audios, documents]);

  // Só anuncia o fim dos jobs vistos em andamento, para não reexibir resultados antigos.
  useEffect(() => {
    for (const job of jobs) {
      if (isJobActive(job)) {
        followed.current.add(job.id);
      } else if (followed.current.delete(job.id)) {
        setFinished(job);
        queryClient.invalidateQueries({ queryKey: storiesKey(projectId) });
        queryClient.invalidateQueries({ queryKey: suggestionsKey(projectId) });
        queryClient.invalidateQueries({ queryKey: PROJECTS_QUERY_KEY });
        if (job.type === 'avaliacao_qualidade' || job.type === 'geracao_criterios' || job.type === 'auditoria_evidencias') {
          queryClient.invalidateQueries({ queryKey: ['historia'] });
        }
        if (job.type === 'analise_fontes') {
          queryClient.invalidateQueries({ queryKey: latestAnalysisKey(projectId) });
          if (job.status === 'concluido' && job.analysisId) setAnalysisToReview(job);
        }
        if (job.type === 'geracao_historias' && job.status === 'concluido' && job.createdStoryIds.length > 0) {
          setStoriesToEvaluate(job.createdStoryIds);
        }
      }
    }
  }, [jobs, projectId, queryClient]);

  const prompt = storiesToEvaluate.length > 0 && (
    <QualityEvaluationPrompt projectId={projectId} storyIds={storiesToEvaluate} onClose={() => setStoriesToEvaluate([])} />
  );

  const review = analysisToReview?.analysisId && (
    <AnalysisReviewModal
      projectId={projectId}
      analysisId={analysisToReview.analysisId}
      audioIds={analysisToReview.audioIds.map(String)}
      documentIds={analysisToReview.documentIds.map(String)}
      hasStories={stories.length > 0}
      onClose={() => setAnalysisToReview(null)}
      onStarted={() => {
        setAnalysisToReview(null);
        setFinished(null);
        onNavigate('visao-geral');
      }}
    />
  );

  return (
    <>
      <SourcesLine audios={processingAudios} documents={processingDocuments} />
      <StatusLine active={active} finished={finished} onDismiss={() => setFinished(null)} />
      {prompt}
      {review}
    </>
  );
};

// "Etapa 5 de 7: Geração dos critérios de aceitação" enquanto o job de geração roda.
const currentStage = (job: Job): string | null => {
  const stage = [...job.stages].reverse().find((s) => s.status === 'em_andamento');
  if (!stage || job.type !== 'geracao_historias') return null;
  const total = Object.keys(GENERATION_STAGES).length;
  return `Etapa ${job.stages.length} de ${total}: ${stage.label}.`;
};

// "Processando 1 áudio e 2 documentos" enquanto houver fontes em transcrição/extração.
const SourcesLine: React.FC<{ audios: number; documents: number }> = ({ audios, documents }) => {
  if (audios === 0 && documents === 0) return null;
  const parts = [
    audios > 0 && `${audios} ${audios === 1 ? 'áudio' : 'áudios'}`,
    documents > 0 && `${documents} ${documents === 1 ? 'documento' : 'documentos'}`,
  ].filter(Boolean);
  return (
    <div role="status" aria-live="polite" className="w-full bg-primary-fixed/30 border-b border-primary/20 px-4 py-2 text-xs font-medium text-on-surface flex items-center justify-center gap-2 text-center">
      <span className="inline-block w-3.5 h-3.5 border-2 border-primary border-t-transparent rounded-full animate-spin"></span>
      <span>
        Processando {parts.join(' e ')}. A IA local pode levar alguns minutos; você pode continuar navegando.
      </span>
    </div>
  );
};

const StatusLine: React.FC<{ active?: Job; finished: Job | null; onDismiss: () => void }> = ({ active, finished, onDismiss }) => {
  if (active) {
    const stage = currentStage(active);
    const stale = Date.now() - new Date(active.createdAt).getTime() > STALE_AFTER_MS;
    return (
      <div role="status" aria-live="polite" className="w-full bg-primary-fixed/30 border-b border-primary/20 px-4 py-2 text-xs font-medium text-on-surface flex items-center justify-center gap-2 text-center">
        <span className="inline-block w-3.5 h-3.5 border-2 border-primary border-t-transparent rounded-full animate-spin"></span>
        <span>
          {active.typeLabel}: {active.statusLabel.toLowerCase()}.{stage && ` ${stage}`} A IA local pode levar alguns minutos; você pode continuar navegando.
          {stale && ' Este processo está demorando muito e pode ter sido interrompido se a API foi reiniciada.'}
        </span>
      </div>
    );
  }

  if (!finished) return null;

  return (
    <div
      role={finished.status === 'erro' ? 'alert' : 'status'}
      className={`w-full border-b px-4 py-2 text-xs font-medium flex items-center justify-center gap-2 text-center ${
        finished.status === 'erro' ? 'bg-error-container text-on-error-container border-error/30' : 'bg-tertiary-fixed/40 text-on-surface border-tertiary/20'
      }`}
    >
      <span>{finishedMessage(finished)}</span>
      <button type="button" onClick={onDismiss} title="Fechar aviso" className="p-0.5 rounded hover:bg-black/5 cursor-pointer">
        <span className="material-symbols-outlined text-[16px]">close</span>
      </button>
    </div>
  );
};
