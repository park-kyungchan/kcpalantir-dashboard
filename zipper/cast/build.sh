#!/bin/bash
# build.sh: src/*.js in the order of their numbers -> cast.js; src/people.html + cast.js -> people.html
# build.sh pc: the same, and hands the pages to the picture run (never while one waits in the queue: it packs pc/ when it starts)
set -e; cd "$(dirname "$0")"
python3 -I - <<'P'
import glob
body=''.join(open(f).read()+'\n' for f in sorted(glob.glob('src/[0-9]*.js')))
head="""/* cast.js: the small beings of the observatory. One global: CAST. Needs three.js r128, loads nothing.
   Built by build.sh from src/; edit there. Bodies are distance fields, meshed once and shared; faces are drawn by the shader. */
(function () { 'use strict';
var T, PI = Math.PI, cache = {};
"""
open('cast.js','w').write(head+body+'})();\n')
page=open('src/people.html').read(); c=open('cast.js').read(); assert '</script' not in c
open('people.html','w').write(page.replace('/*CAST*/',c))
P
node --check cast.js; wc -c cast.js
if [ "$1" = pc ]; then cp cast.js sheet.html people.html pc/; fi
