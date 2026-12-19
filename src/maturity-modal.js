(function (window) {
  'use strict';

  var KC = window.KC || (window.KC = {});
  var fmtNum = function (n) { return KC.fmtNum(n); };
  var escHtml = function (s) { return KC.escHtml(s); };

  function fmtPct(v) {
    return typeof v === 'number' && isFinite(v) ? v.toFixed(1).replace(/\.0$/, '') + '%' : '미측정';
  }

  function renderMaturityModal() {
    var body = document.getElementById('maturity-body');
    if (!body) return;
    var snap = KC.snap || {};
    var ck = snap.counter_kpis || {};
    var owing = ck.units_owing_use || {};
    var res = ck.finding_resurrection_14d || {};
    var adhoc = ck.adhoc_timeout_fixed_cap || {};
    var drill = ck.eval_drill_objective_pass || {};
    var sl = snap.session_liveness || {};
    var gates = (snap.data_architecture && snap.data_architecture.cli_gates) || [];
    var bs = snap.telemetry_blind_spots || {};
    var tables = (snap.data_architecture && snap.data_architecture.core_tables) || {};

    body.innerHTML = '' +
      '<div class="prose-kicker">OPUS S3 · DETERMINISTIC COUNTER-METRIC-PAIRED KPIs ONLY</div>' +
      '<div class="score-grid">' +
        '<div class="score-card highlight">' +
          '<div class="sc-k">정규 owing_use (sql_units_owing_use)</div>' +
          '<div class="sc-v">' + escHtml(fmtNum(owing.canonical_count)) + '</div>' +
          '<div class="sc-sub">대응 지표: 14d 사후 record_use ' + escHtml(fmtNum(owing.recorded_use_post_merge_14d || 0)) + '건 · none: 제외</div>' +
        '</div>' +
        '<div class="score-card">' +
          '<div class="sc-k">14d Finding 재발률</div>' +
          '<div class="sc-v">' + escHtml(fmtPct(res.rate_pct)) + '</div>' +
          '<div class="sc-sub">재발 ' + escHtml(fmtNum(res.resurrected_count || 0)) + ' / 종료 ' + escHtml(fmtNum(res.closed_count || 0)) + '건</div>' +
        '</div>' +
        '<div class="score-card">' +
          '<div class="sc-k">고정 상한 Adhoc 실패율 (' + escHtml(fmtNum(adhoc.cap_seconds || 300)) + 's)</div>' +
          '<div class="sc-v">' + escHtml(fmtPct(adhoc.rate_pct)) + '</div>' +
          '<div class="sc-sub">시간초과·부분복구 ' + escHtml(fmtNum(adhoc.failed_or_salvaged_count || 0)) + ' / 전체 ' + escHtml(fmtNum(adhoc.total_runs || 0)) + '회</div>' +
        '</div>' +
        '<div class="score-card">' +
          '<div class="sc-k">evals/drill 객관 통과율 (&lt;=' + escHtml(fmtNum(drill.max_store_calls || 2)) + ' 호출)</div>' +
          '<div class="sc-v">' + escHtml(fmtPct(drill.pass_rate_pct)) + '</div>' +
          '<div class="sc-sub">통과 ' + escHtml(fmtNum(drill.passed_count || 0)) + ' / 전체 ' + escHtml(fmtNum(drill.total_cases || 0)) + '건</div>' +
        '</div>' +
      '</div>' +

      '<div class="prose-kicker">SESSION LIVENESS (MEASURED)</div>' +
      '<table class="diag-table">' +
        '<thead><tr><th>지표</th><th>실측치</th><th>해석 기준</th></tr></thead>' +
        '<tbody>' +
          '<tr><td>tracked_sessions</td><td style="font-family:var(--font-mono);font-weight:700;">' + escHtml(fmtNum(sl.tracked_sessions || 0)) + '</td><td>PG17 object_agent_session 활성 등록 수</td></tr>' +
          '<tr><td>active_leads</td><td style="font-family:var(--font-mono);font-weight:700;">' + escHtml(fmtNum(sl.active_leads || 0)) + '</td><td>running 상태 Lead 세션</td></tr>' +
          '<tr><td>idle_leads_with_work</td><td style="font-family:var(--font-mono);font-weight:700;">' + escHtml(fmtNum(sl.idle_leads_with_work || 0)) + '</td><td>미완료 대기 작업이 남아있는 유휴 Lead (0 정상)</td></tr>' +
          '<tr><td>stalled_workers</td><td style="font-family:var(--font-mono);font-weight:700;">' + escHtml(fmtNum(sl.stalled_workers || 0)) + '</td><td>로그 무응답(&gt;180s) 정체 워커 (0 정상)</td></tr>' +
        '</tbody>' +
      '</table>' +

      '<div class="prose-kicker">PG17 CUTOVER &amp; CLI BENCHMARK PROOFS</div>' +
      '<table class="diag-table">' +
        '<thead><tr><th>CLI 검증 명령</th><th>SQLite (ms)</th><th>PG17 LIVE (ms)</th><th>허용 상한 (ms)</th><th>결과</th></tr></thead>' +
        '<tbody>' +
          gates.map(function (g) {
            return '<tr>' +
              '<td style="font-family:var(--font-mono);font-weight:700;">' + escHtml(g.command) + '</td>' +
              '<td style="font-family:var(--font-mono);">' + escHtml(g.sqlite_ms) + '</td>' +
              '<td style="font-family:var(--font-mono);font-weight:700;color:var(--reader-teal);">' + escHtml(g.pg_ms) + '</td>' +
              '<td style="font-family:var(--font-mono);color:var(--reader-muted);">' + escHtml(g.limit_ms) + '</td>' +
              '<td style="font-family:var(--font-mono);font-weight:700;color:var(--reader-teal);">' + (g.pass ? '✔ PASS' : '✖ FAIL') + '</td>' +
            '</tr>';
          }).join('') +
        '</tbody>' +
      '</table>' +
      '<p style="font-family:var(--font-mono);font-size:12px;color:var(--reader-muted);margin:-12px 0 22px;">' +
        'LIVE 6 CORE TABLES: heads ' + escHtml(fmtNum(tables.heads)) +
        ' · history ' + escHtml(fmtNum(tables.history)) +
        ' · action_log ' + escHtml(fmtNum(tables.action_log)) +
        ' · action_edits ' + escHtml(fmtNum(tables.action_edits)) +
        ' · fn_calls ' + escHtml(fmtNum(tables.fn_calls)) +
        ' · schema_installs ' + escHtml(fmtNum(tables.schema_installs)) +
      '</p>' +

      '<div class="prose-kicker">TELEMETRY BLIND SPOTS (OBJECTIVE RATIOS ONLY)</div>' +
      '<div class="blind-grid">' +
        '<div class="blind-card">' +
          '<h4>action_log.elapsed_ms 채움률: ' + escHtml(fmtPct(bs.action_log_elapsed_ms_pct)) + '</h4>' +
          '<p>액션 지연 시간 계측 비율(0%에 가까울수록 병목 가시성 부족).</p>' +
        '</div>' +
        '<div class="blind-card">' +
          '<h4>record_check_run 6h 점유율: ' + escHtml(fmtPct(bs.record_check_run_share_6h_pct)) + '</h4>' +
          '<p>고빈도 체크 로그가 의사결정 감사 로그를 점유하는 비중.</p>' +
        '</div>' +
        '<div class="blind-card">' +
          '<h4>Batch 비용 미계측 비율: ' + escHtml(fmtPct(bs.batch_spend_untracked_pct)) + '</h4>' +
          '<p>금액 문자열은 PG17 함수 단계에서 차단되며 비율(%)만 노출.</p>' +
        '</div>' +
        '<div class="blind-card">' +
          '<h4>AGY 도구 호출 계측률: ' + escHtml(fmtPct(bs.agy_tool_calls_counted_pct)) + '</h4>' +
          '<p>자기채점 주관 점수는 제거됨(Opus S3 anti-Goodharting 원칙).</p>' +
        '</div>' +
      '</div>';
  }

  function getMaturityCards(snapInput) {
    var snap = snapInput || KC.snap || {};
    var ck = snap.counter_kpis || {};
    var owing = ck.units_owing_use || {};
    var res = ck.finding_resurrection_14d || {};
    var adhoc = ck.adhoc_timeout_fixed_cap || {};
    var drill = ck.eval_drill_objective_pass || {};
    return [
      {
        key: 'owing_use',
        label: '정규 owing_use (sql_units_owing_use)',
        value: fmtNum(owing.canonical_count),
        sub: '대응 지표: 14d 사후 record_use ' + fmtNum(owing.recorded_use_post_merge_14d || 0) + '건',
        provenance: owing.canonical_count != null ? 'PG' : '미측정',
        highlight: true
      },
      {
        key: 'resurrection_14d',
        label: '14d Finding 재발률',
        value: fmtPct(res.rate_pct),
        sub: '재발 ' + fmtNum(res.resurrected_count || 0) + ' / 종료 ' + fmtNum(res.closed_count || 0) + '건',
        provenance: typeof res.rate_pct === 'number' && isFinite(res.rate_pct) ? 'PG' : '미측정',
        highlight: false
      },
      {
        key: 'adhoc_timeout',
        label: '고정 상한 Adhoc 실패율 (' + fmtNum(adhoc.cap_seconds || 300) + 's)',
        value: fmtPct(adhoc.rate_pct),
        sub: '시간초과·부분복구 ' + fmtNum(adhoc.failed_or_salvaged_count || 0) + ' / 전체 ' + fmtNum(adhoc.total_runs || 0) + '회',
        provenance: typeof adhoc.rate_pct === 'number' && isFinite(adhoc.rate_pct) ? 'PG' : '미측정',
        highlight: false
      },
      {
        key: 'eval_drill',
        label: 'evals/drill 객관 통과율 (<=' + fmtNum(drill.max_store_calls || 2) + ' 호출)',
        value: fmtPct(drill.pass_rate_pct),
        sub: '통과 ' + fmtNum(drill.passed_count || 0) + ' / 전체 ' + fmtNum(drill.total_cases || 0) + '건',
        provenance: typeof drill.pass_rate_pct === 'number' && isFinite(drill.pass_rate_pct) ? 'PG' : '미측정',
        highlight: false
      }
    ];
  }

  KC.maturity = { renderMaturityModal: renderMaturityModal, fmtPct: fmtPct, getMaturityCards: getMaturityCards };
})(window);
