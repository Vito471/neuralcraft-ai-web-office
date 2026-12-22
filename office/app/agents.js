// Ask one office agent to do one small task on the free local model (Ollama), and show it in the Office app.
// The agent's personality and skills come from its file in .claude/agents/<id>.md, so improving that
// file improves the agent. Office rules from office/agent-rules.md are added to every call.
// Training (office/training/): lessons/<id>.md are extra rules learned from mistakes, and
// examples/<id>.json are worked examples (question + right answer) shown before each new question.
const fs = require('fs');
const path = require('path');
const J = require('./jobs');
const { fill, loadJSON } = require('./owner');

const OLLAMA = 'http://127.0.0.1:11434';
const AGENTS = path.join(J.ROOT, '.claude', 'agents');
const RULES = path.join(J.ROOT, 'office', 'agent-rules.md');
const TRAIN = path.join(J.ROOT, 'office', 'training');
const readOr = (f, d) => { try { return fs.readFileSync(f, 'utf8'); } catch { return d; } };
function lessons(id) { return fill(readOr(path.join(TRAIN, 'lessons', id + '.md'), '')).trim(); }
function examples(id) { return loadJSON(path.join(TRAIN, 'examples', id + '.json'), []); }

function agentPrompt(id) {
  let body = '';
  try { body = fs.readFileSync(path.join(AGENTS, id + '.md'), 'utf8').replace(/^---[\s\S]*?---\s*/, ''); } catch {}
  if (body.length > 9000) body = body.slice(0, 9000) + '\n…';
  let rules = '';
  try { rules = fs.readFileSync(RULES, 'utf8'); } catch {}
  const l = lessons(id);
  return `${fill(body)}\n\n---\n${fill(rules)}${l ? `\n\n## Lessons from your training (follow these closely)\n${l}` : ''}`.trim();
}

let ctx = { job: null, sid: 'local' };
function setContext(c) { ctx = { ...ctx, ...c }; }
const ev = (e) => J.appendEvent({ sid: ctx.sid, job: ctx.job, ...e });

// Show a mechanical step (search, reading a page, saving) on an agent's desk.
function step(agent, text) { ev({ ev: 'tool', agent, text }); }
function reply(from, to, text) { ev({ ev: 'reply', from, to, text: String(text).slice(0, 3000) }); }

// from: who hands the work over · to: the agent doing it · title: short label · task: the instructions
// schema: optional JSON schema; when given, the reply is parsed and returned as an object.
async function ask({ from = 'office-manager', to, title, task, schema, show = true, quiet = false, temperature = 0.2, useTraining = true }) {
  const settings = J.getSettings();
  if (show) ev({ ev: 'msg', from, to, title, text: task.length > 1500 ? task.slice(0, 1500) + '…' : task });
  ev({ ev: 'start', agent: to });
  const body = {
    model: settings.localModel,
    stream: false,
    think: false,
    options: { temperature, seed: 7 },
    messages: [
      { role: 'system', content: useTraining ? agentPrompt(to) : agentPrompt(to).replace(/\n\n## Lessons from your training[\s\S]*$/, '') },
      ...(useTraining ? examples(to) : []).flatMap((x) => [{ role: 'user', content: x.task }, { role: 'assistant', content: typeof x.answer === 'string' ? x.answer : JSON.stringify(x.answer) }]),
      { role: 'user', content: task },
    ],
  };
  if (schema) body.format = schema;
  let text = '';
  try {
    const r = await fetch(OLLAMA + '/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(300000) });
    const j = await r.json();
    text = (j.message && j.message.content) || j.error || '';
  } catch (e) { text = 'Error: ' + e.message; }
  let out = text;
  if (schema) { try { out = JSON.parse(text); } catch { out = null; } }
  const shown = schema && out ? Object.entries(out).map(([k, v]) => `**${k}:** ${Array.isArray(v) ? v.map((x) => (x && typeof x === 'object' ? Object.values(x).join(': ') : x)).join('; ') : v}`).join('\n') : text;
  ev({ ev: 'done', agent: to, text: '' });
  if (!quiet) ev({ ev: 'reply', from: to, to: from, text: String(shown).slice(0, 3000) });
  return out;
}

module.exports = { ask, step, reply, setContext, examples, lessons, TRAIN };
