# The live page

What it is and why: ws-observatory-3d/live/DESIGN.md on the server. The program that serves it, its units and the rules of the record are in lifecycle-platform (public): `scripts/ap-observatory-page`, `specs/ap/observatory.md`. Nothing of this directory goes there.

## Build a release
1. `cd page && node fetch-local.mjs` once per set of fonts (site/fonts is in Git), then `node test.mjs` (it ends in `"bad": []`), commit, and `node release.mjs /opt/observatory/releases/<commit>`. It writes `site/` (asks no other host, holds no inline script), `sources.json` and `release.json` with the forms of the record that this page can read.
2. The link `/opt/observatory/current` names the release in use: `ln -sfn releases/<commit> /opt/observatory/current`. No restart is needed. Back: point it at the one before.

## When an explanation is marked "changed, not checked again"
Read the files named for its id in text/sources.json, repair text/texts.json where it is no longer true, put passages that carry the text into sources.json (exact, one line, one or two per file), run `node text/stamp.mjs <id>` (it checks the passages and writes the SHA-256 of each file), build a release. Never stamp what nobody has read again. When the page counts units or workflows without an explanation, write what they are, then `node text/stamp.mjs known`.

## When the page says that a question has no words
The Lead who asked writes them: `ap-observatory-page words put` (its --help has the form). text/waits.json holds only those written by hand before 2026-12-27.

## Look
Picture and hand test: `cloud-look <page>/pc live.mjs` after a build copied to pc/site; phone 390x780 with a finger, PC 1440x844.

## Limits
Never merge this branch to main: each push to main deploys kcpalantir.tech, and the owner has not said the word. No pupil's name, credential, sum of money or screen content in any text.
