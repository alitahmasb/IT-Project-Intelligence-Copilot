import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Briefcase,
  FolderKanban,
  Layers,
  LogOut,
  Plus,
  Search,
  Shield,
  Sparkles,
} from 'lucide-react';
import { auth, googleAuthProvider } from './lib/firebase.ts';
import { apiRequest } from './lib/api.ts';
import type {
  PortfolioKpis,
  Project360Data,
  ProjectSummary,
  UserProfile,
} from './types/api.ts';
import { NewProjectModal } from './components/NewProjectModal.tsx';
import { ProjectWorkspace } from './components/ProjectWorkspace.tsx';

type NavView = 'portfolio' | 'project' | 'architecture';

export default function App() {
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [kpis, setKpis] = useState<PortfolioKpis>({
    totalProjects: 0,
    overdueOrDelayedActions: 0,
    openRisks: 0,
    openWorklistItems: 0,
    nearExpiryContracts: 0,
  });

  const [view, setView] = useState<NavView>('portfolio');
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [project360, setProject360] = useState<Project360Data | null>(null);

  const [typeFilter, setTypeFilter] = useState<'All' | 'Internal' | 'Outsourced'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingPortfolio, setLoadingPortfolio] = useState(false);
  const [loadingProject, setLoadingProject] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [globalError, setGlobalError] = useState('');

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFbUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const loadPortfolio = useCallback(async () => {
    setLoadingPortfolio(true);
    setGlobalError('');
    try {
      const [meRes, projRes] = await Promise.all([
        apiRequest<{ user: UserProfile }>('/api/v1/me'),
        apiRequest<{ items: ProjectSummary[]; kpis: PortfolioKpis }>('/api/v1/projects'),
      ]);
      setProfile(meRes.user);
      setProjects(projRes.items);
      setKpis(projRes.kpis);
    } catch (err: any) {
      setGlobalError(err.message || 'Unable to load workspace.');
    } finally {
      setLoadingPortfolio(false);
    }
  }, []);

  const loadProject360 = useCallback(async (projectId: number) => {
    setLoadingProject(true);
    setGlobalError('');
    try {
      const data = await apiRequest<Project360Data>(`/api/v1/projects/${projectId}`);
      setProject360(data);
      setSelectedProjectId(projectId);
      setView('project');
    } catch (err: any) {
      setGlobalError(err.message || 'Unable to load project 360 view.');
    } finally {
      setLoadingProject(false);
    }
  }, []);

  useEffect(() => {
    if (fbUser) {
      loadPortfolio();
    } else {
      setProfile(null);
      setProjects([]);
      setProject360(null);
      setSelectedProjectId(null);
    }
  }, [fbUser, loadPortfolio]);

  async function handleSignIn() {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err: any) {
      setAuthError(err.message || 'Sign-in failed. Please allow popups and try again.');
    }
  }

  async function handleSignOut() {
    await signOut(auth);
  }

  async function handleSeedWorkspace() {
    setSeeding(true);
    setGlobalError('');
    try {
      await apiRequest('/api/v1/seed', { method: 'POST' });
      await loadPortfolio();
    } catch (err: any) {
      setGlobalError(err.message || 'Unable to load sample workspace.');
    } finally {
      setSeeding(false);
    }
  }

  async function handleRoleChange(newRole: UserProfile['role']) {
    if (!profile) return;
    setGlobalError('');
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/v1/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({ role: newRole, department: profile.department }),
      });
      setProfile(res.user);
      await loadPortfolio();
      if (selectedProjectId && view === 'project') {
        await loadProject360(selectedProjectId);
      }
    } catch (err: any) {
      setGlobalError(err.message || 'Unable to update access role.');
    }
  }

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (typeFilter !== 'All' && p.projectType !== typeFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          p.department.toLowerCase().includes(q) ||
          p.contractorName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [projects, typeFilter, searchQuery]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Initializing workspace...
      </div>
    );
  }

  if (!fbUser) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-8 space-y-6">
          <div className="space-y-2">
            <div className="text-xs font-medium text-blue-700">Enterprise IT Governance</div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              IT Project Intelligence Copilot
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Sign in to access your permission-scoped Project Digital Brains, contract intelligence,
              meeting analysis, Smart Worklist, and citation-backed executive copilot.
            </p>
          </div>

          {authError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            className="w-full py-2.5 px-4 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors"
          >
            Sign in with Google
          </button>

          <div className="pt-4 border-t border-slate-200 text-xs text-slate-500 leading-relaxed">
            Access is enforced server-side before retrieval or model synthesis (Authorization First,
            Retrieval Second, LLM Third).
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Left Navigation Sidebar */}
      <aside className="w-64 shrink-0 bg-white border-r border-slate-200 flex flex-col justify-between">
        <div className="p-5 space-y-6">
          <div className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Project Intelligence
          </div>

          <nav className="space-y-1">
            <button
              type="button"
              onClick={() => setView('portfolio')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                view === 'portfolio'
                  ? 'bg-slate-100 text-slate-900'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <FolderKanban className="w-4 h-4 shrink-0" />
              Executive Portfolio
            </button>
            <button
              type="button"
              onClick={() => setView('architecture')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                view === 'architecture'
                  ? 'bg-slate-100 text-slate-900'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Layers className="w-4 h-4 shrink-0" />
              Stack &amp; ADRs
            </button>
          </nav>

          {projects.length > 0 && (
            <div className="pt-4 border-t border-slate-200 space-y-2">
              <div className="px-3 text-xs font-medium text-slate-500">Project Digital Brains</div>
              <div className="space-y-0.5 max-h-72 overflow-y-auto">
                {projects.map((p) => {
                  const active = view === 'project' && selectedProjectId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => loadProject360(p.id)}
                      className={`w-full text-left px-3 py-2 rounded-md text-xs transition-colors flex items-center justify-between gap-2 ${
                        active
                          ? 'bg-blue-50 text-blue-800 font-semibold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="truncate">{p.name}</span>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0">
                        {p.projectType === 'Internal' ? 'A' : 'B'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Account & RBAC/ABAC Role Context */}
        <div className="p-4 border-t border-slate-200 space-y-3">
          {profile && (
            <div className="space-y-1.5">
              <label
                htmlFor="rbac-role-select"
                className="flex items-center gap-1.5 text-xs font-medium text-slate-600"
              >
                <Shield className="w-3.5 h-3.5 text-slate-500" />
                Active Policy Role (RBAC/ABAC)
              </label>
              <select
                id="rbac-role-select"
                value={profile.role}
                onChange={(e) => handleRoleChange(e.target.value as UserProfile['role'])}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-700 focus:outline-none"
              >
                <option value="ProjectMember">Project Member</option>
                <option value="ProjectManager">Project Manager</option>
                <option value="DepartmentManager">Department Manager</option>
                <option value="Executive">Executive</option>
                <option value="SystemAdmin">System Admin</option>
              </select>
              <p className="text-[11px] text-slate-500 leading-snug">
                Switching role immediately re-filters Organization/System-scoped documents and RAG citations.
              </p>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-900 truncate">
                {profile?.displayName || fbUser.displayName || 'Signed-in User'}
              </div>
              <div className="text-[11px] text-slate-500 truncate">{fbUser.email}</div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100 shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Contextual Top Bar */}
        <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-8 shrink-0">
          <div className="flex items-center gap-2 text-sm text-slate-600 min-w-0 truncate">
            <button
              type="button"
              onClick={() => setView('portfolio')}
              className="hover:text-slate-900 whitespace-nowrap"
            >
              Portfolio
            </button>
            {view === 'project' && project360 && (
              <>
                <span aria-hidden="true">/</span>
                <span className="font-medium text-slate-900 truncate">
                  {project360.project.name}
                </span>
              </>
            )}
            {view === 'architecture' && (
              <>
                <span aria-hidden="true">/</span>
                <span className="font-medium text-slate-900 whitespace-nowrap">
                  Stack &amp; Architecture ADRs
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              New Project
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto space-y-6">
          {globalError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {globalError}
            </div>
          )}

          {/* VIEW 1: EXECUTIVE PORTFOLIO */}
          {view === 'portfolio' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="text-xs text-slate-500">Authorized Projects</div>
                  <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
                    {kpis.totalProjects}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="text-xs text-slate-500">Delayed / Blocked Actions</div>
                  <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-red-700">
                    {kpis.overdueOrDelayedActions}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="text-xs text-slate-500">Active Risks</div>
                  <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-700">
                    {kpis.openRisks}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="text-xs text-slate-500">Smart Worklist Queue</div>
                  <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
                    {kpis.openWorklistItems}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="text-xs text-slate-500">Near-Expiry Contracts</div>
                  <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-700">
                    {kpis.nearExpiryContracts}
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md w-fit">
                    {(['All', 'Internal', 'Outsourced'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTypeFilter(t)}
                        className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                          typeFilter === t
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {t === 'All'
                          ? 'All Projects'
                          : t === 'Internal'
                            ? 'Internal (Type A)'
                            : 'Outsourced (Type B)'}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-72">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter by name, code, or contractor..."
                      className="w-full rounded-md border border-slate-300 pl-9 pr-3 py-1.5 text-sm focus:border-blue-700 focus:outline-none"
                    />
                  </div>
                </div>

                {loadingPortfolio ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    Loading authorized portfolio...
                  </div>
                ) : filteredProjects.length === 0 ? (
                  <div className="p-12 text-center space-y-4">
                    <Briefcase className="w-8 h-8 text-slate-400 mx-auto" />
                    <div className="space-y-1">
                      <h2 className="text-base font-semibold text-slate-900">
                        No projects in your workspace yet
                      </h2>
                      <p className="text-sm text-slate-500 max-w-md mx-auto">
                        Create a Type A (Internal) or Type B (Outsourced) project, or load the
                        pre-built Agrino &amp; IAM enterprise demonstration fixtures to test
                        Authorization-First RAG immediately.
                      </p>
                    </div>
                    <div className="flex items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={handleSeedWorkspace}
                        disabled={seeding}
                        className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-md whitespace-nowrap"
                      >
                        <Sparkles className="w-4 h-4" />
                        {seeding ? 'Indexing Sample Projects...' : 'Load Sample Enterprise Workspace'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowNewModal(true)}
                        className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
                      >
                        Create Blank Project
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                          <th className="py-3 px-4">Project</th>
                          <th className="py-3 px-4">Type &amp; Scope</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Progress</th>
                          <th className="py-3 px-4 text-right">Docs</th>
                          <th className="py-3 px-4 text-right">Delayed Actions</th>
                          <th className="py-3 px-4 text-right">Risks / Worklist</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-sm">
                        {filteredProjects.map((p) => (
                          <tr
                            key={p.id}
                            onClick={() => loadProject360(p.id)}
                            className="cursor-pointer hover:bg-slate-50 transition-colors"
                          >
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-slate-900">{p.name}</div>
                              <div className="text-xs text-slate-500 font-mono">
                                {p.code} · {p.department}
                                {p.contractorName ? ` · ${p.contractorName}` : ''}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                              {p.projectType === 'Internal' ? 'Internal (A)' : 'Outsourced (B)'} ·{' '}
                              {p.accessScope}
                            </td>
                            <td className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap">
                              <span
                                className={
                                  p.status === 'AtRisk'
                                    ? 'text-red-700'
                                    : p.status === 'Active'
                                      ? 'text-emerald-700'
                                      : 'text-slate-600'
                                }
                              >
                                {p.status}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700">
                              {p.progressPct}%
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700">
                              {p.counts?.documents ?? 0}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-red-700">
                              {p.counts?.delayedActions ?? 0}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700">
                              {p.counts?.risks ?? 0} / {p.counts?.openWorklist ?? 0}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* VIEW 2: PROJECT 360 WORKSPACE */}
          {view === 'project' && (
            <>
              {loadingProject && !project360 ? (
                <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-sm text-slate-500">
                  Loading Project 360 Digital Brain...
                </div>
              ) : project360 ? (
                <ProjectWorkspace
                  data={project360}
                  onRefresh={async () => {
                    await Promise.all([loadProject360(project360.project.id), loadPortfolio()]);
                  }}
                />
              ) : null}
            </>
          )}

          {/* VIEW 3: STACK & ARCHITECTURE BLUEPRINT */}
          {view === 'architecture' && (
            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
              <div className="pb-4 border-b border-slate-200">
                <h1 className="text-xl font-bold text-slate-900">
                  Implemented Stack &amp; ADR Mapping
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Repository structure aligned with the Enterprise IT Project Intelligence Copilot
                  specification (SUB-01 through SUB-13, ADR-001 through ADR-010).
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                      <th className="py-2.5 px-4">Layer</th>
                      <th className="py-2.5 px-4">Technology</th>
                      <th className="py-2.5 px-4">Responsibility</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    <tr>
                      <td className="py-3 px-4 font-medium text-slate-900">UI Client (ADR-003)</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">
                        React 19 · TypeScript · Tailwind CSS
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        Executive Portfolio, Project 360, Knowledge Graph, Copilot RAG Chat, Smart
                        Worklist, Reports &amp; Presentations.
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-medium text-slate-900">
                        SQL &amp; Vector Store (ADR-001 / ADR-005)
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">
                        PostgreSQL + pgvector (768d) · Drizzle ORM
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        Relational system of record across 13 tables with cosine-distance vector
                        retrieval constrained strictly to pre-authorized document IDs.
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-medium text-slate-900">
                        Embedding &amp; LLM Models
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">
                        gemini-embedding-2 (768d) · gemini-4-hydrogen
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        Multilingual English/Persian semantic indexing, grounded RAG Q&amp;A with
                        revalidated citations, and structured report synthesis.
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-medium text-slate-900">
                        Backend &amp; LLM Runtime (ADR-002)
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">
                        ASP.NET Core 8 (src/dotnet-api/) + Preview Gateway (server.ts)
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        Enforces Authorization First (RBAC/ABAC), REST /api/v1/* contracts, audit
                        logging, and LLM orchestration.
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-medium text-slate-900">
                        Python LLM Tools (ADR-004)
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">
                        Python 3.11 (src/ai/llm_tools.py &amp; FastAPI app.py)
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        SHA-256 deduplication (ADR-010), overlapping chunking, meeting decision &amp;
                        action extraction, contradiction/risk detection, and Knowledge Graph
                        generation.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {showNewModal && (
        <NewProjectModal
          defaultDepartment={profile?.department || 'Enterprise IT'}
          onClose={() => setShowNewModal(false)}
          onCreated={async (created) => {
            setShowNewModal(false);
            await loadPortfolio();
            await loadProject360(created.id);
          }}
        />
      )}
    </div>
  );
}
