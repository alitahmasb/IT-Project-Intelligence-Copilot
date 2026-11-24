import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type { AccessScope, ProjectSummary, ProjectType } from '../types/api.ts';

interface Props {
  defaultDepartment: string;
  onClose: () => void;
  onCreated: (project: ProjectSummary) => void;
}

export function NewProjectModal({ defaultDepartment, onClose, onCreated }: Props) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [projectType, setProjectType] = useState<ProjectType>('Outsourced');
  const [accessScope, setAccessScope] = useState<AccessScope>('Project');
  const [department, setDepartment] = useState(defaultDepartment || 'Enterprise IT');
  const [sponsor, setSponsor] = useState('');
  const [description, setDescription] = useState('');
  const [jiraKeys, setJiraKeys] = useState('');
  const [internalBudget, setInternalBudget] = useState('');
  const [contractorName, setContractorName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const created = await apiRequest<ProjectSummary>('/api/v1/projects', {
        method: 'POST',
        body: JSON.stringify({
          code,
          name,
          projectType,
          accessScope,
          department,
          sponsor,
          description,
          jiraKeys,
          internalBudget,
          contractorName,
        }),
      });
      onCreated(created);
    } catch (err: any) {
      setError(err.message || 'Unable to create project.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-xl rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Register New Project</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Choose Type A (Internal) or Type B (Outsourced) to initialize an independent Digital Brain.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Project Code</label>
              <input
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="PRJ-ERP-03"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Project Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Core Telemetry Gateway"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Project Type</label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
                <button
                  type="button"
                  onClick={() => setProjectType('Internal')}
                  className={`py-1.5 px-2 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    projectType === 'Internal'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Internal (Type A)
                </button>
                <button
                  type="button"
                  onClick={() => setProjectType('Outsourced')}
                  className={`py-1.5 px-2 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    projectType === 'Outsourced'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Outsourced (Type B)
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Access Scope</label>
              <select
                value={accessScope}
                onChange={(e) => setAccessScope(e.target.value as AccessScope)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              >
                <option value="Personal">Personal (Creator only)</option>
                <option value="Project">Project (Project members)</option>
                <option value="Department">Department (Department managers)</option>
                <option value="Organization">Organization (Senior managers)</option>
                <option value="System">System (Administrators)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
              <input
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Executive Sponsor</label>
              <input
                value={sponsor}
                onChange={(e) => setSponsor(e.target.value)}
                placeholder="CIO / VP Engineering"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>

          {projectType === 'Internal' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Jira Project Keys (Type A)
                </label>
                <input
                  value={jiraKeys}
                  onChange={(e) => setJiraKeys(e.target.value)}
                  placeholder="CORE-PLAT, SEC-API"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Internal Budget (No Contract Required)
                </label>
                <input
                  value={internalBudget}
                  onChange={(e) => setInternalBudget(e.target.value)}
                  placeholder="$140,000 FY26 CapEx"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Primary Contractor (Type B)
              </label>
              <input
                value={contractorName}
                onChange={(e) => setContractorName(e.target.value)}
                placeholder="External Delivery Vendor Ltd."
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Summary</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Scope, strategic objectives, and delivery milestones..."
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 rounded-md hover:bg-slate-100 whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
            >
              {submitting ? 'Creating...' : 'Create Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
