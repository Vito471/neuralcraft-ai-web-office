# Where to find customers (besides Craigslist)

Tested 2026-12-18 from this PC. "Office reads" = the office can open the public search page itself. "Owner" = needs your login or blocks bots: you browse it and paste the posts into the office, which judges, scores and drafts replies.
Rules everywhere: the office never posts, bids, applies or messages. On marketplaces (Upwork, Freelancer, PeoplePerHour) YOU apply, by hand, under their rules.

## People asking for a website (warm, best)
| Source | Regions | Who searches | How |
|---|---|---|---|
| Craigslist gigs (computer + creative) | USA, Canada, UK, Australia, EU cities | Office reads | `https://<city>.craigslist.org/search/cpg?query=website` |
| Gumtree UK | UK | Owner (results are almost all designers advertising; few real requests) | `https://www.gumtree.com/search?search_category=all&q=website+designer+wanted` |
| Kijiji | Canada | Owner (its "wanted" search doesn't work for the office) | `https://www.kijiji.ca/b-canada/website/k0l0` (filter "wanted") |
| PeoplePerHour | UK, Europe | **Automatic in Find leads**, owner applies | `https://www.peopleperhour.com/freelance-jobs?q=website` |
| Freelancer.com | Worldwide | **Automatic in Find leads**, owner bids | `https://www.freelancer.com/jobs/website-design` |
| Upwork | Worldwide | Owner (login) | Search "small business website", "WordPress redesign"; paste the job text |
| Reddit r/forhire, r/slavelabour, r/smallbusiness, r/hiring | Worldwide | Owner (blocks the office) | Look for [Hiring] posts; paste them |
| LinkedIn posts | Worldwide | Owner (login) | Search posts: "looking for a web designer", "need a new website" |
| Facebook groups (local business / small business owners) | Worldwide, incl. diaspora communities | Owner (login) | Join, read "recommend a web designer" threads; reply only where the group allows |
| Gumtree Australia, Locanto, Guru | AU, UK, worldwide | Owner (block the office) | Browse and paste |
| Bark.com, Thumbtack | UK, US | Owner only | They charge for leads; the office never buys or pays |

## Businesses that need a better site (cold, slower)
- Google Maps / Yelp / Yell / Gelbe Seiten listings in a target town with no website or a broken one. The office can check a site you paste (open it, judge mobile, speed, age).
- Diaspora businesses (restaurants, barbers, builders abroad that share a language you speak): you can write in their language.
- Cold email: one personal message to an address the business published, clear "reply 'no' and I won't write again", never bought lists. The legal-compliance-checker reviews it; some countries (e.g. Canada, EU sole traders) need extra care.

## Office search tools (free mode)
- DuckDuckGo blocks the free search with a robot check; Bing answers bots with unrelated results. Search now drops unrelated results, so "No results" is honest. In Claude mode, WebSearch works.
- Best free path: open the sources' own search pages above with `node office/app/tools/fetch.js "<url>" --links`.
