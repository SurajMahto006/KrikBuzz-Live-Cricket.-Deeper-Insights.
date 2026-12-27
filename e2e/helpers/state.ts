import fs from 'node:fs';
import path from 'node:path';

export interface E2eRunState {
  runId: string;
  liveMatchId: string;
  simMatchId: string;
  fanUser: {
    id: string;
    name: string;
    email: string;
    password: string;
  };
  adminUser: {
    id: string;
    name: string;
    email: string;
    password: string;
  };
  seededUserIds: string[];
  emailPrefix: string;
  apiURL: string;
  baseURL: string;
}

export const ARTIFACTS_DIR = path.resolve(process.cwd(), 'e2e', 'artifacts');
export const SCREENSHOTS_DIR = path.join(ARTIFACTS_DIR, 'screenshots');
export const STATE_FILE = path.join(ARTIFACTS_DIR, 'run-state.json');

export function writeRunState(state: E2eRunState): void {
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

export function readRunState(): E2eRunState {
  const raw = fs.readFileSync(STATE_FILE, 'utf8');
  return JSON.parse(raw) as E2eRunState;
}

export function clearRunState(): void {
  if (fs.existsSync(STATE_FILE)) {
    fs.rmSync(STATE_FILE, { force: true });
  }
}

