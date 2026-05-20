import path from 'path';
import os from 'os';

const claudeHome = process.env.CLAUDE_HOME || path.join(os.homedir(), '.claude');

export const CLAUDE_HOME = claudeHome;
export const HISTORY_PATH = path.join(claudeHome, 'history.jsonl');
export const SESSIONS_DIR = path.join(claudeHome, 'sessions');
export const PROJECTS_DIR = path.join(claudeHome, 'projects');
export const FAVORITES_PATH = path.join(claudeHome, 'dashboard-favorites.json');
