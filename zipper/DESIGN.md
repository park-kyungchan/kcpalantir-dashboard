# The zipper, fed by the live record

Lead's design, 2026-12-26, after the one counsel over the whole work (research/counsel/r5-whole.claude.md). It decides; where it is silent, the maker decides.

## Purpose
He opens one page now and then while he works. In three seconds: does anything wait for him? In ten: which Lead stands at which step and does what? Then with his hand: what is this step, what happened, how was it decided. He chose this scene: its cloth, zips, dolls, heights and words on the cloth stay as he saw them ("이대로", as it is). What changes is what feeds it, what was false or dead in it, and what he may change himself.

## Decided
1. **Data.** Only data/record.json, form `observatory-record/v2` (data/CONTRACT.md, schema beside it). One adapter turns it into the model; another `v` or a broken record shows a sentence that says so and no scene that looks healthy. Counts come from `stations` and `totals`, never from `events` (they are only the newest 600; where something is told from events, the span they cover is said).
2. **No sentence that ages.** Every sentence about a work, a machine or the gate is built from the record at the moment of drawing. Out: `now`, `long` of the works, `now` of the machines and the gate, "30일까지 쉼", the host of a run. Kept: what stays true (what a work is for, what a step is and why, the terms). Past cases and decisions stay for learning and carry their date as what they are: a case of that day.
3. **Where the slider stands.** At the step of the newest act that the store or Git recorded; a changed file moves it only when nothing else is recorded; his own words never. The label says act and time. (The counsel wants the furthest step; then nearly every zip would stand at Install for good, and he asked where a Lead is now.)
4. **What waits.** Three cases, three headlines: something stands still for him; nothing stands still but he has been asked (how many, by whom); nothing waits. Reminders are counted apart and never as a question. Every wait can be opened, also one without a work: it opens out of the sentence itself. With words of its own (text/waits.json, by id): what is asked, what happens without an answer and when, the answers to copy. Without: its kind, since when, who asked, and that the words are not here but in that Lead's terminal. A Lead whose state is `blocked`: that it may be asking something in its terminal, and that the page cannot see what.
5. **Freshness.** The page has a function that loads the record again (every 60 s when it has an address, none when the record stands in the page). Older than 10 minutes: the age is the largest thing on the page and the headline no longer speaks in the present. A source with `ok` false: its part says "재지 못함" with the time of its last reading, and nothing drawn there looks measured.
6. **Movement means a record** (his criterion). Dolls rest. They move when he touches or passes them, and when a new record brings an act of that Lead; then the slider travels to its new step. At rest nothing is drawn.
7. **Closed and quiet works** lie rolled at the edge and unroll when pressed. The cloth carries at most ten open zips; which ones: waiting first, then the newest act. Unknown work: its key stands as its title.
8. **What he can change** ("바탕색(청색계열) 같은 것"). The folded corner, now without any hint, becomes a small book of cloth samples that is seen as such. In it: blues first (at least four real, different ones, his present one first), some others, and one sample that he mixes himself. Whatever he picks, type, lining and the signal colour are computed so that all text keeps a contrast of 4.5 and the signal stands apart from the cloth; no choice can make the page unreadable or hide what waits. Also there: size of the writing, sound, and which works lie rolled and in what order. Kept in his browser, with a short code that carries all of it to another browser. Not changeable, and not offered: meaning of the signal, marks for "not measured", age, count and order of what waits, order of the steps, the difference between file and proof.
9. **Machines.** Disk with its line, memory, alerts by code in Korean words with their number and since when; PC and cloud failures are watched by nobody and drawn so (chalk). Cloud: on or off, since when, hours of the month of its line. Gate: share used, and when it was measured. No amounts of money.
10. **The list for reading** (L) says everything the scene says, in the same order.

## Not in this version, and said nowhere as if it were
Rewinding, days, the words of a question filed by the Lead who asks (the server does not deliver them yet; text/waits.json is written by hand for today's), telephone size.

## It is done when
- node tests are green for five records: today's, one with something that stops, an empty one, a stale one with failed sources, one with 16 works and unknown keys, ids and codes.
- For every wait of today's record a press opens something true.
- Contrast is computed for every sample and for 200 mixed ones.
- Pictures at 1440 x 844, 1440 x 800, 1920 x 1080 show: home, a drawn zip, a step, a wait with and without words, a machine, the sample book open, two blues and one mixed colour, a stale record. No page error.
- At rest for 3 seconds: no frame drawn.
- No request to any host but those of three.js and the fonts; both can be served from beside the page by one switch of the build (the site's policy allows only its own files).
