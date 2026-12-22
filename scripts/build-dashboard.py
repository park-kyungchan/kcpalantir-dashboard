#!/usr/bin/env python3
"""Zero-dependency stdlib builder & 7-gate verifier for kcpalantir-dashboard.

Emits TWO outputs from ONE source:
  1. dist/web/{index.html,app.js,styles.css,snapshot.fallback.json}
  2. dist/kc-01-orbital-diorama-globe.html (single-file offline bundle)
"""
from __future__ import annotations

import argparse
import hashlib
import json
import pathlib
import re
import shutil
import subprocess
import sys
import time
from typing import Any

ROOT = pathlib.Path(__file__).resolve().parent.parent
CONTENT_DIR = ROOT / "content"
SRC_DIR = ROOT / "src"
SCHEMA_PATH = ROOT / "schemas" / "lifecycle-arch-snapshot-v1.schema.json"
ESLINT_CFG = ROOT / "eslint.config.mjs"
GATE7_SCRIPT = ROOT / "scripts" / "gate7-chromium.mjs"
DIST_DIR = ROOT / "dist"
DIST_WEB = DIST_DIR / "web"

JS_ORDER = [
    "core.js",
    "bindings.js",
    "adapter.js",
    "shapes.js",
    "engine-3d.js",
    "reader-ui.js",
    "glossary-atlas.js",
    "simulator.js",
    "maturity-modal.js",
    "mobile.js",
    "app.js",
]

MANIFEST_BLOCK = (
    '<link rel="manifest" href="/manifest.webmanifest" crossorigin="use-credentials">\n'
    '<link rel="icon" type="image/svg+xml" href="/icons/icon.svg">\n'
    '<link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png">'
)

EXPECTED_NODES = 21
EXPECTED_EDGES = 40
EXPECTED_GLOSSARY = 52
EXPECTED_SCENARIOS = ["S1", "S2", "S3", "S4", "S5", "S6", "S7"]
VALID_LAYERS = {1.5, 0.5, -0.5, -1.5}

TOKEN_RE = re.compile(r"\{\{([a-zA-Z0-9_.\-]+)(?:\|([a-z]+)(?:\|([^}]*))?)?\}\}")
VALID_FMTS = {"str", "num", "pct", "bool", "iso"}
FORMAT_COMPAT = {
    "num": {"integer", "number"},
    "pct": {"integer", "number"},
    "bool": {"boolean"},
    "iso": {"string"},
    "str": {"string", "integer", "number", "boolean"},
}
EXPECTED_ESLINT_VERSION = "v10.10.0"
VALID_OPS = {"eq", "ne", "gt", "ge", "lt", "le"}
VALID_SIM_KEYS = {"pcOffline", "g1Attack", "rollbackDrill"}
SCALAR_SCHEMA_TYPES = {"string", "integer", "number", "boolean", "null"}

SECRET_AND_PII_RES = [
    ("external-url", re.compile(r"https?://", re.I)),
    ("openai-or-anthropic-key", re.compile(r"sk-ant-|sk-[A-Za-z0-9]{20,}")),
    ("google-api-key", re.compile(r"AIza[0-9A-Za-z_-]{20,}")),
    ("github-token", re.compile(r"ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}")),
    ("tailscale-key", re.compile(r"tskey-[A-Za-z0-9_-]{10,}")),
    ("krw-balance", re.compile(r"KRW-\d+|₩\d+")),
    ("email", re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")),
    ("kr-phone", re.compile(r"(?<!\d)01[0-9]-\d{3,4}-\d{4}(?!\d)")),
    ("private-key", re.compile(r"-----BEGIN [A-Z ]*KEY-----")),
    ("jwt", re.compile(r"eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.")),
    (
        "academy-term",
        re.compile(
            r"\b(academy|education-dc-gang-a|student|dailyrecord|counseling|alimtalk)\b",
            re.I,
        ),
    ),
    ("non-korean-cjk", re.compile(r"[\u4e00-\u9fff\u3040-\u30ff]")),
]


def load_json(path: pathlib.Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def validate_against_schema(value: Any, schema: dict[str, Any], path: str = "$") -> list[str]:
    errs: list[str] = []
    if "const" in schema and value != schema["const"]:
        errs.append(f"{path}: expected const {schema['const']!r}, got {value!r}")
        return errs
    if "enum" in schema and value not in schema["enum"]:
        errs.append(f"{path}: value {value!r} not in enum {schema['enum']!r}")
        return errs

    stype = schema.get("type")
    if stype is not None:
        types = stype if isinstance(stype, list) else [stype]
        ok = False
        for t in types:
            if t == "null" and value is None:
                ok = True
            elif t == "boolean" and isinstance(value, bool):
                ok = True
            elif t == "integer" and isinstance(value, int) and not isinstance(value, bool):
                ok = True
            elif t == "number" and isinstance(value, (int, float)) and not isinstance(value, bool):
                ok = True
            elif t == "string" and isinstance(value, str):
                ok = True
            elif t == "array" and isinstance(value, list):
                ok = True
            elif t == "object" and isinstance(value, dict):
                ok = True
        if not ok:
            errs.append(f"{path}: expected type {types}, got {type(value).__name__}")
            return errs

    if value is None:
        return errs

    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if "minimum" in schema and value < schema["minimum"]:
            errs.append(f"{path}: {value} < minimum {schema['minimum']}")
        if "maximum" in schema and value > schema["maximum"]:
            errs.append(f"{path}: {value} > maximum {schema['maximum']}")

    if isinstance(value, str):
        if "maxLength" in schema and len(value) > schema["maxLength"]:
            errs.append(f"{path}: length {len(value)} > maxLength {schema['maxLength']}")
        if "pattern" in schema and not re.search(schema["pattern"], value):
            errs.append(f"{path}: {value!r} does not match pattern {schema['pattern']!r}")

    if isinstance(value, list):
        if "maxItems" in schema and len(value) > schema["maxItems"]:
            errs.append(f"{path}: len {len(value)} > maxItems {schema['maxItems']}")
        item_schema = schema.get("items")
        if isinstance(item_schema, dict):
            for idx, item in enumerate(value):
                errs.extend(validate_against_schema(item, item_schema, f"{path}[{idx}]"))

    if isinstance(value, dict):
        props = schema.get("properties", {})
        for req in schema.get("required", []):
            if req not in value:
                errs.append(f"{path}: missing required key {req!r}")
        if schema.get("additionalProperties") is False:
            extra = sorted(set(value.keys()) - set(props.keys()))
            if extra:
                errs.append(f"{path}: unexpected additionalProperties {extra}")
        for k, v in value.items():
            if k in props:
                errs.extend(validate_against_schema(v, props[k], f"{path}.{k}"))
    return errs


def schema_leaf(schema: dict[str, Any], path_str: str) -> dict[str, Any] | None:
    cur = schema
    for part in path_str.split("."):
        props = cur.get("properties")
        if not isinstance(props, dict) or part not in props:
            return None
        cur = props[part]
    return cur


def is_leaf_scalar(node_schema: dict[str, Any]) -> bool:
    stype = node_schema.get("type")
    if stype is None:
        return "const" in node_schema or "enum" in node_schema
    types = stype if isinstance(stype, list) else [stype]
    return all(t in SCALAR_SCHEMA_TYPES for t in types)


def gate1_schema(
    snapshot: dict[str, Any],
    schema: dict[str, Any],
    nodes: list[dict],
    edges: list[dict],
    glossary: dict[str, dict],
    scenarios: dict[str, dict],
    metaphors: dict[str, Any],
    template_html: str = "",
    mobile_js: str = "",
) -> None:
    errs = validate_against_schema(snapshot, schema)
    if errs:
        raise SystemExit("GATE 1 FAIL (snapshot schema):\n  " + "\n  ".join(errs[:20]))
    # Validate snapshot variants: with dropped check_run fields, without them, and with an empty orchestrator.
    with_check_run = json.loads(json.dumps(snapshot))
    with_check_run["live_metrics"]["action_log_1h"].setdefault("record_check_run", 48)
    with_check_run["live_metrics"]["action_log_6h"].setdefault("record_check_run", 919)
    with_check_run["live_metrics"]["object_counts"].setdefault("check_run", 20519)
    with_check_run["telemetry_blind_spots"].setdefault("record_check_run_share_6h_pct", 64.4)
    without_check_run = json.loads(json.dumps(snapshot))
    without_check_run["live_metrics"]["action_log_1h"].pop("record_check_run", None)
    without_check_run["live_metrics"]["action_log_6h"].pop("record_check_run", None)
    without_check_run["live_metrics"]["object_counts"].pop("check_run", None)
    without_check_run["telemetry_blind_spots"].pop("record_check_run_share_6h_pct", None)
    empty_orchestrator = json.loads(json.dumps(without_check_run))
    empty_orchestrator["orchestrator"] = {
        "rules_count": 0,
        "rules_synced_rows": 0,
        "sessions_count": 0,
        "rules": [],
    }
    for variant_name, variant in [
        ("with_check_run", with_check_run),
        ("without_check_run", without_check_run),
        ("empty_orchestrator", empty_orchestrator),
    ]:
        verrs = validate_against_schema(variant, schema)
        if verrs:
            raise SystemExit(
                f"GATE 1 FAIL (snapshot variant {variant_name}):\n  " + "\n  ".join(verrs[:20])
            )
    if not isinstance(nodes, list) or not nodes:
        raise SystemExit("GATE 1 FAIL: nodes.json must be a non-empty list")
    req_node_keys = {
        "id", "layer", "x", "y", "geom", "accent", "tour_order",
        "name", "shortTitle", "role", "liveMetric", "statusRules",
        "kpis", "plain", "trace", "evidence", "cli", "terms",
    }
    for i, n in enumerate(nodes):
        miss = req_node_keys - set(n.keys())
        if miss:
            raise SystemExit(f"GATE 1 FAIL: nodes[{i}] missing keys {sorted(miss)}")
        if n["layer"] not in VALID_LAYERS:
            raise SystemExit(f"GATE 1 FAIL: node {n['id']} invalid layer {n['layer']!r} (expected one of {sorted(VALID_LAYERS)})")
        if not isinstance(n["plain"], dict) or not n["plain"].get("what") or not n["plain"].get("why"):
            raise SystemExit(f"GATE 1 FAIL: node {n['id']} plain.what/why required")
        if not isinstance(n["trace"], list) or len(n["trace"]) < 2:
            raise SystemExit(f"GATE 1 FAIL: node {n['id']} trace must have >=2 steps")
    for i, e in enumerate(edges):
        for k in ("from", "to", "proto", "kind"):
            if not isinstance(e.get(k), str) or not e[k]:
                raise SystemExit(f"GATE 1 FAIL: edges[{i}] missing string {k}")
    for term, entry in glossary.items():
        for k in ("category", "short", "meaning", "example", "related"):
            if k not in entry:
                raise SystemExit(f"GATE 1 FAIL: glossary[{term!r}] missing {k}")
    for sc_id, sc in scenarios.items():
        if "code" not in sc or "title" not in sc or not isinstance(sc.get("steps"), list):
            raise SystemExit(f"GATE 1 FAIL: scenarios[{sc_id!r}] invalid shape")
    if not isinstance(metaphors.get("patterns"), list) or not metaphors["patterns"]:
        raise SystemExit("GATE 1 FAIL: banned-metaphors.json missing patterns")
    # Guard against stale prose or metrics claiming check runs / CI logs are stored in the Ontology.
    retired_token_re = re.compile(r"\b(?:check_run|record_check_run|sql_ci_flow|checks_by_host)\b")
    retired_store_claim_re = re.compile(
        r"(?:체크\s*(?:로그|결과|런)|CI\s*실행)[^.\n]{0,40}(?:PG17|Ontology)(?:\s*저장소)?[에의로]?\s*[^.\n]{0,15}"
        r"(?:저장|기록|복사)(?!소|되지|하지|안|\s*않)"
        r"|(?:PG17|Ontology)(?:\s*저장소)?[에의로]?\s*[^.\n]{0,25}(?:체크\s*(?:로그|결과|런)|CI\s*실행)[^.\n]{0,15}"
        r"(?:저장|기록|복사)(?!소|되지|하지|안|\s*않)"
    )
    for label, payload in [
        ("nodes.json", nodes),
        ("edges.json", edges),
        ("glossary.json", glossary),
        ("scenarios.json", scenarios),
        ("snapshot.fallback.json", snapshot),
    ]:
        blob = json.dumps(payload, ensure_ascii=False)
        m = retired_token_re.search(blob)
        if m:
            raise SystemExit(f"GATE 1 FAIL ({label}): retired check-run reference {m.group(0)!r}")
        cm = retired_store_claim_re.search(blob)
        if cm:
            raise SystemExit(
                f"GATE 1 FAIL ({label}): stale check-run persistence claim {cm.group(0)!r}"
            )
    # Guard against other retired platform claims returning to authored prose (snapshot.fallback.json is dated 2026-12-19).
    retired_prose_checks = [
        ("retired-cutover-tool", re.compile(r"\bap-store-cutover\b")),
        ("retired-deliver-rule", re.compile(r"\bdeliver-run-on-merge\b")),
        ("stale-feed-interval", re.compile(r"15~30초")),
        ("stale-dump-time", re.compile(r"03:40:00 UTC")),
        ("stale-schema-v54", re.compile(r"\bwork@54\b")),
        ("empty-backticks", re.compile(r"``")),
        ("stale-freeze-lifted-1221", re.compile(r"2026-12-21\s*(?:잠금\s*)?해제|2026-12-21T06:53:31Z까지\s*유지")),
        ("broken-systemctl-two-verbs", re.compile(r"systemctl\s+is-enabled\s+is-active")),
        ("stale-install-seconds", re.compile(r"몇\s*초\s*(?:만에|안에)\s*설치|몇\s*초\s*설치")),
        ("stale-sqlite-live-standby", re.compile(r"비상\s*롤백\s*대기|48h\s*Soak\)|48h\s*(?:<code>)?schema-freeze\.json(?:</code>)?\s*DDL\s*잠금")),
        ("retired-ap-deliver-plan-bare", re.compile(r'"cmd"\s*:\s*"ap deliver plan"')),
        ("retired-ont-view", re.compile(r'"cmd"\s*:\s*"ont view\b')),
    ]
    prose_targets: list[tuple[str, str]] = [
        ("nodes.json", json.dumps(nodes, ensure_ascii=False)),
        ("edges.json", json.dumps(edges, ensure_ascii=False)),
        ("glossary.json", json.dumps(glossary, ensure_ascii=False)),
        ("scenarios.json", json.dumps(scenarios, ensure_ascii=False)),
    ]
    if template_html:
        prose_targets.append(("src/index.template.html", template_html))
    if mobile_js:
        prose_targets.append(("src/mobile.js", mobile_js))
    for label, blob in prose_targets:
        for check_name, rx in retired_prose_checks:
            rm = rx.search(blob)
            if rm:
                raise SystemExit(
                    f"GATE 1 FAIL ({label}): retired claim ({check_name}) {rm.group(0)!r}"
                )


def gate2_integrity(
    nodes: list[dict],
    edges: list[dict],
    glossary: dict[str, dict],
    scenarios: dict[str, dict],
) -> None:
    node_ids = {n["id"] for n in nodes}
    gloss_keys = set(glossary.keys())

    # Edge endpoints & uniqueness
    edge_pairs: set[tuple[str, str]] = set()
    for i, e in enumerate(edges):
        if e["from"] not in node_ids or e["to"] not in node_ids:
            raise SystemExit(f"GATE 2 FAIL: edge[{i}] references unknown node {e['from']}->{e['to']}")
        pair = (e["from"], e["to"])
        if pair in edge_pairs:
            raise SystemExit(f"GATE 2 FAIL: duplicate edge {pair[0]}->{pair[1]}")
        edge_pairs.add(pair)

    # Node terms & glossary related
    for n in nodes:
        for t in n["terms"]:
            if t not in gloss_keys:
                raise SystemExit(f"GATE 2 FAIL: node {n['id']} term {t!r} missing from glossary.json")
    for k, v in glossary.items():
        for r in v["related"]:
            if r not in gloss_keys:
                raise SystemExit(f"GATE 2 FAIL: glossary {k!r} related {r!r} missing from glossary.json")

    # Scenario references — node, nodes, AND directional edges in edges.json (MF-07, MF-08)
    for sc_id, sc in scenarios.items():
        for idx, step in enumerate(sc["steps"]):
            step_nodes = set(step.get("nodes", []))
            if step.get("node") and step["node"] not in node_ids:
                raise SystemExit(f"GATE 2 FAIL: scenario {sc_id}[{idx}] unknown node {step['node']!r}")
            for an in step_nodes:
                if an not in node_ids:
                    raise SystemExit(f"GATE 2 FAIL: scenario {sc_id}[{idx}] unknown step node {an!r}")
            for pair in step.get("edges", []):
                if not isinstance(pair, list) or len(pair) != 2:
                    raise SystemExit(f"GATE 2 FAIL: scenario {sc_id}[{idx}] invalid edge pair {pair!r}")
                a, b = pair[0], pair[1]
                if (a, b) not in edge_pairs:
                    raise SystemExit(f"GATE 2 FAIL: scenario {sc_id}[{idx}] missing directional edge {a}->{b} in edges.json")
                if a not in step_nodes or b not in step_nodes:
                    raise SystemExit(f"GATE 2 FAIL: scenario {sc_id}[{idx}] edge endpoint {a}->{b} not listed in step.nodes")

    # TERM_REGEX longest-first check (matches reader-ui.js)
    sorted_terms = sorted(gloss_keys, key=len, reverse=True)
    pattern = re.compile("(" + "|".join(re.escape(t) for t in sorted_terms) + ")")
    for t in sorted_terms:
        m = pattern.search(t)
        if not m or m.group(1) != t:
            raise SystemExit(f"GATE 2 FAIL: TERM_REGEX shadowing for {t!r} (matched {m.group(1) if m else None!r})")


def gate3_bindings(nodes: list[dict], schema: dict[str, Any]) -> int:
    """MF-09: validate ALL template fields, leaf scalar types, formats & null fallback."""
    count = 0
    for n in nodes:
        strings_to_check = [
            ("name", n.get("name", "")),
            ("shortTitle", n.get("shortTitle", "")),
            ("role", n.get("role", "")),
            ("liveMetric", n.get("liveMetric", "")),
            ("evidence.measured", n.get("evidence", {}).get("measured", "")),
            ("evidence.projected", n.get("evidence", {}).get("projected", "")),
        ]
        for idx, k in enumerate(n.get("kpis", [])):
            strings_to_check.append((f"kpis[{idx}].val", k.get("val", "")))
        for field_name, s in strings_to_check:
            for m in TOKEN_RE.finditer(s):
                p, fmt, fb = m.group(1), m.group(2) or "str", m.group(3)
                if fmt not in VALID_FMTS:
                    raise SystemExit(f"GATE 3 FAIL: node {n['id']}.{field_name} unknown format {fmt!r} in {m.group(0)}")
                leaf = schema_leaf(schema, p)
                if leaf is None:
                    raise SystemExit(f"GATE 3 FAIL: node {n['id']}.{field_name} binding path {p!r} not in snapshot schema")
                if not is_leaf_scalar(leaf):
                    raise SystemExit(
                        f"GATE 3 FAIL: node {n['id']}.{field_name} binding path {p!r} is non-scalar type {leaf.get('type')!r} (prevents [object Object])"
                    )
                stype = leaf.get("type")
                types = stype if isinstance(stype, list) else ([stype] if stype else [])
                non_null_types = {t for t in types if t != "null"}
                if non_null_types and not non_null_types.issubset(FORMAT_COMPAT[fmt]):
                    raise SystemExit(
                        f"GATE 3 FAIL: node {n['id']}.{field_name} format {fmt!r} incompatible with schema type {sorted(non_null_types)} in {m.group(0)}"
                    )
                if "null" in types and fb is None:
                    raise SystemExit(f"GATE 3 FAIL: node {n['id']}.{field_name} nullable path {p!r} missing explicit fallback")
                count += 1
        for r in n["statusRules"]:
            if r.get("default") is True:
                continue
            w = r.get("when") or {}
            op = w.get("op", "eq")
            if op not in VALID_OPS:
                raise SystemExit(f"GATE 3 FAIL: node {n['id']} invalid op {op!r}")
            if "sim" in w:
                if w["sim"] not in VALID_SIM_KEYS:
                    raise SystemExit(f"GATE 3 FAIL: node {n['id']} invalid sim key {w['sim']!r}")
            elif "path" in w:
                leaf = schema_leaf(schema, w["path"])
                if leaf is None:
                    raise SystemExit(f"GATE 3 FAIL: node {n['id']} statusRule path {w['path']!r} not in schema")
                if not is_leaf_scalar(leaf):
                    raise SystemExit(f"GATE 3 FAIL: node {n['id']} statusRule path {w['path']!r} must be scalar")
                count += 1
            else:
                raise SystemExit(f"GATE 3 FAIL: node {n['id']} statusRule missing when.path or when.sim")
    return count


def gate4_safety(
    nodes: list[dict],
    glossary: dict[str, dict],
    scenarios: dict[str, dict],
    metaphors: dict[str, Any],
    bundled_html: str,
    bundled_js: str,
    css: str,
    mobile_js: str = "",
    template_html: str = "",
) -> None:
    """SF-05 + KM-11: report rule ID + source + offset only (never print matched sensitive substring)."""
    prose_blobs = [
        ("nodes.json", json.dumps(nodes, ensure_ascii=False)),
        ("glossary.json", json.dumps(glossary, ensure_ascii=False)),
        ("scenarios.json", json.dumps(scenarios, ensure_ascii=False)),
    ]
    if mobile_js:
        prose_blobs.append(("src/mobile.js", mobile_js))
    if template_html:
        prose_blobs.append(("src/index.template.html", template_html))
    for pat in metaphors["patterns"]:
        rx = re.compile(pat["regex"])
        for fname, blob in prose_blobs:
            m = rx.search(blob)
            if m:
                raise SystemExit(f"GATE 4 FAIL (banned metaphor {pat['id']} in {fname} at offset {m.start()})")

    for label, text in [("html", bundled_html), ("js", bundled_js), ("css", css)]:
        for name, rx in SECRET_AND_PII_RES:
            m = rx.search(text)
            if m:
                raise SystemExit(f"GATE 4 FAIL ({name} in built {label} at offset {m.start()}, length {len(m.group(0))})")


def gate5b_eslint(js_paths: list[pathlib.Path], bundled_js_path: pathlib.Path) -> None:
    """MF-03: fail-closed ESLint no-undef static scope audit pinned to exact version across ALL src/*.js and dist/web/app.js."""
    local_bin = ROOT / "node_modules" / ".bin" / "eslint"
    eslint_bin = str(local_bin) if local_bin.exists() else shutil.which("eslint")
    if not eslint_bin:
        raise SystemExit(f"GATE 5b FAIL: eslint binary not found (install pinned eslint@{EXPECTED_ESLINT_VERSION.lstrip('v')}; failing closed)")
    ver = subprocess.run([eslint_bin, "--version"], capture_output=True, text=True, cwd=str(ROOT))
    got_ver = (ver.stdout or ver.stderr).strip()
    if ver.returncode != 0 or got_ver != EXPECTED_ESLINT_VERSION:
        raise SystemExit(f"GATE 5b FAIL: expected eslint {EXPECTED_ESLINT_VERSION}, got {got_ver!r} (failing closed)")
    if not ESLINT_CFG.exists():
        raise SystemExit(f"GATE 5b FAIL: missing {ESLINT_CFG}")
    all_src_js = sorted(SRC_DIR.glob("*.js"))
    targets = sorted({str(p) for p in [*all_src_js, *js_paths, bundled_js_path]})
    res = subprocess.run(
        [eslint_bin, "--config", str(ESLINT_CFG), *targets],
        capture_output=True,
        text=True,
        cwd=str(ROOT),
    )
    if res.returncode != 0:
        raise SystemExit(f"GATE 5b FAIL (ESLint no-undef):\n{res.stdout}\n{res.stderr}")


def gate5_and_6(
    js_paths: list[pathlib.Path],
    bundled_js_path: pathlib.Path,
    nodes: list[dict],
    edges: list[dict],
    glossary: dict[str, dict],
    scenarios: dict[str, dict],
    bindings_js: pathlib.Path,
) -> None:
    if len(nodes) != EXPECTED_NODES:
        raise SystemExit(f"GATE 6 FAIL: expected {EXPECTED_NODES} nodes, got {len(nodes)}")
    if len(edges) != EXPECTED_EDGES:
        raise SystemExit(f"GATE 6 FAIL: expected {EXPECTED_EDGES} edges, got {len(edges)}")
    if len(glossary) != EXPECTED_GLOSSARY:
        raise SystemExit(f"GATE 6 FAIL: expected {EXPECTED_GLOSSARY} glossary terms, got {len(glossary)}")
    if sorted(scenarios.keys()) != EXPECTED_SCENARIOS:
        raise SystemExit(f"GATE 6 FAIL: expected scenarios {EXPECTED_SCENARIOS}, got {sorted(scenarios.keys())}")

    # Gate 5: syntax parse + Gate 6: bindings + legacy alias check
    combined = r"""
const fs = require('fs');
const vm = require('vm');
const files = JSON.parse(process.argv[1]);
for (const f of files) {
  const code = fs.readFileSync(f, 'utf8');
  new vm.Script(code, { filename: f });
}
const bindingsPath = process.argv[2];
const nodesPath = process.argv[3];
const snapPath = process.argv[4];
const win = { KC: {} };
win.window = win;
vm.runInNewContext(fs.readFileSync(bindingsPath, 'utf8'), { window: win });
const nodes = JSON.parse(fs.readFileSync(nodesPath, 'utf8'));
const snap = JSON.parse(fs.readFileSync(snapPath, 'utf8'));
const B = win.KC.bindings;
const sims = [
  { pcOffline: false, g1Attack: false, rollbackDrill: false },
  { pcOffline: true, g1Attack: true, rollbackDrill: true }
];
for (const n of nodes) {
  for (const field of ['name', 'shortTitle', 'role', 'liveMetric']) {
    const out = B.renderTemplate(n[field], snap);
    if (!out || out.includes('{{') || out.includes('[object Object]')) {
      throw new Error('Bad template render on ' + n.id + '.' + field + ': ' + out);
    }
  }
  const kpis = B.evalKpis(n, snap);
  if (kpis.length !== n.kpis.length) throw new Error('KPI count mismatch on ' + n.id);
  for (const k of kpis) {
    if (k.val.includes('{{') || k.val.includes('[object Object]')) {
      throw new Error('Bad KPI on ' + n.id + ': ' + k.val);
    }
  }
  const ev = B.evalEvidence(n, snap);
  if (ev.measured.includes('{{') || ev.projected.includes('{{') || ev.measured.includes('[object Object]')) {
    throw new Error('Bad evidence on ' + n.id);
  }
  for (const sim of sims) {
    const st = B.evalStatus(n, snap, sim);
    if (!st.kind || !st.label) throw new Error('Invalid status on ' + n.id);
  }
}
// Explicit legacyId verification (MF-08)
const canon = nodes.find(n => n.id === 'work-criteria');
if (!canon || !Array.isArray(canon.legacyIds) || !canon.legacyIds.includes('work54-criteria')) {
  throw new Error('Missing canonical work-criteria with legacyIds work54-criteria');
}
// Explicit non-object guard test (MF-09)
const objGuard = B.formatValue({ foo: 1 }, 'num', '0');
if (objGuard.includes('[object')) throw new Error('formatValue stringified object!');
// Explicit null -> 미측정 guard test (MF-10)
const nullPct = B.formatValue(null, 'pct', 'null');
if (nullPct !== '미측정') throw new Error('Expected 미측정 for null pct, got ' + nullPct);
// A value the feed does not measure shows neither the fallback of the content nor a healthy status.
for (const [fmt, fallback] of [['num', '22'], ['bool', 'true'], ['str', '2026-12-21T06:53:31Z']]) {
  const shown = B.formatValue(null, fmt, fallback);
  if (shown !== '미측정') throw new Error('Expected 미측정 for null ' + fmt + ', got ' + shown);
}
const pcNode = nodes.find(n => n.id === 'local-pc-workers');
const pcStatus = B.evalStatus(pcNode, { host_health: { pc_online: null } }, sims[0]);
if (pcStatus.label !== '미측정') throw new Error('Expected 미측정 for a null status path, got ' + pcStatus.label);
// "No freeze" and "not measured" are two values, both valid under the schema.
const freezeNode = nodes.find(n => n.id === 'schema-freeze-guard');
const freezeRe = new RegExp(JSON.parse(fs.readFileSync('schemas/lifecycle-arch-snapshot-v1.schema.json', 'utf8')).properties.ontology_schema.properties.schema_freeze_until.pattern);
if (!freezeRe.test('1970-01-01T00:00:00Z')) throw new Error('The schema refuses the no-freeze value');
for (const [value, label, shown] of [['1970-01-01T00:00:00Z', '잠금 없음', '없음'], [null, '미측정', '미측정']]) {
  const snap = { ontology_schema: { schema_freeze_until: value } };
  const got = B.evalStatus(freezeNode, snap, sims[0]).label + '|' + B.renderTemplate(freezeNode.liveMetric, snap);
  if (got !== label + '|잠금 종료: ' + shown) throw new Error('Freeze ' + value + ' shows ' + got);
}
// Snapshots with dropped check_run fields, without them, and with an empty orchestrator must all render cleanly.
const droppedPaths = [
  'live_metrics.action_log_1h.record_check_run',
  'live_metrics.action_log_6h.record_check_run',
  'live_metrics.object_counts.check_run',
  'telemetry_blind_spots.record_check_run_share_6h_pct',
];
const nodeBlob = JSON.stringify(nodes);
for (const dp of droppedPaths) {
  if (nodeBlob.includes(dp)) throw new Error('nodes.json still binds dropped path ' + dp);
}
const withDropped = JSON.parse(JSON.stringify(snap));
withDropped.live_metrics.action_log_1h.record_check_run = 48;
withDropped.live_metrics.action_log_6h.record_check_run = 919;
withDropped.live_metrics.object_counts.check_run = 20519;
withDropped.telemetry_blind_spots.record_check_run_share_6h_pct = 64.4;
const withoutDropped = JSON.parse(JSON.stringify(snap));
delete withoutDropped.live_metrics.action_log_1h.record_check_run;
delete withoutDropped.live_metrics.action_log_6h.record_check_run;
delete withoutDropped.live_metrics.object_counts.check_run;
delete withoutDropped.telemetry_blind_spots.record_check_run_share_6h_pct;
const emptyOrch = JSON.parse(JSON.stringify(withoutDropped));
emptyOrch.orchestrator = { rules_count: 0, rules_synced_rows: 0, sessions_count: 0, rules: [] };
emptyOrch.snapshot_rev = (snap.snapshot_rev || 0) + 2;
withoutDropped.snapshot_rev = (snap.snapshot_rev || 0) + 1;
const variants = [['with_check_run', withDropped], ['without_check_run', withoutDropped], ['empty_orchestrator', emptyOrch]];
const path = require('path');
const srcDir = path.dirname(bindingsPath);
const adapterCode = fs.readFileSync(path.join(srcDir, 'adapter.js'), 'utf8');
const modalCode = fs.readFileSync(path.join(srcDir, 'maturity-modal.js'), 'utf8');
const matBody = { innerHTML: '' };
const docStub = {
  hidden: false,
  getElementById: (id) => (id === 'maturity-body' ? matBody : (id === 'lifecycle-arch-data' ? { textContent: JSON.stringify(withDropped) } : null)),
};
const mWin = {
  KC: {
    fmtNum: (n) => (typeof n === 'number' && isFinite(n) ? n.toLocaleString('en-US') : String(n)),
    escHtml: (s) => String(s),
  },
  document: docStub,
  location: { protocol: 'http:', hostname: 'localhost' },
  console,
  setTimeout: () => 0,
  clearTimeout: () => {},
  setInterval: () => 0,
  clearInterval: () => {},
};
mWin.window = mWin;
vm.runInNewContext(adapterCode, { window: mWin, document: docStub, console, Date, Set, Object, Math, JSON, isFinite, String });
vm.runInNewContext(modalCode, { window: mWin, document: docStub });
for (const [vName, vSnap] of variants) {
  if (!mWin.KC_DASHBOARD_ADAPTER.applySnapshot(vSnap)) {
    throw new Error('adapter rejected snapshot variant ' + vName);
  }
  mWin.KC.maturity.renderMaturityModal();
  if (matBody.innerHTML.includes('record_check_run')) {
    throw new Error('maturity modal still renders record_check_run for ' + vName);
  }
  if (!matBody.innerHTML.includes('action_log.elapsed_ms')) {
    throw new Error('maturity modal missing elapsed_ms card for ' + vName);
  }
  for (const n of nodes) {
    for (const field of ['name', 'shortTitle', 'role', 'liveMetric']) {
      const out = B.renderTemplate(n[field], vSnap);
      if (!out || out.includes('{{') || out.includes('[object Object]')) {
        throw new Error('Bad template render (' + vName + ') on ' + n.id + '.' + field + ': ' + out);
      }
    }
    for (const k of B.evalKpis(n, vSnap)) {
      if (k.val.includes('{{') || k.val.includes('[object Object]')) {
        throw new Error('Bad KPI (' + vName + ') on ' + n.id + ': ' + k.val);
      }
    }
    const ev = B.evalEvidence(n, vSnap);
    if (ev.measured.includes('{{') || ev.projected.includes('{{') || ev.measured.includes('[object Object]')) {
      throw new Error('Bad evidence (' + vName + ') on ' + n.id);
    }
  }
}
const orchNode = nodes.find(n => n.id === 'ap-orchestrate');
if (!B.renderTemplate(orchNode.shortTitle, emptyOrch).includes('0 Rules')) {
  throw new Error('Expected 0 Rules on ap-orchestrate when orchestrator counts are 0');
}
if (B.evalStatus(orchNode, emptyOrch, sims[0]).kind !== 'warn') {
  throw new Error('Expected warn status on ap-orchestrate when rules_synced_rows is 0');
}
console.log('GATES_5_6_OK:' + files.length + ':' + nodes.length);
"""
    all_files = [str(p) for p in [*js_paths, bundled_js_path]]
    res = subprocess.run(
        [
            "node",
            "-e",
            combined,
            json.dumps(all_files),
            str(bindings_js),
            str(CONTENT_DIR / "nodes.json"),
            str(CONTENT_DIR / "snapshot.fallback.json"),
        ],
        capture_output=True,
        text=True,
    )
    if res.returncode != 0 or f"GATES_5_6_OK:{len(all_files)}:{EXPECTED_NODES}" not in res.stdout:
        raise SystemExit(f"GATE 5/6 FAIL:\n{res.stdout}\n{res.stderr}")


def gate7_chromium(require_browser: bool, screenshot_dir: str | None) -> dict[str, Any]:
    cmd = ["node", str(GATE7_SCRIPT)]
    if require_browser:
        cmd.append("--require-browser")
    if screenshot_dir:
        cmd.extend(["--screenshot-dir", screenshot_dir])
    res = subprocess.run(cmd, capture_output=True, text=True, cwd=str(ROOT))
    if res.returncode != 0:
        raise SystemExit(f"GATE 7 FAIL:\n{res.stdout}\n{res.stderr}")
    last_line = res.stdout.strip().splitlines()[-1] if res.stdout.strip() else "{}"
    try:
        return json.loads(last_line)
    except json.JSONDecodeError:
        return {"raw": last_line}


def escape_script_json(obj: Any) -> str:
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="Run Gates 1-6 (including Gate 5b ESLint)")
    ap.add_argument("--verify-gate7", action="store_true", help="Also run headless Chromium Gate 7A")
    ap.add_argument("--require-browser", action="store_true", help="Fail closed if Chromium is missing")
    ap.add_argument("--screenshot-dir", default=None, help="Directory to write verified screenshots")
    args = ap.parse_args()

    t0 = time.perf_counter()
    schema = load_json(SCHEMA_PATH)
    nodes = load_json(CONTENT_DIR / "nodes.json")
    edges = load_json(CONTENT_DIR / "edges.json")
    glossary = load_json(CONTENT_DIR / "glossary.json")
    scenarios = load_json(CONTENT_DIR / "scenarios.json")
    metaphors = load_json(CONTENT_DIR / "banned-metaphors.json")
    snapshot = load_json(CONTENT_DIR / "snapshot.fallback.json")

    css = (SRC_DIR / "styles.css").read_text(encoding="utf-8")
    tpl = (SRC_DIR / "index.template.html").read_text(encoding="utf-8")

    registry_preamble = (
        "(function(w){w.KC=w.KC||{};w.KC.data={"
        + f"GLOSSARY:{json.dumps(glossary, ensure_ascii=False, separators=(',', ':'))},"
        + f"NODES:{json.dumps(nodes, ensure_ascii=False, separators=(',', ':'))},"
        + f"EDGES:{json.dumps(edges, ensure_ascii=False, separators=(',', ':'))},"
        + f"SCENARIOS:{json.dumps(scenarios, ensure_ascii=False, separators=(',', ':'))}"
        + "};})(window);\n"
    )
    js_paths = [SRC_DIR / name for name in JS_ORDER]
    bundled_js = registry_preamble + "\n".join(p.read_text(encoding="utf-8") for p in js_paths)

    snap_embedded = escape_script_json(snapshot)
    web_html = (
        tpl.replace("{{MANIFEST_BLOCK}}", MANIFEST_BLOCK)
        .replace("{{STYLE_BLOCK}}", '<link rel="stylesheet" href="/styles.css">')
        .replace("{{SNAPSHOT_JSON}}", snap_embedded)
        .replace("{{SCRIPT_BLOCK}}", '<script defer src="/app.js"></script>')
    )
    offline_html = (
        tpl.replace("{{MANIFEST_BLOCK}}", "")
        .replace("{{STYLE_BLOCK}}", f"<style>\n{css}\n</style>")
        .replace("{{SNAPSHOT_JSON}}", snap_embedded)
        .replace("{{SCRIPT_BLOCK}}", "<script>\n" + bundled_js.replace("</script", "<\\/script") + "\n</script>")
    )

    mobile_js_text = (SRC_DIR / "mobile.js").read_text(encoding="utf-8")

    # Gates 1-4 before writing dist
    gate1_schema(snapshot, schema, nodes, edges, glossary, scenarios, metaphors, tpl, mobile_js_text)
    gate2_integrity(nodes, edges, glossary, scenarios)
    bindings_checked = gate3_bindings(nodes, schema)
    gate4_safety(nodes, glossary, scenarios, metaphors, offline_html, bundled_js, css, mobile_js_text, tpl)

    # Emit outputs
    DIST_WEB.mkdir(parents=True, exist_ok=True)
    (DIST_WEB / "index.html").write_text(web_html, encoding="utf-8")
    (DIST_WEB / "app.js").write_text(bundled_js, encoding="utf-8")
    (DIST_WEB / "styles.css").write_text(css, encoding="utf-8")
    (DIST_WEB / "snapshot.fallback.json").write_text(json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    manifest_src = SRC_DIR / "manifest.webmanifest"
    if manifest_src.exists():
        (DIST_WEB / "manifest.webmanifest").write_text(manifest_src.read_text(encoding="utf-8"), encoding="utf-8")
    icons_src = SRC_DIR / "icons"
    if icons_src.is_dir():
        icons_dst = DIST_WEB / "icons"
        icons_dst.mkdir(parents=True, exist_ok=True)
        for ic in icons_src.iterdir():
            if ic.is_file():
                shutil.copy2(ic, icons_dst / ic.name)
    offline_path = DIST_DIR / "kc-01-orbital-diorama-globe.html"
    offline_path.write_text(offline_html, encoding="utf-8")

    # Gate 5 + 5b (ESLint no-undef) + Gate 6
    gate5b_eslint(js_paths, DIST_WEB / "app.js")
    gate5_and_6(js_paths, DIST_WEB / "app.js", nodes, edges, glossary, scenarios, SRC_DIR / "bindings.js")

    gate7_result = None
    gates_label = "6+5b"
    if args.verify_gate7:
        gate7_result = gate7_chromium(args.require_browser, args.screenshot_dir)
        g7a_ok = isinstance(gate7_result.get("gate7a"), dict) and gate7_result["gate7a"].get("status") == "ok"
        g7b_ok = isinstance(gate7_result.get("gate7b"), dict) and gate7_result["gate7b"].get("status") == "ok"
        if gate7_result.get("status") == "ok" and g7a_ok and g7b_ok:
            gates_label = "7A+7B"
        elif gate7_result.get("gate7") == "skipped_no_browser" and not args.require_browser:
            gates_label = "6+5b (gate7 skipped)"
        else:
            raise SystemExit(f"GATE 7 FAIL: independent Gate 7A/7B pass required, got {gate7_result!r}")

    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    schema_sha = hashlib.sha256(SCHEMA_PATH.read_bytes()).hexdigest()[:16]
    summary = {
        "status": "ok",
        "elapsed_ms": round(elapsed_ms, 1),
        "gates_passed": gates_label,
        "nodes": len(nodes),
        "edges": len(edges),
        "glossary_terms": len(glossary),
        "scenarios": len(scenarios),
        "bindings_verified": bindings_checked,
        "schema_sha256_prefix": schema_sha,
        "outputs": {
            "web_index_bytes": len(web_html.encode("utf-8")),
            "web_app_js_bytes": len(bundled_js.encode("utf-8")),
            "web_styles_css_bytes": len(css.encode("utf-8")),
            "offline_html_bytes": len(offline_html.encode("utf-8")),
        },
    }
    if gate7_result is not None:
        summary["gate7"] = gate7_result
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
