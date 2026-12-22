// Run one office job from the command line or Windows Task Scheduler, on the brain chosen in the app.
//   node office/app/run-job.js find-leads
//   node office/app/run-job.js "/qualify all"
// Everything it does shows up in the Office app (live if the app is open, in the history otherwise).
const J = require('./jobs');

(async () => {
  const arg = process.argv.slice(2).join(' ').trim() || 'daily';
  const settings = J.getSettings();
  const text = arg === 'daily' && settings.brain === 'local' ? 'DAILY' : arg === 'daily'
    ? '/find-leads\n\nWhen that is done, run /qualify all for the new leads. Never contact anyone.'
    : J.jobText(arg.startsWith('/') || arg.includes(' ') ? { prompt: arg } : { preset: arg });
  if (!text) { console.log('Unknown job: ' + arg); process.exit(1); }
  if (settings.brain === 'local' && !/^\/(test-site|security|live-check)\s/.test(text)) { // those three are code only: no AI needed
    const o = await J.ollamaStatus();
    if (!o.running) { J.appendEvent({ ev: 'job', state: 'failed', job: 'daily', text: 'Daily job skipped: Ollama is not running.' }); console.log('Ollama is not running.'); process.exit(1); }
  }
  console.log(`Running "${text.split('\n')[0]}" on ${settings.brain === 'local' ? 'free local model ' + settings.localModel : 'Claude plan'}…`);
  const job = await J.runJob(text, { settings, chat: false });
  console.log((job.result && job.result.text) || 'Done.');
})();
