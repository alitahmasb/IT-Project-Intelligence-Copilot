import { useState, type FormEvent } from 'react';
import {
  Check,
  Download,
  FileText,
  GitBranch,
  MessageSquare,
  Play,
  Plus,
  Send,
  ShieldCheck,
  AlertTriangle,
  ClipboardCheck,
  FileSpreadsheet,
  Users,
} from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type {
  AccessScope,
  ActionStatus,
  ChatAnswerResponse,
  Project360Data,
  ReportRecord,
} from '../types/api.ts';
import { KnowledgeGraphView } from './KnowledgeGraphView.tsx';

type WorkspaceTab =
  | 'overview'
  | 'copilot'
  | 'documents'
  | 'actions'
  | 'meetings'
  | 'contracts'
  | 'governance'
  | 'reports';

const ACTION_STATUSES: ActionStatus[] = [
  'Open',
  'InProgress',
  'Blocked',
  'Delayed',
  'Completed',
  'Cancelled',
];

function statusTextTone(status: string): string {
  switch (status) {
    case 'Completed':
    case 'Active':
    case 'Confirmed':
    case 'Resolved':
    case 'Grounded':
      return 'text-emerald-700';
    case 'Delayed':
    case 'Blocked':
    case 'Critical':
    case 'AtRisk':
    case 'Expired':
      return 'text-red-700';
    case 'InProgress':
    case 'NearExpiry':
    case 'High':
    case 'Candidate':
    case 'InsufficientEvidence':
      return 'text-amber-700';
    default:
      return 'text-slate-600';
  }
}

interface Props {
  data: Project360Data;
  onRefresh: () => Promise<void>;
}

export function ProjectWorkspace({ data, onRefresh }: Props) {
  const { project } = data;
  const [tab, setTab] = useState<WorkspaceTab>('overview');
  const [banner, setBanner] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  // Copilot RAG chat state
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [chatHistory, setChatHistory] = useState<
    Array<{ question: string; response: ChatAnswerResponse }>
  >([]);

  // Background AI analysis state
  const [runningBgAi, setRunningBgAi] = useState(false);

  // Document ingest form
  const [docTitle, setDocTitle] = useState('');
  const [docType, setDocType] = useState('PDF');
  const [docScope, setDocScope] = useState<AccessScope>('Project');
  const [docFileName, setDocFileName] = useState('');
  const [docContent, setDocContent] = useState('');
  const [ingestingDoc, setIngestingDoc] = useState(false);

  // Action create form
  const [actionTitle, setActionTitle] = useState('');
  const [actionOwner, setActionOwner] = useState('');
  const [actionDue, setActionDue] = useState('');
  const [actionSource, setActionSource] = useState('');
  const [creatingAction, setCreatingAction] = useState(false);

  // Meeting create form
  const [meetingTitle, setMeetingTitle] = useState('');
  const [meetingDate, setMeetingDate] = useState('');
  const [meetingAttendees, setMeetingAttendees] = useState('');
  const [meetingAudio, setMeetingAudio] = useState('');
  const [meetingTranscript, setMeetingTranscript] = useState('');
  const [creatingMeeting, setCreatingMeeting] = useState(false);

  // Contract create form
  const [contractNumber, setContractNumber] = useState('');
  const [contractorName, setContractorName] = useState(project.contractorName || '');
  const [contractTitle, setContractTitle] = useState('');
  const [contractValue, setContractValue] = useState('');
  const [contractExpiry, setContractExpiry] = useState('');
  const [guaranteeExpiry, setGuaranteeExpiry] = useState('');
  const [creatingContract, setCreatingContract] = useState(false);

  // Worklist resolution drafts
  const [resolutionNotes, setResolutionNotes] = useState<Record<number, string>>({});

  // Reports generator
  const [reportType, setReportType] = useState('Executive');
  const [outputFormat, setOutputFormat] = useState('ExecutiveSummary');
  const [generatingReport, setGeneratingReport] = useState(false);
  const [selectedReport, setSelectedReport] = useState<ReportRecord | null>(
    data.reports[0] ?? null
  );

  function showInfo(text: string) {
    setBanner({ kind: 'info', text });
  }
  function showError(text: string) {
    setBanner({ kind: 'error', text });
  }

  async function handleBackgroundAnalysis() {
    setRunningBgAi(true);
    setBanner(null);
    try {
      const res = await apiRequest<{
        risksAdded: number;
        worklistAdded: number;
      }>(`/api/v1/projects/${project.id}/background-analysis`, {
        method: 'POST',
      });
      await onRefresh();
      showInfo(
        `Background intelligence scan completed: ${res.risksAdded} candidate risk(s) and ${res.worklistAdded} Smart Worklist item(s) surfaced for human review.`
      );
    } catch (err: any) {
      showError(err.message || 'Background analysis failed.');
    } finally {
      setRunningBgAi(false);
    }
  }

  async function handleAskCopilot(e: FormEvent, presetQuestion?: string) {
    e.preventDefault();
    const q = (presetQuestion ?? question).trim();
    if (!q) return;
    setAsking(true);
    setBanner(null);
    try {
      const response = await apiRequest<ChatAnswerResponse>(
        `/api/v1/projects/${project.id}/chat/queries`,
        {
          method: 'POST',
          body: JSON.stringify({ question: q }),
        }
      );
      setChatHistory((prev) => [{ question: q, response }, ...prev]);
      if (!presetQuestion) setQuestion('');
    } catch (err: any) {
      showError(err.message || 'Unable to query project Digital Brain.');
    } finally {
      setAsking(false);
    }
  }

  async function handleIngestDocument(e: FormEvent) {
    e.preventDefault();
    setIngestingDoc(true);
    setBanner(null);
    try {
      const res = await apiRequest<{
        duplicate: boolean;
        sha256Hash?: string;
        chunkCount?: number;
        embeddedCount?: number;
        message?: string;
      }>(`/api/v1/projects/${project.id}/documents`, {
        method: 'POST',
        body: JSON.stringify({
          title: docTitle,
          docType,
          accessScope: docScope,
          fileName: docFileName,
          contentText: docContent,
        }),
      });
      if (res.duplicate) {
        showInfo(
          res.message ||
            `Duplicate SHA-256 detected (${res.sha256Hash?.slice(0, 12)}...). Skipped duplicate indexing.`
        );
      } else {
        setDocTitle('');
        setDocFileName('');
        setDocContent('');
        await onRefresh();
        showInfo(
          `Document indexed: ${res.chunkCount ?? 0} chunk(s) extracted and ${res.embeddedCount ?? 0} vector embedding(s) stored.`
        );
      }
    } catch (err: any) {
      showError(err.message || 'Document ingestion failed.');
    } finally {
      setIngestingDoc(false);
    }
  }

  async function handleCreateAction(e: FormEvent) {
    e.preventDefault();
    setCreatingAction(true);
    setBanner(null);
    try {
      await apiRequest(`/api/v1/projects/${project.id}/actions`, {
        method: 'POST',
        body: JSON.stringify({
          title: actionTitle,
          ownerName: actionOwner,
          dueDate: actionDue,
          sourceReference: actionSource || 'Manual Entry',
        }),
      });
      setActionTitle('');
      setActionOwner('');
      setActionDue('');
      setActionSource('');
      await onRefresh();
      showInfo(
        actionOwner.trim()
          ? 'Action recorded and linked to project.'
          : 'Action recorded without owner; a Missing Action Owner item was queued in Smart Worklist.'
      );
    } catch (err: any) {
      showError(err.message || 'Unable to create action.');
    } finally {
      setCreatingAction(false);
    }
  }

  async function handleStatusChange(actionId: number, status: ActionStatus) {
    setBanner(null);
    try {
      await apiRequest(`/api/v1/actions/${actionId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await onRefresh();
    } catch (err: any) {
      showError(err.message || 'Unable to update status.');
    }
  }

  async function handleApproveAction(actionId: number) {
    setBanner(null);
    try {
      await apiRequest(`/api/v1/actions/${actionId}/approve`, { method: 'POST' });
      await onRefresh();
      showInfo('AI-extracted action candidate approved as an authoritative project record.');
    } catch (err: any) {
      showError(err.message || 'Unable to approve action.');
    }
  }

  async function handleCreateMeeting(e: FormEvent) {
    e.preventDefault();
    setCreatingMeeting(true);
    setBanner(null);
    try {
      const res = await apiRequest<{
        extracted: {
          decisionsCount: number;
          candidateActionsCount: number;
          candidateRisksCount: number;
          worklistItemsCreated: number;
        };
      }>(`/api/v1/projects/${project.id}/meetings`, {
        method: 'POST',
        body: JSON.stringify({
          title: meetingTitle,
          meetingDate,
          attendees: meetingAttendees,
          audioFileName: meetingAudio,
          transcript: meetingTranscript,
        }),
      });
      setMeetingTitle('');
      setMeetingDate('');
      setMeetingAttendees('');
      setMeetingAudio('');
      setMeetingTranscript('');
      await onRefresh();
      showInfo(
        `Meeting analyzed: ${res.extracted.decisionsCount} decision(s), ${res.extracted.candidateActionsCount} candidate action(s), and ${res.extracted.worklistItemsCreated} Smart Worklist item(s) extracted.`
      );
    } catch (err: any) {
      showError(err.message || 'Meeting analysis failed.');
    } finally {
      setCreatingMeeting(false);
    }
  }

  async function handleCreateContract(e: FormEvent) {
    e.preventDefault();
    setCreatingContract(true);
    setBanner(null);
    try {
      await apiRequest(`/api/v1/projects/${project.id}/contracts`, {
        method: 'POST',
        body: JSON.stringify({
          contractNumber,
          contractorName,
          title: contractTitle,
          valueAmount: Number(contractValue) || 0,
          expiryDate: contractExpiry,
          guaranteeExpiry,
        }),
      });
      setContractNumber('');
      setContractTitle('');
      setContractValue('');
      setContractExpiry('');
      setGuaranteeExpiry('');
      await onRefresh();
      showInfo('Contract registered under project.');
    } catch (err: any) {
      showError(err.message || 'Unable to register contract.');
    } finally {
      setCreatingContract(false);
    }
  }

  async function handleReviewRisk(riskId: number, reviewStatus: 'Confirmed' | 'Dismissed') {
    setBanner(null);
    try {
      await apiRequest(`/api/v1/risks/${riskId}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ reviewStatus }),
      });
      await onRefresh();
    } catch (err: any) {
      showError(err.message || 'Unable to update risk review.');
    }
  }

  async function handleResolveWorklist(itemId: number) {
    const note = (resolutionNotes[itemId] || '').trim();
    if (!note) {
      showError('Enter a resolution note before closing this Smart Worklist item.');
      return;
    }
    setBanner(null);
    try {
      await apiRequest(`/api/v1/worklist/${itemId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ resolutionNote: note }),
      });
      setResolutionNotes((prev) => {
        const next = { ...prev };
        delete next[itemId];
        return next;
      });
      await onRefresh();
      showInfo('Smart Worklist item resolved and recorded in the audit trail.');
    } catch (err: any) {
      showError(err.message || 'Unable to resolve worklist item.');
    }
  }

  async function handleGenerateReport(e: FormEvent) {
    e.preventDefault();
    setGeneratingReport(true);
    setBanner(null);
    try {
      const created = await apiRequest<ReportRecord>(
        `/api/v1/projects/${project.id}/reports`,
        {
          method: 'POST',
          body: JSON.stringify({ reportType, outputFormat }),
        }
      );
      setSelectedReport(created);
      await onRefresh();
      showInfo(`Report "${created.title}" generated from authorized project evidence.`);
    } catch (err: any) {
      showError(err.message || 'Report generation failed.');
    } finally {
      setGeneratingReport(false);
    }
  }

  function downloadMarkdown(report: ReportRecord) {
    const blob = new Blob([report.contentMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.code.toLowerCase()}-${report.reportType.toLowerCase()}-${report.outputFormat.toLowerCase()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const openWorklistCount = data.worklist.filter((w) => w.status === 'Open').length;
  const activeRisksCount = data.risks.filter((r) => r.reviewStatus !== 'Dismissed').length;

  const tabs: Array<{ id: WorkspaceTab; label: string; count?: number }> = [
    { id: 'overview', label: 'Project 360' },
    { id: 'copilot', label: 'Executive Copilot' },
    { id: 'documents', label: 'Documents', count: data.documents.length },
    { id: 'actions', label: 'Actions', count: data.actions.length },
    { id: 'meetings', label: 'Meetings', count: data.meetings.length },
    { id: 'contracts', label: 'Contracts', count: data.contracts.length },
    { id: 'governance', label: 'Risks & Worklist', count: openWorklistCount + activeRisksCount },
    { id: 'reports', label: 'Reports', count: data.reports.length },
  ];

  return (
    <div className="space-y-6">
      {/* Project Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono">
              <span>{project.code}</span>
              <span aria-hidden="true">·</span>
              <span>
                {project.projectType === 'Internal'
                  ? 'Type A — Internal Project'
                  : 'Type B — Outsourced Project'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{project.department}</span>
              <span aria-hidden="true">·</span>
              <span>Scope: {project.accessScope}</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{project.name}</h1>
            {project.description && (
              <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
                {project.description}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleBackgroundAnalysis}
              disabled={runningBgAi}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              {runningBgAi ? 'Running Scan...' : 'Run Risk & Conflict Scan'}
            </button>
            <button
              type="button"
              onClick={() => setTab('copilot')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Ask Project Brain
            </button>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="mt-6 pt-4 border-t border-slate-200 flex items-center gap-1 overflow-x-auto">
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                {item.label}
                {typeof item.count === 'number' && (
                  <span
                    className={`ml-1.5 font-mono tabular-nums ${
                      active ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-md border px-4 py-3 text-sm flex items-center justify-between gap-4 ${
            banner.kind === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-blue-50 border-blue-200 text-blue-900'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-medium underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: PROJECT 360 OVERVIEW & KNOWLEDGE GRAPH */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Status</div>
              <div className={`mt-1 text-lg font-semibold ${statusTextTone(project.status)}`}>
                {project.status}
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                Progress {project.progressPct}%
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Authorized Documents</div>
              <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900">
                {data.documents.length}
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                {data.documents.reduce((acc, d) => acc + d.chunkCount, 0)} RAG chunks
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Tracked Actions</div>
              <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900">
                {data.actions.length}
              </div>
              <div className="mt-1 text-xs text-red-700 font-mono tabular-nums">
                {data.actions.filter((a) => a.status === 'Delayed' || a.status === 'Blocked').length}{' '}
                delayed/blocked
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Active Risks</div>
              <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900">
                {activeRisksCount}
              </div>
              <div className="mt-1 text-xs text-amber-700 font-mono tabular-nums">
                {data.risks.filter((r) => r.reviewStatus === 'Candidate').length} pending review
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Smart Worklist</div>
              <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900">
                {openWorklistCount}
              </div>
              <div className="mt-1 text-xs text-slate-500">open items</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-6">
              <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    <GitBranch className="w-4 h-4 text-slate-500" />
                    Project Knowledge Graph
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Authorized nodes linking contracts, documents, meetings, actions, and risks.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {data.knowledgeGraph.nodes.length} nodes · {data.knowledgeGraph.edges.length} edges
                </span>
              </div>
              <div className="mt-4">
                <KnowledgeGraphView
                  graph={data.knowledgeGraph}
                  onSelectEntityType={(t) => {
                    if (t === 'Document') setTab('documents');
                    if (t === 'Contract') setTab('contracts');
                    if (t === 'Meeting') setTab('meetings');
                    if (t === 'Action') setTab('actions');
                    if (t === 'Risk') setTab('governance');
                  }}
                />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900 pb-3 border-b border-slate-200">
                Project Profile
              </h2>
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Classification</dt>
                  <dd className="font-medium text-slate-900 text-right">
                    {project.projectType === 'Internal' ? 'Internal (Type A)' : 'Outsourced (Type B)'}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Sponsor</dt>
                  <dd className="font-medium text-slate-900 text-right">
                    {project.sponsor || 'Not assigned'}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Department</dt>
                  <dd className="font-medium text-slate-900 text-right">{project.department}</dd>
                </div>
                {project.projectType === 'Internal' ? (
                  <>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Jira Projects</dt>
                      <dd className="font-mono text-xs text-slate-900 text-right">
                        {project.jiraKeys || 'None linked'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Internal Budget</dt>
                      <dd className="font-mono text-xs text-slate-900 text-right">
                        {project.internalBudget || 'Not specified'}
                      </dd>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Contractor</dt>
                      <dd className="font-medium text-slate-900 text-right">
                        {project.contractorName || 'Unassigned'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Linked Contracts</dt>
                      <dd className="font-mono text-xs text-slate-900 text-right tabular-nums">
                        {data.contracts.length}
                      </dd>
                    </div>
                  </>
                )}
              </dl>

              <div className="pt-4 border-t border-slate-200">
                <div className="text-xs font-medium text-slate-700 mb-2 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-slate-500" />
                  Authorized Members ({data.members.length})
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600">
                  {data.members.map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-2">
                      <span className="truncate">{m.memberEmail}</span>
                      <span className="text-slate-400 shrink-0">{m.memberRole}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EXECUTIVE COPILOT (AUTHORIZATION-FIRST RAG CHAT) */}
      {tab === 'copilot' && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
          <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-700" />
                Authorization-First Project Digital Brain
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Evaluates RBAC/ABAC policy before vector retrieval, grounds answers in permitted chunks, and revalidates every citation.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {data.documents.length} permitted source document(s)
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              `What is the current status and top risks of ${project.name}?`,
              'Which documents contradict one another?',
              'Which actions are delayed or missing owners?',
              'وضعیت قرارداد و مهم‌ترین ریسک‌های این پروژه چیست؟',
            ].map((sample) => (
              <button
                key={sample}
                type="button"
                disabled={asking}
                onClick={(e) => handleAskCopilot(e, sample)}
                className="px-3 py-1.5 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors text-left"
              >
                {sample}
              </button>
            ))}
          </div>

          <form onSubmit={handleAskCopilot} className="flex gap-3">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask in English or Persian about schedule, risks, contradictions, contracts, or meetings..."
              className="flex-1 rounded-md border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-700 focus:outline-none"
            />
            <button
              type="submit"
              disabled={asking || !question.trim()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-md whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              {asking ? 'Analyzing...' : 'Query Brain'}
            </button>
          </form>

          {chatHistory.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 border-t border-slate-200">
              Submit a question above to run Authorization-First semantic retrieval across this project&apos;s permitted knowledge base.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border-t border-slate-200">
              {chatHistory.map((turn, idx) => (
                <div key={`${turn.response.traceId}-${idx}`} className="py-5 space-y-4">
                  <div className="text-sm font-semibold text-slate-900">{turn.question}</div>

                  <div className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                    {turn.response.answer}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 font-mono">
                    <span className={statusTextTone(turn.response.answerStatus)}>
                      {turn.response.answerStatus}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {turn.response.citations.length} verified citation(s)
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      As of {new Date(turn.response.asOf).toLocaleString()}
                    </span>
                  </div>

                  {turn.response.citations.length > 0 && (
                    <div className="space-y-2 pt-2">
                      <div className="text-xs font-medium text-slate-700">
                        Verified Source Citations
                      </div>
                      <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                        {turn.response.citations.map((cit) => (
                          <div key={cit.chunkId} className="p-3 bg-slate-50/60 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-medium text-slate-900">
                                {cit.documentTitle}
                              </span>
                              <span className="font-mono tabular-nums text-slate-500">
                                Doc #{cit.documentId} v{cit.versionId} · Scope: {cit.accessScope} ·
                                Relevance {(cit.similarityScore * 100).toFixed(1)}%
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed">{cit.excerpt}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DOCUMENTS & SHA-256 DEDUPLICATION */}
      {tab === 'documents' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleIngestDocument}
            className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 h-fit"
          >
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2 pb-3 border-b border-slate-200">
              <FileText className="w-4 h-4 text-slate-500" />
              Ingest &amp; Index Document
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
              <input
                required
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Vendor Architecture Addendum"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Format</label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
                >
                  <option value="PDF">PDF</option>
                  <option value="Word">Word</option>
                  <option value="Excel">Excel</option>
                  <option value="PowerPoint">PowerPoint</option>
                  <option value="Email">Email (Outlook)</option>
                  <option value="Voice">Voice Transcript</option>
                  <option value="Image">Image OCR</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Access Scope</label>
                <select
                  value={docScope}
                  onChange={(e) => setDocScope(e.target.value as AccessScope)}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
                >
                  <option value="Personal">Personal</option>
                  <option value="Project">Project</option>
                  <option value="Department">Department</option>
                  <option value="Organization">Organization</option>
                  <option value="System">System</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Source File Name</label>
              <input
                value={docFileName}
                onChange={(e) => setDocFileName(e.target.value)}
                placeholder="addendum-v2.pdf"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Extracted Document Content
              </label>
              <textarea
                required
                rows={5}
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                placeholder="Paste contract clause, email body, or technical specification. Python computes SHA-256 deduplication and semantic chunks before embedding."
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={ingestingDoc}
              className="w-full py-2 px-4 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-md"
            >
              {ingestingDoc ? 'Hashing & Indexing...' : 'Ingest & Embed Document'}
            </button>
          </form>

          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Authorized Project Documents
              </h2>
              <span className="text-xs text-slate-500">
                SHA-256 deduplicated · Scope filtered
              </span>
            </div>
            {data.documents.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No documents visible under your current access role. Ingest a document on the left to index it.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {data.documents.map((doc) => (
                  <div key={doc.id} className="p-5 space-y-1.5 hover:bg-slate-50/70">
                    <div className="flex items-start justify-between gap-4">
                      <div className="font-medium text-sm text-slate-900">{doc.title}</div>
                      <span className="text-xs font-mono text-slate-600 shrink-0">
                        Scope: {doc.accessScope}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                      <span>{doc.docType}</span>
                      <span aria-hidden="true">·</span>
                      <span>{doc.classification}</span>
                      <span aria-hidden="true">·</span>
                      <span>{doc.chunkCount} chunks</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        SHA-256:{' '}
                        {doc.latestVersion ? doc.latestVersion.sha256Hash.slice(0, 12) : 'n/a'}
                      </span>
                    </div>
                    {doc.latestVersion && (
                      <p className="text-xs text-slate-600 line-clamp-2 pt-1">
                        {doc.latestVersion.contentText}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: ACTIONS (SUB-05) */}
      {tab === 'actions' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateAction}
            className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">Action Title</label>
              <input
                required
                value={actionTitle}
                onChange={(e) => setActionTitle(e.target.value)}
                placeholder="Complete penetration test sign-off"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Owner (leave blank to trigger Worklist)
              </label>
              <input
                value={actionOwner}
                onChange={(e) => setActionOwner(e.target.value)}
                placeholder="Lead Architect"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Due Date</label>
              <input
                type="date"
                value={actionDue}
                onChange={(e) => setActionDue(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Source</label>
              <input
                value={actionSource}
                onChange={(e) => setActionSource(e.target.value)}
                placeholder="Steering #12"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div className="md:col-span-1">
              <button
                type="submit"
                disabled={creatingAction}
                className="w-full inline-flex items-center justify-center gap-1 py-2 px-3 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </div>
          </form>

          <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Owner</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">Provenance</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Governance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {data.actions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No actions tracked yet. Add one above or extract candidate actions from a meeting.
                    </td>
                  </tr>
                ) : (
                  data.actions.map((act) => (
                    <tr key={act.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{act.title}</div>
                        {act.description && (
                          <div className="text-xs text-slate-500 mt-0.5">{act.description}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {act.ownerName || (
                          <span className="text-amber-700 font-medium">Unassigned</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {act.dueDate || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500">
                        {act.sourceType}
                        {act.sourceReference ? ` · ${act.sourceReference}` : ''}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          aria-label={`Status for ${act.title}`}
                          value={act.status}
                          onChange={(e) =>
                            handleStatusChange(act.id, e.target.value as ActionStatus)
                          }
                          className={`rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium ${statusTextTone(act.status)}`}
                        >
                          {ACTION_STATUSES.map((st) => (
                            <option key={st} value={st} className="text-slate-900">
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {act.isAiCandidate ? (
                          <button
                            type="button"
                            onClick={() => handleApproveAction(act.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 border border-blue-200 bg-blue-50 hover:bg-blue-100 rounded"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Approve AI Candidate
                          </button>
                        ) : (
                          <span className="text-xs text-emerald-700 font-medium">Approved</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: MEETINGS & SPEECH INTELLIGENCE (SUB-04) */}
      {tab === 'meetings' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateMeeting}
            className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 h-fit"
          >
            <h2 className="text-base font-semibold text-slate-900 pb-3 border-b border-slate-200">
              Analyze Meeting / Speech Transcript
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Meeting Title</label>
              <input
                required
                value={meetingTitle}
                onChange={(e) => setMeetingTitle(e.target.value)}
                placeholder="Weekly Architecture Sync"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Date (blank → Worklist)
                </label>
                <input
                  type="date"
                  value={meetingDate}
                  onChange={(e) => setMeetingDate(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Audio Ref (wav/mp3/m4a)
                </label>
                <input
                  value={meetingAudio}
                  onChange={(e) => setMeetingAudio(e.target.value)}
                  placeholder="sync-12.m4a"
                  className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Attendees (blank → Unknown Attendees Worklist)
              </label>
              <input
                value={meetingAttendees}
                onChange={(e) => setMeetingAttendees(e.target.value)}
                placeholder="PM, Lead Engineer, Security"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Transcript / Notes (prefix lines with Decision:, Action:, Risk:)
              </label>
              <textarea
                required
                rows={5}
                value={meetingTranscript}
                onChange={(e) => setMeetingTranscript(e.target.value)}
                placeholder={`Decision: Freeze API schema v2 until UAT sign-off.\nAction: Verify failover cluster (owner: SRE Lead, due: 2026-12-05)\nAction: Update vendor acceptance checklist\nRisk: Delay in staging firewall approval.`}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono focus:border-blue-700 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={creatingMeeting}
              className="w-full py-2 px-4 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-md"
            >
              {creatingMeeting ? 'Extracting Intelligence...' : 'Analyze & Record Meeting'}
            </button>
          </form>

          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            <div className="px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">Recorded Meetings</h2>
            </div>
            {data.meetings.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No meetings recorded yet. Submit a transcript on the left to extract decisions, candidate actions, and missing-data worklist flags.
              </div>
            ) : (
              data.meetings.map((m) => (
                <div key={m.id} className="p-6 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold text-sm text-slate-900">{m.title}</h3>
                    <span className="text-xs font-mono text-slate-500">
                      {m.meetingDate || 'Date Unknown'}
                      {m.audioFileName ? ` · ${m.audioFileName}` : ''}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    Attendees: {m.attendees || 'Unresolved (flagged in Smart Worklist)'}
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">{m.summary}</p>
                  {m.decisions.length > 0 && (
                    <div className="pt-2">
                      <div className="text-xs font-medium text-slate-700 mb-1">
                        Extracted Decisions
                      </div>
                      <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600">
                        {m.decisions.map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 6: CONTRACTS (SUB-03) */}
      {tab === 'contracts' && (
        <div className="space-y-6">
          {project.projectType === 'Internal' && (
            <div className="bg-white border border-slate-200 rounded-lg p-5 text-sm text-slate-600">
              <strong className="text-slate-900">Type A — Internal Project:</strong> Internal
              projects track Jira keys ({project.jiraKeys || 'none linked'}) and internal budgets (
              {project.internalBudget || 'not specified'}) and do not require external contracts.
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleCreateContract}
              className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 h-fit"
            >
              <h2 className="text-base font-semibold text-slate-900 pb-3 border-b border-slate-200">
                Register Contract
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Contract Number
                  </label>
                  <input
                    required
                    value={contractNumber}
                    onChange={(e) => setContractNumber(e.target.value)}
                    placeholder="CNT-2026-022"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Value (USD)
                  </label>
                  <input
                    type="number"
                    value={contractValue}
                    onChange={(e) => setContractValue(e.target.value)}
                    placeholder="250000"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Contractor</label>
                <input
                  required
                  value={contractorName}
                  onChange={(e) => setContractorName(e.target.value)}
                  placeholder="Vendor Co."
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
                <input
                  required
                  value={contractTitle}
                  onChange={(e) => setContractTitle(e.target.value)}
                  placeholder="Platform Delivery & Support SLA"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Expiry Date
                  </label>
                  <input
                    type="date"
                    value={contractExpiry}
                    onChange={(e) => setContractExpiry(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Guarantee Expiry
                  </label>
                  <input
                    type="date"
                    value={guaranteeExpiry}
                    onChange={(e) => setGuaranteeExpiry(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={creatingContract}
                className="w-full py-2 px-4 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-md"
              >
                {creatingContract ? 'Saving...' : 'Save Contract'}
              </button>
            </form>

            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
              <div className="px-6 py-4">
                <h2 className="text-base font-semibold text-slate-900">Contract Register</h2>
              </div>
              {data.contracts.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  No contracts registered for this project.
                </div>
              ) : (
                data.contracts.map((c) => (
                  <div key={c.id} className="p-6 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-mono text-slate-500">
                          {c.contractNumber} · {c.contractorName}
                        </div>
                        <h3 className="text-base font-semibold text-slate-900 mt-0.5">{c.title}</h3>
                      </div>
                      <span className={`text-xs font-semibold ${statusTextTone(c.status)}`}>
                        {c.status}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-slate-100 text-xs">
                      <div>
                        <div className="text-slate-500">Contract Value</div>
                        <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                          {c.currency} {c.valueAmount.toLocaleString()}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Paid to Date</div>
                        <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                          {c.currency} {c.paidAmount.toLocaleString()}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Contract / Guarantee Expiry</div>
                        <div className="font-mono tabular-nums text-slate-900 mt-0.5">
                          {c.expiryDate || 'TBD'} / {c.guaranteeExpiry || 'Missing'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Deliverables · Amendments</div>
                        <div className="font-mono tabular-nums text-slate-900 mt-0.5">
                          {c.deliverablesCompleted}/{c.deliverablesTotal} · {c.amendmentsCount} amend.
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: RISKS (SUB-13) & SMART WORKLIST (EPIC-14) */}
      {tab === 'governance' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            <div className="px-6 py-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Detected &amp; Confirmed Risks
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {data.risks.length} total
              </span>
            </div>
            {data.risks.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No risks logged. Click &ldquo;Run Risk &amp; Conflict Scan&rdquo; in the header to scan project evidence.
              </div>
            ) : (
              data.risks.map((r) => (
                <div key={r.id} className="p-5 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="font-medium text-sm text-slate-900">{r.title}</div>
                    <span className={`text-xs font-semibold shrink-0 ${statusTextTone(r.severity)}`}>
                      {r.severity}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    Category: {r.category} · Source: {r.sourceReference || 'System'} · Review:{' '}
                    <span className={`font-medium ${statusTextTone(r.reviewStatus)}`}>
                      {r.reviewStatus}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{r.description}</p>
                  {r.reviewStatus === 'Candidate' && (
                    <div className="flex items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => handleReviewRisk(r.id, 'Confirmed')}
                        className="px-3 py-1 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded"
                      >
                        Confirm Risk
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewRisk(r.id, 'Dismissed')}
                        className="px-3 py-1 text-xs font-medium text-slate-600 border border-slate-300 hover:bg-slate-50 rounded"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            <div className="px-6 py-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-blue-700" />
                Smart Worklist (Human Review Queue)
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {openWorklistCount} open
              </span>
            </div>
            {data.worklist.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Smart Worklist is clear. Missing owners, unknown attendees, missing contract data, and document conflicts appear here automatically.
              </div>
            ) : (
              data.worklist.map((item) => (
                <div key={item.id} className="p-5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900">{item.reason}</span>
                    <span className={`font-medium ${statusTextTone(item.status)}`}>
                      {item.status}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700">{item.summary}</p>
                  {item.status === 'Open' ? (
                    <div className="flex gap-2 pt-1">
                      <input
                        value={resolutionNotes[item.id] || ''}
                        onChange={(e) =>
                          setResolutionNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="Record authoritative correction or decision..."
                        className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-700 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleResolveWorklist(item.id)}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap"
                      >
                        Resolve
                      </button>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500">
                      Resolution: {item.resolutionNote}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 8: REPORTING & PRESENTATION GENERATOR (SUB-11 & SUB-12) */}
      {tab === 'reports' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-6">
            <form
              onSubmit={handleGenerateReport}
              className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
            >
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2 pb-3 border-b border-slate-200">
                <FileSpreadsheet className="w-4 h-4 text-slate-500" />
                Generate Report / Output
              </h2>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Report Type</label>
                <select
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                >
                  <option value="Executive">Executive Management Report</option>
                  <option value="ProjectHealth">Project Health Analysis</option>
                  <option value="Contract">Contract &amp; Vendor Report</option>
                  <option value="Risk">Risk Register Report</option>
                  <option value="Delay">Delay &amp; Bottleneck Report</option>
                  <option value="Meeting">Meeting Decisions Digest</option>
                  <option value="Comparative">Comparative Analysis</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Output Format (SUB-12)
                </label>
                <select
                  value={outputFormat}
                  onChange={(e) => setOutputFormat(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                >
                  <option value="ExecutiveSummary">Executive Summary</option>
                  <option value="PowerPointOutline">PowerPoint Deck Outline (7 Slides)</option>
                  <option value="Blueprint">Architecture &amp; Delivery Blueprint</option>
                  <option value="WordOutline">Formal Word Document Draft</option>
                  <option value="Diagram">Architecture / Flow Diagram</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={generatingReport}
                className="w-full py-2 px-4 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-md"
              >
                {generatingReport ? 'Generating Artifact...' : 'Generate Grounded Output'}
              </button>
            </form>

            <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
              <div className="px-5 py-3 text-xs font-semibold text-slate-700">
                Generated Artifacts ({data.reports.length})
              </div>
              {data.reports.length === 0 ? (
                <div className="p-5 text-xs text-slate-500">No reports generated yet.</div>
              ) : (
                data.reports.map((rep) => (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => setSelectedReport(rep)}
                    className={`w-full text-left px-5 py-3 hover:bg-slate-50 transition-colors ${
                      selectedReport?.id === rep.id ? 'bg-blue-50/60' : ''
                    }`}
                  >
                    <div className="text-xs font-medium text-slate-900 truncate">{rep.title}</div>
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                      {rep.reportType} · {rep.outputFormat}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-6">
            {selectedReport ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200">
                  <div>
                    <div className="text-xs font-mono text-slate-500">
                      {selectedReport.reportType} · {selectedReport.outputFormat} ·{' '}
                      {new Date(selectedReport.createdAt).toLocaleString()}
                    </div>
                    <h3 className="text-lg font-semibold text-slate-900 mt-0.5">
                      {selectedReport.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadMarkdown(selectedReport)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export Markdown
                  </button>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-sm text-slate-800 leading-relaxed">
                  {selectedReport.contentMarkdown}
                </pre>
              </div>
            ) : (
              <div className="py-16 text-center text-sm text-slate-500">
                Select an existing report or generate a new executive summary, presentation outline, or architecture blueprint.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
