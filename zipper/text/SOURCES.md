# Sources of texts.json and waits.json

**Since 2026-12-26T14:22Z (r5).** Every sentence that ages was taken out of texts.json: `now` and `long` of the works, `now` of the machines, `waits`, the tokens. What stands at a moment is said by zip/src/12-say.js from the record alone. The sections "works", "waits", "hosts" and the numbers named below are the sources of the r4 text; what is left of them are titles, purposes, steps, terms and dated cases.
- New works (title and one sentence): edu-math-theory-corpus, ont-storage-dataplane-redesign, phone-contacts-organize: `ap intent <key>` of 14:1xZ, titles and states only.
- waits.json, read 14:16Z: `ont get question <id>` for the eight waits of record.json (14:07:58Z), `ont get decision` for the four q-cap-*, `gh pr view` for academy-platform #348, lifecycle-platform #1014 and #1167, studio #4. The answers are sentences offered for copying; none of them is a word of the owner.
- Repair 1, read 2026-12-26T15:25:32Z for the record of 15:21:53Z: the nine questions (`ont_search question state=open`), the decisions dec-fourth-review-1146-20261226 and lead2-review-cap-1167-20261226, `gh pr view` for lifecycle-platform #1146, #1167, #1014, academy-platform #348, studio #4. The verdict and times of the fourth reviews of #1146 and #1167 are the events of record.json (round 4). palantir-road: `ap status palantir-road` (outcome). `group` joins the questions of one kind, `mark` is the number of the change, `holds` says what waits although no work stands still (from the default answer of the question). The number of session records with key-like texts was taken out: the machine counts warnings, not records.
- `node check.mjs` compares both files with the record; a wait or a work without a text is only noted, because the page says so by itself.

---

R = /tmp/claude-0/s/734043417363/scratchpad/r4/data/record.json, F = FACTS.md, C = cases.json, D = decisions.json beside it. W = /root/workspace/work. PR n = gh pr view n -R park-kyungchan/lifecycle-platform (title, body, files), read 23:10Z. N = W/ws-observatory-3d/research/r3/notes-raw.json (notes of the intents, up to 13:54Z; older than R).
Form: brackets and the Korean gloss are set by code at the first use in each text; the gloss is terms[x].ko. Tokens are JavaScript over r; check.mjs evaluates them, looks for missing terms, unused tokens and forbidden marks (last run: 0 bad). Clock minutes from R.events are cut to the minute as the record shows them; times in cases and decisions come from the seconds in C.

## works
- All numbers, states, last acts: R.works, R.merges, R.events, R.leads. Titles of changes: gh pr list of the three repositories.
- edu-lesson-screen: W/edu-lesson-marble/PLAN.md (steps 5 to 7, Sunday trial), START.md, install/beside-the-terminal.md (open pull requests), orders/L2-room.md (the lost room; the owner's words there are not copied), orders/suites.log (rehearsal-day ended 1 three times), W/ws-opus56-brain/orders/deputy.md (answer on Saturday evening).
- lc-one-work-form: D, PR 1101, 1112, 1125, 1089, review report pr1112-r3, N (pause, reason of the pause).
- lc-github-cicd: R.events of w 2, W/lifecycle-cicd/reviews/trial-r2.txt, design-attack.*.md, N (1114 asks nothing before the list), START.md.
- lc-cliffs-and-truth: PR 1121, C install-then-use, W/lifecycle-work-form/research/use-1121/result.txt, R.waits.notes.answeredSinceAsked (new Lead), N.
- studio-music-art: R.waits, W/studio-music-art/START.md, times of interview/r1-answer.txt and r2-answer.txt, N.
- host-security-hardening: PR 1116, 1120, 1130, 1103, 1098, 1099; W/ws-opus56-brain/research/pc-reboot-20261225.md (blue screen); reviews/pr1120-r2-*.report.md; N (807 copies, simpler rule).
- lc-recovery-and-alerts: R; purpose from W/ws-opus56-brain/research/orphans-20261225/helium-1.md:18.
- lc-opus56-brain: PR 1063, 1096, 1102, 1131, orders/goal-1131.md, orders/deputy.md, C cost-gate, W/ws-opus56-brain/cloud-cost/watch.log and journalctl -u cloud-cost-gate.service.
- lc-observatory-3d: interview/r1.link.md to r3.link.md, r2-answers, r3-answers, orders/r4-scene.md.

## steps
What happens, who: in/TASK-DIRECTORY.md; /root/.agents/skills/lead/SKILL.md; /root/.agents/runtime-references/BUILD-AND-DELIVERY.md. Actions: names in R.leadActs and R.refusals. Real cases: Request PR 1089; Interview r2 and r3 answers; Intent R; Design PR 1120 with N; Spec pr1116-r1 report; Order PR 1129 and 1130 with pr1130-r1 report; Build PR 1112; Review pr1096-r1 report; Merge C refused-twice; Install C server-pc-cloud; First use C install-then-use; Close R.closed.
Corpus lines, each opened 23:12Z: delivering-a-use-case.md:34, 40, 44; spending-your-effort.md:84-86; getting-the-most-out-of-opus-5-6.md:115; ontology-best-practices.md:291-293; building-effective-human-agent-teams.md:108, 112; harness-design-long-running-apps.md:30-32; redesigning-source-control.md:120; plans-and-constraints.md:42-44; ontology-design-validation.md:15; why-ontology.md:17.

## decisions
- dec-train...: D; W/lifecycle-work-form/research/train/facts.md (table of the last 40), counsel.claude.md, counsel.agy.md; PR 1101; review report pr1095-r1.
- case-refused-1103: C; PR 1103; W/ws-security-hardening/reviews/lp-instruction-files-goal2.md; reviews/reviews/pr1103-r1-*.report.md. The reason written with the approval was not read (store).
- case-repair-1112: C; PR 1112; W/lifecycle-work-form/review/reviews/reviews/pr1112-r1, r2, r3 reports; N (six runs came back).
- case-approval-1130: C; PR 1130, 1129; pr1130-r1-e6f4de19.report.md; R.hosts.pc.windowsSeries.

## cases
C for every time and host; #1096: PR 1096, W/ws-opus56-brain/reviews/reviews/pr1096-r1 to r4 reports, reviews/goal-1096.md. #1121 as above. #1071: PR 1071, R.installs, R.hosts.cloud.onPeriods. Lines without a time ("낮", "그 뒤") have no time in the record.

## waits
R.waits.notes; studio START.md. WSL: W/ws-security-hardening/research/wslswap.ps1, wsl-swap-review-prompt.md, wsl-swap-review.md. LINE (now only in hosts.server.unwatched): his choice in interview/r2-answer.txt (2-4) and r1-answers.md (C6). Gate: R.gate, cloud-cost/README.md, watch.log.

## hosts
R.hosts, R.alerts, R.installs, F; PC: pc-reboot-20261225.md; cloud hours since the cut = sum of onPeriods (916 minutes); corpus: PR list of lifecycle-corpus 124, 125, basis in D.

## Brought up to now, 2026-12-26T00:42Z
Read 00:36 to 00:40Z: R (00:35:22Z), by-hand.json, the notes of the nine intents (ont search intent), the seven takeover-*.md in W, gh pr view (1120, 1121, 1127, 1132 to 1135), journalctl -u cloud-cost-gate.service. Glosses were set by the same rule as before (first use in one + now, in long, in each step, case, wait and host).
- works[].now and the sentences on Leads in long: R.works, R.merges, R.events, the note and takeover file of each work. One repair during the rest: W/lifecycle-work-form/orders/F1-live-copy-stop.md, branch in wt/live-copy-stop, not merged.
- google-payment: W/ws-security-hardening/handover-lead-security.md (mail read by lead-security, steps given 23:37Z), takeover-lead-security-2.md; closed at 00:30Z by W/ws-opus56-brain/takeover-lead-opus56-brain-2.md. The mail and the billing account were not opened by the writer of the texts.
- wsl-memory: 12 GB = request act-rq-b6137fa077a51adbb0ec1651ee23ac93, 05:29Z (read); the rest by-hand.json. line-code was removed: nobody asks it.
- studio-round-3: no interview/r3-answer* at 00:38Z.
- gate, hosts: R.gate, R.hosts, R.alerts, sum of R.refusals (76); four failures 21:35, 22:35, 23:35, 00:35Z in the journal, which names no cause. 248 = notRun 251 less 3 queue timeouts. Cloud host: R still shows it on; the takeover of lead-opus56-brain-2 read it TERMINATED, last stop 23:55:54Z, so the hours are the on periods cut there (964 minutes).
- case #1121: request act-rq-f1305108e1642520c6bf006d1dbf5d23 (12-22T00:45:52Z), origin of the intent; criterion act-rq-73b8850e694dddb71cc1d3ee9d424906 (added 12-22T01:52:20Z, open, no evidence, read 00:36Z). The store links the merge to the intent only; that #1121 serves this criterion stands in W/lifecycle-work-form/orders/CL3-counsel.prompt.md. The narrowing: research/scan-bound.counsel.md, orders/CL4-aggregate-only.md. Second use: research/use-1121/limit-9000.txt.
- steps (who gives counsel, who reviews Opus) and terms.counsel: /root/.agents/AGENTS.md, skills lead and interview as installed, PR 1127, 1132, 1133.
