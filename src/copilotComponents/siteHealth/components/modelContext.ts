import type { INormalizedProps, ISiteReport } from '../models/types';
import { byScore, siteIssues } from '../checks/scoring';
import { format } from '../services/format';
import type { IStrings } from './ISiteHealthProps';
import { checkName, resultText, scopeLabel, statusLabel } from './labels';

/** The model context limit is 10 KB; stay well under it. */
const MAX_LENGTH: number = 8000;

/**
 * Plain text for Copilot describing what is on screen: each site with its
 * score and issues (worst first) and the evidence numbers, so the user can ask
 * "why is Marketing at risk?" or "fix the first one".
 */
export function describeReports(props: INormalizedProps, reports: ISiteReport[], s: IStrings, locale: string = 'en-US'): string {
  const lines: string[] = [format(s.ModelContextHeader, scopeLabel(props, s), reports.length)];
  const sorted: ISiteReport[] = [...reports].sort(byScore);
  sorted.forEach((r, i) => {
    const score: string = r.score === undefined ? '—' : String(r.score);
    lines.push(`${i + 1}. ${r.site.title} — ${score}/100 (${statusLabel(r.status, s)}) — ${r.site.webUrl}`);
    for (const issue of siteIssues(r)) {
      const files: string = issue.items
        .filter((it) => it.webUrl.startsWith('http'))
        .slice(0, 3)
        .map((it) => it.name)
        .join(', ');
      lines.push(`   - ${checkName(issue.check, s)}: ${resultText(issue, s, locale)}${files ? ` [${files}]` : ''}`);
    }
  });
  lines.push(s.ModelContextFooter);
  let text: string = lines.join('\n');
  if (text.length > MAX_LENGTH) {
    text = text.slice(0, MAX_LENGTH - 2) + '\n…';
  }
  return text;
}
