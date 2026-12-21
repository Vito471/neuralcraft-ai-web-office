// Claude Code hook: turns every agent action and hand-off into one line in
// office/app/data/events.jsonl, which the Office app shows live.
// It must never block or fail Claude, so every error is swallowed.
const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, 'data');
const FILE = path.join(DATA, 'events.jsonl');
const MAX = 4000;

const cut = (s, n = MAX) => {
  if (s == null) return '';
  s = typeof s === 'string' ? s : JSON.stringify(s);
  return s.length > n ? s.slice(0, n) + '…' : s;
};
const base = (p) => (p ? String(p).split(/[\\/]/).slice(-2).join('/') : '');

// Short, human description of a tool call.
function describe(tool, i = {}) {
  switch (tool) {
    case 'Read': return `Reading ${base(i.file_path)}`;
    case 'Write': return `Writing ${base(i.file_path)}`;
    case 'Edit': case 'MultiEdit': return `Editing ${base(i.file_path)}`;
    case 'Glob': return `Looking for files ${i.pattern || ''}`;
    case 'Grep': return `Searching files for "${cut(i.pattern, 60)}"`;
    case 'WebSearch': return `Web search: ${cut(i.query, 120)}`;
    case 'WebFetch': return `Opening ${cut(i.url, 120)}`;
    case 'Bash': case 'PowerShell': return i.description ? cut(i.description, 140) : `Running ${cut(i.command, 100)}`;
    case 'Skill': return `Using skill ${i.skill || ''}`;
    case 'TodoWrite': return 'Updating to-do list';
    default:
      if (tool.startsWith('mcp__Claude_Browser__') || tool.startsWith('mcp__claude-in-chrome__')) {
        const a = tool.split('__').pop();
        return `Browser: ${a}${i.url ? ' ' + cut(i.url, 100) : ''}${i.action ? ' ' + i.action : ''}`;
      }
      if (tool.startsWith('mcp__')) return `Using ${tool.split('__').slice(1).join(' › ')}`;
      return `Using ${tool}`;
  }
}

// Text of a synchronous Agent tool result.
function replyText(r) {
  if (!r) return '';
  if (typeof r === 'string') return r;
  if (Array.isArray(r.content)) return r.content.map((c) => c.text || '').join('\n');
  if (typeof r.content === 'string') return r.content;
  return '';
}

const SKIP = /^(mcp__ccd_|ToolSearch$|TaskCreate$|TaskUpdate$|TaskList$|TaskGet$)/;

function toEvent(h) {
  const who = h.agent_type || 'office-manager';
  const common = { t: new Date().toISOString(), sid: (h.session_id || '').slice(0, 8), aid: h.agent_id || null };
  const ev = h.hook_event_name;
  const tool = h.tool_name || '';
  const inp = h.tool_input || {};

  if (ev === 'SessionStart') return { ...common, ev: 'session', agent: 'office-manager', text: 'Office manager is in' };
  if (ev === 'UserPromptSubmit') {
    const p = String(h.prompt || '').trim();
    if (!p || p.startsWith('<')) return null; // system notices, not the owner typing
    return { ...common, ev: 'msg', from: 'owner', to: 'office-manager', text: cut(p) };
  }
  if (ev === 'Stop') return { ...common, ev: 'idle', agent: 'office-manager', text: cut(h.last_assistant_message || '') };
  if (ev === 'SubagentStart') return { ...common, ev: 'start', agent: who };
  if (ev === 'SubagentStop') {
    if (String(h.stop_hook_active) === 'true' || !h.agent_type) return null; // no type = Claude's own housekeeping
    let text = h.last_assistant_message || '';
    const m = /^SubagentHandback\(\{message:\s*"([\s\S]*)"\}\)$/.exec(text);
    if (m) text = m[1];
    return { ...common, ev: 'done', agent: who, text: cut(text) };
  }

  if (ev === 'PreToolUse') {
    if (tool === 'Agent' || tool === 'Task') {
      let prompt = String(inp.prompt || '');
      let from = who;
      const fm = /^\s*FROM\s+([a-z0-9-]+)\s*:\s*/i.exec(prompt);
      if (fm) { from = fm[1].toLowerCase(); prompt = prompt.slice(fm[0].length); }
      return { ...common, ev: 'msg', from, via: who, to: inp.subagent_type || 'general-purpose', title: cut(inp.description, 120), text: cut(prompt), tid: h.tool_use_id };
    }
    if (tool === 'SendMessage') return { ...common, ev: 'msg', from: who, to: cut(inp.to, 60), text: cut(inp.message || inp.summary) };
    if (tool === 'SubagentHandback') return { ...common, ev: 'reply', from: who, to: 'office-manager', text: cut(inp.message) };
    if (SKIP.test(tool)) return null;
    return { ...common, ev: 'tool', agent: who, tool, text: describe(tool, inp) };
  }

  if (ev === 'PostToolUse' && (tool === 'Agent' || tool === 'Task')) {
    const text = replyText(h.tool_response);
    if (!text || /^\s*(This agent's report was delivered|Async agent launched)/.test(text)) return null; // the real report arrives separately
    return { ...common, ev: 'reply', from: inp.subagent_type || 'general-purpose', to: who, text: cut(text), tid: h.tool_use_id };
  }
  return null;
}

let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  try {
    const e = toEvent(JSON.parse(raw));
    if (e) {
      fs.mkdirSync(DATA, { recursive: true });
      try { if (fs.statSync(FILE).size > 20e6) fs.renameSync(FILE, path.join(DATA, `events-${Date.now()}.jsonl`)); } catch {}
      fs.appendFileSync(FILE, JSON.stringify(e) + '\n');
    }
  } catch {}
  process.exit(0);
});
