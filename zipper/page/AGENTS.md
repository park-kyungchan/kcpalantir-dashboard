# For the agent who goes on with this

Read DESIGN.md (what each thing means), ../DESIGN.md (what was decided and why), then src/00-dials.js. IDEAS.md holds the thoughts of r4. The owner allows only Opus 5.6 to design, build, repair and judge what he sees.

## Build
`bash build.sh` joins src/ and writes form.js, form.css, page.html, pc/page.html (never edit these). It needs ../data/record.json, ../text, ../cast.
- `RECORD_URL=/record.json bash build.sh`: the page carries no record and loads one every minute.
- `LOCAL=1`: three.js, every script and the fonts lie in files beside the page, no other host is asked; the page goes to site/. `WAITS_URL=/waits.json` adds the live words of questions. The release: ../LIVE.md. Fetch the fonts once with `node fetch-local.mjs`, and again when texts bring new letters.
- `SNAPSHOT=1`: the page carries its record, is judged at the time of that record and says that it never renews itself; it goes to snapshot/index.html (the private artifact). Copy it to pc/snapshot.html before a look.
- `node test.mjs` must end in `"bad": []`. It makes its five records in records.mjs from today's (TEST DATA, never in the page). `node ../text/check.mjs` compares the texts with the record.
- `prettier --write 'src/*' '*.mjs' 'pc/*.mjs'` keeps the form.

Contract: `FORMS.zip = { mount(el, ctx), unmount(), feed(record) }`, ctx = `{ THREE (r128), CAST, texts, waitTexts, record | url }`. The record is `observatory-record/v2` and passes through 08-record.js only. `FORMS.zip.debug` is for proofs.

## Parts (src/), one task each
| File | Task |
| --- | --- |
| 00-dials.js | every colour, size, time, height; the samples of cloth |
| 05-colour.js | from one cloth to all colours; contrast; bleaching; dyeing |
| 08-record.js, 10-model.js | the only door for records; works, waits, slider, what is open and what is rolled |
| 12-say.js | every sentence that depends on the moment |
| 15-wish.js | his choices, kept in the browser, and their code |
| 20-cloth.js | shader: folds, light, ripstop, print, a second cloth drawn over the first |
| 30-metal.js, 45-pull.js | slider, teeth, what they mirror; woven labels |
| 50-zips.js | planOf: all shared heights; room of each zip; opening, teeth |
| 55-cord.js, 60-lapel.js, 46-stuff.js | cord to the pointer; edges folded out; down out of a tear |
| 60-words.js, 65-hzip.js, 72-hosts.js, 87-answers.js | text of a step, of a small zip across it, of a machine, of a wait |
| 70-print.js, 75-tag.js | words printed on cloth and lining; the button and the voice at a label |
| 80-hand.js, 85-read.js | drawing, springs, sound; the opened zip, the answers as legs, copying |
| 86-arrange.js, 88-book.js, 89-rolls.js | order of the works; the book of samples; rolled works |
| 90-list.js | everything as text (L), keys |
| 92-scene.js, 94-build.js, 95-form.js | camera and places; model to things; mount, frame loop, loading, clock |

Traps: `spot()` with `pushOf()` in 50-zips.js and the loop in FS_FIELD describe the same geometry, change both. A change signalled during a frame must not start a second loop (`raf = -1`). `edgeAt()` in 20-cloth.js and the leaning edges in 70-print.js are the same line. The class names machine (a text) and host (a button) must stay two. While a text or the book is open a new record waits (`S.late`). A sentence that grows old belongs into 12-say.js, never into texts.json. waits.json finds a wait by its id only. Ask `CLOCK()` for the time, never `Date.now()`: a snapshot lives at the time of its record. `HEAD` in 12-say.js holds the steps by which 70-print.js prints the head; both must agree. `z.S` is not a row: use `rowAt(z)`.

## Look
Never start a browser on the server. `node records.mjs`, then `cloud-look <this>/pc walk.mjs` (/root/workspace/work/ws-opus56-brain/pc-places/): the whole walk on the VM, drawn by software, about twelve minutes; pictures and log.json come to pc/out. A file pc/parts.txt with `home,book` limits it. For the part `local`, build site/ and copy it to pc/site.

## State, 2026-12-26T16:10Z
**Done**: all points of ../REPAIR-1.md; tests green; looks 1 and 2 of 2 used (numbers: pc/out/log.json). page.html, snapshot/index.html, site/ and pc/ are built from the present src.
**Changed after look 2, seen by nobody**: the seam behind the answers ends at them (uB.w, 20-cloth.js and 50-zips.js); step names beside the first zip stand still (20-cloth.js); a title may use the room up to its neighbour, no count under a slider (70-print.js); side notes fade later (85-read.js); the two lines of a label stand 2 px further apart (45-pull.js); from four rolls on only their labels (89-rolls.js).
**Next**: one look over these before anybody is shown the page; pc/parts.txt is already set to them. Pictures in pc/out older than 15:49Z are of an earlier state.

## Small windows, 2026-12-27T04Z
The owner opened the artifact and saw text instead of zips: below 1080 x 600 the list had opened by itself, without a way back. That rule is gone; the list opens only by L or its button. Where the whole picture would be drawn smaller than D.pan, the window is a frame that moves over it (class pan on the host: finger, wheel, scrollbar, or drawing the cloth with the mouse); a text is read in the middle and the frame returns afterwards (S.toMiddle); class slim puts the side notes above their text. fitWindow and makePan in 92-scene.js, moves() in 80-hand.js. Looks: parts small-panel, small-column, small-phone, small-lying. Not tried: a real finger.

## Live, 2026-12-27
The head folds in a window narrower than D.pan.slim (foldHead, printSlim). The loader understands x-observatory: fresh, writing, resting, failed (95-form.js); a record that cannot be read leaves the last scene. S.answered: the open question is gone from the new record. S.noted: what the first use proves, sent in the query of the record. explainedPart (60-words.js), roadWords and strangers (72-hosts.js) show the optional members explained, road, unexplained; without them the page says "not compared" and "not measured". Tests cover phone widths 430, 487, 560.
