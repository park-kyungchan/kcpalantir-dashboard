#!/bin/bash
# see build.mjs; LOCAL=1 and RECORD_URL=... are passed on
set -euo pipefail
cd "$(dirname "$0")"
node build.mjs
