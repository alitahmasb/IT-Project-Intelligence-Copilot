import { execFile } from 'node:child_process';
import path from 'node:path';

const SCRIPT_PATH = path.resolve(process.cwd(), 'src/ai/llm_tools.py');

export interface HashAndChunkResult {
  sha256Hash: string;
  byteSize: number;
  classification: string;
  tags: string;
  chunks: Array<{ chunkIndex: number; content: string; charCount: number }>;
}

export interface MeetingAnalysisResult {
  summary: string;
  decisions: string[];
  candidateActions: Array<{ title: string; ownerName: string; dueDate: string }>;
  candidateRisks: Array<{
    title: string;
    category: string;
    severity: string;
    description: string;
  }>;
  worklistItems: Array<{ reason: string; summary: string }>;
}

export interface ContradictionRiskResult {
  candidateRisks: Array<{
    title: string;
    category: string;
    severity: string;
    description: string;
    sourceReference: string;
  }>;
  worklistItems: Array<{
    reason: string;
    sourceEntityType: string;
    sourceEntityId: number | null;
    summary: string;
  }>;
  analyzedAt: string;
}

export interface KnowledgeGraphResult {
  nodes: Array<{ id: string; type: string; label: string; meta: string }>;
  edges: Array<{ from: string; to: string; relation: string }>;
}

/**
 * Safely invokes the Python 3.11 LLM Tools CLI (src/ai/llm_tools.py) using
 * execFile without a shell and passes structured JSON over stdin/stdout.
 */
export function runPythonTool<T>(
  command:
    | 'hash_and_chunk'
    | 'analyze_meeting'
    | 'detect_contradictions_and_risks'
    | 'build_knowledge_graph',
  payload: Record<string, unknown>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      'python3',
      [SCRIPT_PATH, command],
      { timeout: 15000, maxBuffer: 4 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          console.error(`Python LLM tool (${command}) failed:`, stderr || error.message);
          reject(new Error(`Python LLM tool (${command}) execution failed.`));
          return;
        }
        try {
          const parsed = JSON.parse(stdout) as T;
          resolve(parsed);
        } catch (parseErr) {
          console.error(`Failed to parse Python tool output (${command}):`, parseErr);
          reject(new Error(`Invalid JSON output from Python tool (${command}).`));
        }
      }
    );

    if (child.stdin) {
      child.stdin.write(JSON.stringify(payload));
      child.stdin.end();
    }
  });
}
