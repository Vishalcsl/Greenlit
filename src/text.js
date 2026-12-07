// The plain-text versions of a guide: Markdown, the coding-agent brief, and messages to the provider.
import { DIFFICULTY, OWNERS, MILESTONES, KINDS, formatMinutes, formatDays } from './guide.js';
import { pathFor, versus, isoDay, TRADE_OFF } from '../public/forecast.js';
import { date, plural } from './html.js';

export function provenance(g) {
  if (g.source === 'library') return `Library guide. Researched with an AI agent, then every quote and test re-run by script on ${date(g.probes[0].checkedAt)}.`;
  if (g.meta.mode === 'scout') return `Collected automatically on ${date(g.createdAt)} from ${plural(g.meta.pagesRead, 'page')}. No AI judgement was applied.`;
  const fixes = [
    g.meta.corrected ? `${plural(g.meta.corrected, 'quote')} failed the first check and went back for correction` : '',
    g.meta.dropped ? `${plural(g.meta.dropped, 'quote')} could not be confirmed and ${g.meta.dropped === 1 ? 'was' : 'were'} removed` : '',
  ].filter(Boolean).join('; ');
  return `Written by an agent on ${date(g.createdAt)} in about ${Math.max(1, Math.round(g.meta.seconds / 60))} min after opening ${plural(g.meta.pagesRead, 'page')}. Quotes checked by code, not reviewed by a person.${fixes ? ` ${fixes}.` : ''}`;
}

export function providerEmail(g) {
  return `Subject: Questions before we submit our OAuth app

Hello ${g.name} developer team,

We are building [your product], an AI agent that lets users connect their own ${g.name} account through OAuth. We expect to request these scopes: [scopes].

Before we apply, could you confirm:

${(g.unknowns.length ? g.unknowns : [{ question: 'Do we need your approval before people outside our own account can connect, and how long does it take?' }]).map((u, i) => `${i + 1}. ${u.question}`).join('\n')}

Our app name is [app name] and our client ID is [client ID].

Thank you,
[Name, role, company]`;
}

export const followUp = (g) => `Subject: Status of our app review

Hello ${g.name} review team,

We submitted [app name] (client ID [client ID]) on [date]. Could you tell us which stage it is in, and whether you need anything from us?

Thank you,
[Name, company]`;

export const stepPrompt = (g, s, url) => `We are setting up a ${g.name} OAuth app. Do this one step in this repository: ${s.title}.

${s.detail}${s.url ? `\nDocs: ${s.url}` : ''}
Full guide with sources: ${url}.md

Read the client ID and secret from environment variables. Never ask me to paste a secret here or commit one. If it needs a ${g.name} login, stop and tell me exactly what to enter. If something does not match the docs, tell me what you saw.`;

export function agentBrief(g, url, path) {
  const steps = pathFor(g, path).steps.map((i) => g.steps[i]);
  const option = g.decision?.options[path];
  const by = (o) => steps.filter((s) => s.owner === o).map((s) => `- ${s.title}. ${s.detail}${s.url ? ` (${s.url})` : ''}`).join('\n');
  return `Help me get a ${g.name} OAuth app ready for users. The full guide with sources is at ${url}.md
${option ? `\n${g.decision.question} ${option.label}. ${option.effect}\n` : ''}
Do these yourself, in this repository:
${by('agent') || '- Nothing yet. Help me prepare for the steps below.'}

Stop and hand these back to me, telling me exactly what to enter:
${by('you') || '- None'}
${g.gotchas.length ? `\nDesign around these:\n${g.gotchas.map((x) => `- ${x.title}. ${x.detail}`).join('\n')}\n` : ''}
Rules: read the client ID and secret from environment variables. Never ask me to paste a secret into this chat or commit one. If something does not match the guide, stop and tell me what you saw.`;
}

export function toMarkdown(g, { url, managed }) {
  const cite = (x) => ` _(${x.kinds.map((k) => KINDS[k]).join(', ')}${x.evidence.length ? `: ${x.evidence.join(', ')}` : ''})_`;
  const bullets = (title, items, f) => (items.length ? `\n## ${title}\n\n${items.map((x, i) => `- ${f(x, i)}`).join('\n')}\n` : '');
  const planLine = (i) => {
    const { stages, steps } = pathFor(g, i);
    const skipped = g.steps.map((_, n) => n + 1).filter((n) => !steps.includes(n - 1));
    const times = stages.filter((m) => m.reached).map((m) => `${MILESTONES[m.id].title}: ${formatMinutes(m.handsOnMinutes)} work, wait ${formatDays(m.waitDays).toLowerCase()}`).join('; ');
    return `${times}.${skipped.length ? ` Skip steps ${skipped.join(', ')}.` : ''}`;
  };
  const out = [`# ${g.name}: OAuth app setup and approval\n\n${g.verdict}\n\nSource: ${url}  \n${provenance(g)}\n`];
  if (g.outcome === 'oauth') {
    const rows = g.milestones.map((m) => `| ${MILESTONES[m.id].title} | ${formatMinutes(m.handsOnMinutes)} | ${formatDays(m.waitDays)} | ${m.note.replace(/\|/g, '/')}${cite(m)} |`);
    out.push(`\n**Difficulty:** ${DIFFICULTY[g.difficulty].label}\n\n| Milestone | Your work (estimate) | Waiting | Notes |\n|---|---|---|---|\n${rows.join('\n')}\n`);
    if (managed?.ready) {
      out.push(bullets('Composio’s ready-made app or your own', g.decision?.options ?? [null], (o, i) => {
        const v = versus(g, i, isoDay(Date.now()), isoDay(Date.now()), managed.paths?.[i]);
        return `${o ? `**${o.label}:** ` : ''}${v.title}. ${v.note}`;
      }));
      out.push(`\n${TRADE_OFF} ${managed.url}\n`);
    }
  }
  if (g.decision) out.push(bullets(`The choice that changes your timeline: ${g.decision.question}`, g.decision.options, (o, i) => `**${o.label}:** ${o.effect}${cite(o)} ${planLine(i)}`));
  out.push(bullets('Have this ready', g.requirements, (x) => x.text + cite(x)));
  if (g.steps.length) out.push(`\n## What to do\n\n${g.steps.map((s, i) => `${i + 1}. [ ] **${s.title}** (${OWNERS[s.owner]}; to reach: ${MILESTONES[s.milestone].title.toLowerCase()})  \n   ${s.detail}${s.url ? ` ${s.url}` : ''}${cite(s)}`).join('\n')}\n`);
  out.push(bullets('What will catch you out', g.gotchas, (x) => `**${x.title}.** ${x.detail}${cite(x)}`));
  out.push(bullets('If you get stuck', g.blockers, (x) => `**${x.symptom}:** ${x.action}${cite(x)}`));
  out.push(bullets('What the docs say', g.findings ?? [], (f) => `**${f.topic}:** "${f.quote}" (${f.url})`));
  out.push(bullets('What we could not confirm', g.unknowns, (u) => `**${u.question}** ${u.why}`));
  if (g.support) out.push(`\n## Who to ask\n\n${g.support.team}: ${[g.support.email, g.support.url].filter(Boolean).join(' or ')}. ${g.support.note}${cite(g.support)}\n`);
  out.push(bullets('Tests we ran', g.probes, (p) => `**${p.id}** ${p.target}: ${p.result}${p.ok ? '' : ' (inconclusive)'}`));
  out.push(bullets('Sources', g.evidence, (e) => `**${e.id}** "${e.quote}" (${e.url}, checked ${date(e.checkedAt)})`));
  return out.join('');
}
