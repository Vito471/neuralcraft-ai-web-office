// Free web search for the office agents (no API key, no cost).
//   node office/app/tools/search.js "dentists Dublin no website" [count]
const { search } = require('./web');
const q = process.argv[2];
const n = Math.min(Number(process.argv[3]) || 10, 25);
if (!q) { console.log('Usage: node office/app/tools/search.js "query" [count]'); process.exit(1); }
search(q, n).then((res) => {
  if (!res.length) return console.log('No results.');
  res.forEach((r, i) => console.log(`${i + 1}. ${r.title}\n   ${r.url}\n   ${r.snippet}\n`));
});
