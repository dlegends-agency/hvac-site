# Competitor sitemap snapshots

Taken 2026-12-30 from each site's robots.txt Sitemap line (or /sitemap.xml), expanding up to 40 child sitemaps. One URL per line, sorted. Large ones are gzipped (`zcat`). "Ranks for" means it came up in our web search tool (files/research/tools/search.sh, parallel/keenable backends) for that query on 2026-12-30, not a verified Google position. Next weekly run: fetch again the same way and `diff` against these to see what they published.

| Site | Why it's here | URLs |
|---|---|---|
| besthvaccompanies.com | Ranks for "hvac contractor houston", "find hvac contractor texas", "best ac repair san antonio", "hvac contractor dallas" | 11,275 |
| americanmechanical.com | Ranks for "hvac contractor houston", "find hvac contractor texas", "hvac contractor directory texas" (twice); TDLR license lookup | 76,853 (gz) |
| hvacfind.com | Ranks for "find hvac contractor texas", "hvac contractor directory texas", "hvac contractor dallas" | 3,674 |
| thehvacbrief.com | Ranks for "hvac contractor houston", "hvac contractor dallas"; "best HVAC companies <city>" for all 4 of our cities | 798 |
| contractorsranked.com | Ranks for "hvac contractor houston", "hvac contractor dallas" | 44,570 (gz) |
| ac-repair-near-me.us | Ranks for "hvac contractor houston", "hvac contractor dallas" | 1,562 |
| texashvacauthority.com | Ranks next to us for the brand query "texas hvac network" | 8 |

Not snapshotted (too big to be useful, and not Texas-specific): Angi/HomeAdvisor, Thumbtack, Yelp, Google Local Services Ads. They're the marketplaces contractors compare us against (see ../context.md).
