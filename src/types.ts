export type ScreenType =
  | 'home'
  | 'visao-geral'
  | 'follow-up'
  | 'avaliacao-qualidade'
  | 'novo-requisito'
  | 'projeto-ingestao'
  | 'projeto-fontes'
  | 'perfil';

export interface Project {
  id: string;
  name: string;
  description: string;
  /** "Sistema" da análise das fontes mais recente; vazio enquanto o projeto não tem análise. */
  systemDescription: string;
  audiosCount: number;
  docsCount: number;
  filesSummary: string;
  qualityScore: number | null;
  qualityLabel: string;
}

export type StoryStatus = 'Em revisão' | 'Falta Informação' | 'Aprovada' | 'Desaprovada';

/** Trecho de fonte que sustenta um critério de aceitação, com as partes (Dado/Quando/Então) sustentadas. */
export interface CriterionSource {
  chunkId: number;
  parts: string[];
  fileName: string;
  location: string;
  quote: string;
}

export type AuditResult = 'COMPATIVEL' | 'PARCIALMENTE_COMPATIVEL' | 'INCOMPATIVEL' | 'INSUFICIENTE' | 'SEM_EVIDENCIA';

/** Resultado da auditoria semântica (VALIDACAO_EVIDENCIAS) para um componente da história ou um critério. */
export interface AuditItem {
  result: AuditResult;
  problems: string[];
  correction: string | null;
  /** Partes do critério (Dado/Quando/Então) que os trechos não sustentam. */
  unsupportedParts: string[];
  /** false quando o resultado foi decidido pelo código (ex.: nenhum trecho vinculado). */
  byModel: boolean;
}

export type StoryComponent = 'perfil' | 'funcionalidade' | 'beneficio';

export interface EvidenceAudit {
  id: string;
  outdated: boolean;
  date: string;
  components: Partial<Record<StoryComponent, AuditItem>>;
  criteria: Record<number, AuditItem>;
  total: number;
  compatible: number;
  attention: number;
}

/** Problema da validação estrutural (feita por código, sem LLM). */
export interface StructuralIssue {
  type: string;
  severity: 'erro' | 'aviso';
  target: string;
  message: string;
}

export interface TestCriterion {
  id: string;
  /** Id permanente do critério (tabela criterios_aceitacao). */
  criterionId?: number;
  title: string;
  criterion: string;
  /** Partes separadas; presentes nos critérios gerados pela IA (GERACAO_CRITERIOS_ACEITACAO). */
  given?: string;
  when?: string;
  then?: string;
  sources: CriterionSource[];
  /** Sinalizações da validação: sem evidência, citação não encontrada, referência inexistente. */
  warnings: string[];
  aiGenerated: boolean;
  /** A história mudou depois do critério: ele não vale automaticamente até ser confirmado ou regerado. */
  outdated: boolean;
  outdatedReason: string | null;
  /** Versão da história em que o critério entrou e a última em que foi validado. */
  storyVersion: number | null;
  validatedVersion: number | null;
}

export type HeuristicCategory = '1. Estrutura do Texto' | '2. Sentido e Negócio' | '3. Prática e Execução';

export interface HeuristicItem {
  id: string;
  name: string;
  status: 'Atendido' | 'Atenção' | 'Não atende';
  description: string;
  tip?: string;
  category: HeuristicCategory;
}

export interface StoryVersion {
  number: number;
  version: string;
  /** Status da User Story quando a versão foi criada (vazio em versões antigas). */
  statusLabel: string | null;
  /** Arquivos das fontes que motivaram a versão (evidências vinculadas desde a anterior). */
  sources: string[];
  type: string;
  isAi: boolean;
  author: string;
  timestamp: string;
  /** Data ISO da versão: ordena o histórico junto com as propostas das novas fontes. */
  createdAt: string;
  text: string;
  isCurrent: boolean;
}

/** Proposta das novas fontes (ou de critérios) ligada a uma User Story, com a decisão do analista. */
export interface ProposalHistoryItem {
  id: string;
  typeLabel: string;
  isCriteriaReview: boolean;
  justification: string;
  proposedText: string;
  sources: string[];
  createdAt: string;
  status: 'pendente' | 'aprovada' | 'rejeitada' | 'cancelada';
  decidedBy: string | null;
  decidedAt: string | null;
  reason: string | null;
  /** Versão da User Story criada ao aprovar; nula quando a aprovação só vinculou evidências. */
  appliedVersion: number | null;
  /** A proposta era uma nova necessidade e criou esta User Story. */
  createdThisStory: boolean;
}

export interface AudioEvidence {
  id: string;
  title: string;
  timestamp: string;
  quote: string;
  url: string;
}

export interface DocumentEvidence {
  id: string;
  title: string;
  page: string;
  quote: string;
}

export interface StorySummary {
  id: string;
  code: string;
  title: string;
  summary: string;
  status: StoryStatus;
  qualityScore: number | null;
  qualityLabel: string;
  hasMissingInfo: boolean;
  /** Reescrita da avaliação de qualidade mais recente ("Sugestão Otimizada"). */
  qualityRewrite: string | null;
}

export interface MissingInfo {
  element: string;
  text: string;
}

export interface UserStory extends StorySummary {
  actor: string;
  action: string;
  benefit: string;
  criteria: TestCriterion[];
  /** Lacunas registradas pela etapa de critérios (o que falta nas fontes para escrevê-los). */
  criteriaGaps: string[];
  evidenceAudit: EvidenceAudit | null;
  qualityOutdated: boolean;
  /** Informações ausentes nas fontes; `element` é o elemento afetado (perfil, beneficio, conflito…). */
  missingInfo: MissingInfo[];
  unsupportedClaims: string[];
  audioEvidence: AudioEvidence[];
  documentEvidence: DocumentEvidence[];
  heuristics: HeuristicItem[];
  versions: StoryVersion[];
}

export type QuestionStatus = 'Pendente' | 'Aprovada' | 'Respondida' | 'Rejeitada';

export interface FollowUpQuestion {
  id: string;
  storyId: string;
  storyCode: string;
  storyTitle: string;
  question: string;
  note: string;
  status: QuestionStatus;
  answer: string | null;
}

export type SourceStatus = 'pendente' | 'processando' | 'concluido' | 'erro';

export interface AudioSource {
  id: string;
  title: string;
  durationLabel: string | null;
  status: SourceStatus;
  statusLabel: string;
  errorMessage: string | null;
  canRetry: boolean;
  url: string;
}

export interface DocumentSource {
  id: string;
  title: string;
  isSpreadsheet: boolean;
  status: SourceStatus;
  statusLabel: string;
  errorMessage: string | null;
  canRetry: boolean;
  pageCount: number | null;
}

export interface TranscriptSegment {
  id: string;
  text: string;
  startSec: number;
  endSec: number;
  startLabel: string;
  edited: boolean;
}

export interface StagedFile {
  id: string;
  file: File;
  type: 'audio' | 'pdf' | 'spreadsheet';
  typeLabel: string;
  errorMessage?: string;
}

export interface ImpactConflictSource {
  label: string;
  /** "fonte_nova" (trecho da fonte nova) ou "evidencia_atual" (evidência que já sustentava a história). */
  origin: string;
  description: string;
  text: string;
}

export interface ImpactConflict {
  description: string;
  impact: string | null;
  sources: ImpactConflictSource[];
}

export interface AffectedCriterion {
  code: string;
  criterion: string;
  action: 'REVISAR' | 'MANTER';
  /** false quando foi o sistema que marcou (numa modificação, todo critério não mantido pela IA é revisado). */
  byModel: boolean;
}

export interface Suggestion {
  id: string;
  /** Categoria de impacto (Milestone 3): confirmacao, complementacao, modificacao, contradicao, nova_necessidade. */
  isConfirmation: boolean;
  /** A User Story mudou depois desta proposta; aprovar exige confirmação. */
  outdated: boolean;
  baseVersion: number | null;
  currentVersion: number | null;
  reclassifiedFrom: string | null;
  affectedComponents: string[];
  affectedCriteria: AffectedCriterion[];
  conflicts: ImpactConflict[];
  alternativeText: string | null;
  temporaryId: string | null;
  possibleDuplicates: Array<{ code: string; similarity: number }>;
  /** Proposta de revisão de critérios (história aprovada): substituídos, mantidos e novos. */
  criteriaReview: { replaced: string[]; kept: string[]; added: string[] } | null;
  storyId: string | null;
  storyCode: string | null;
  type: string;
  typeLabel: string;
  justification: string;
  proposedText: string;
  proposedTitle: string;
  proposedCriteria: string[];
  currentText: string | null;
  changedFields: string[];
  audioEvidence: AudioEvidence[];
  documentEvidence: DocumentEvidence[];
}

export type JobStatus = SourceStatus;

export type JobType =
  | 'geracao_historias'
  | 'analise_fontes'
  | 'analise_atualizacao'
  | 'avaliacao_qualidade'
  | 'geracao_criterios'
  | 'auditoria_evidencias';

/** História na prévia da geração (resultado.previa do job): provisória e só leitura, enquanto a IA escreve.
 * Título e texto vêm montados como os da US gravada ("Como …, quero …, para …." com [A DEFINIR: …]). */
export interface JobPreviewStory {
  batch: number;
  title: string;
  text: string;
}

/** Item na prévia da análise das fontes (resultado.previa do job), sem código: a mescla com a análise anterior
 * pode mudar FN/RN. */
export interface JobPreviewAnalysisItem {
  batch: number;
  type: AnalysisItemType;
  text: string;
  complement: string | null;
}

/** Etapa do pipeline de geração (resultado.etapas do job), atualizada enquanto o job roda. */
export interface JobStage {
  name: string;
  label: string;
  status: 'em_andamento' | 'concluida' | 'erro' | 'ignorada';
  durationSec: number;
  error: string | null;
}

export type AnalysisItemType = 'usuario' | 'requisito_negocio' | 'funcionalidade' | 'termo' | 'fora_de_escopo' | 'participante';

export interface AnalysisItem {
  id: string;
  type: AnalysisItemType;
  code: string | null;
  text: string;
  complement: string;
  references: string[];
  hasEvidence: boolean;
  sourceNames: string[];
}

export interface ProjectAnalysis {
  id: string;
  jobId: string | null;
  system: string;
  reviewed: boolean;
  items: AnalysisItem[];
}

export interface Job {
  id: string;
  type: JobType;
  typeLabel: string;
  isAnalysis: boolean;
  status: JobStatus;
  statusLabel: string;
  errorMessage: string | null;
  createdAt: string;
  audioIds: number[];
  documentIds: number[];
  /** Histórias do job de avaliação em lote. */
  storyIds: number[];
  createdCount: number;
  createdStoryIds: number[];
  analysisId: string | null;
  resultMessage: string | null;
  failureCount: number;
  /** Análise de novas fontes: propostas por categoria. */
  categoryCounts: Record<string, number>;
  stages: JobStage[];
  /** Geração em andamento: histórias que a IA já escreveu, antes da validação e da gravação. */
  preview: JobPreviewStory[];
  /** Análise das fontes em andamento: itens que a IA já escreveu, antes da mescla e da gravação. */
  analysisPreview: JobPreviewAnalysisItem[];
  /** Histórias gravadas sem critérios porque a etapa de critérios falhou para elas. */
  criteriaFailureCount: number;
}

/** User Story a que um pop-up se refere: mostra o código e, ao clicar, abre a US. */
export interface ToastStory {
  id: string;
  code: string;
  projectId: string;
}

export type ShowToast = (msg: string, icon?: string, story?: ToastStory) => void;
