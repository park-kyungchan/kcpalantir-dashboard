# The live page

What it is and why: ws-observatory-3d/live/DESIGN.md on the server. The program that serves it, its units and the rules of the record are in lifecycle-platform (public): `scripts/ap-observatory-page`, `specs/ap/observatory.md`. Nothing of this directory goes there.

## Build a release
1. `cd page && node fetch-local.mjs` once per set of fonts, then `LOCAL=1 RECORD_URL=/record.json WAITS_URL=/waits.json node build.mjs`. The page is site/: it asks no other host and holds no inline script.
2. A release is a directory with `site/` and `sources.json` (text/sources.json), under /opt/observatory/releases/<commit>; the link `current` names the one in use. Back: point it at the one before.

## When an explanation is marked "changed, not checked again"
Read the files named for its id in text/sources.json, repair text/texts.json where it is no longer true, put passages that carry the text into sources.json (exact, one line, one or two per file), renew `checked_at`, build a release. Never only renew the passages.

## When the page says that a question has no words
The Lead who asked writes them: `ap-observatory-page words put` (its --help has the form). text/waits.json holds only those written by hand before 2026-12-27.

## Limits
Never merge this branch to main: each push to main deploys kcpalantir.tech, and the owner has not said the word. No pupil's name, credential, sum of money or screen content in any text.
