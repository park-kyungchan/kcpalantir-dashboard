(function (window) {
  'use strict';

  var KC = window.KC || (window.KC = {});
  var TOKEN_RE = /\{\{([a-zA-Z0-9_.\-]+)(?:\|([a-z]+)(?:\|([^}]*))?)?\}\}/g;

  function getPath(obj, pathStr) {
    if (!obj || typeof obj !== 'object' || !pathStr) return undefined;
    var parts = pathStr.split('.');
    var cur = obj;
    for (var i = 0; i < parts.length; i += 1) {
      if (cur === null || cur === undefined || typeof cur !== 'object') return undefined;
      if (!Object.prototype.hasOwnProperty.call(cur, parts[i])) return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }

  // The schema holds a time or null there, and null says "not measured". A freeze that was measured and
  // is not there is the zero time.
  var NO_TIME = '1970-01-01T00:00:00Z';

  function formatValue(val, fmt, fallback) {
    var missing = val === undefined || val === null || val === '';
    // A value the feed did not send is never shown as one: a fallback in the content is no measurement.
    if (missing) return fallback === '-' ? '-' : '미측정';
    if (val === NO_TIME) return '없음';
    // MF-09: never stringify plain objects/arrays to "[object Object]"
    if (typeof val === 'object') {
      return '미측정';
    }
    switch (fmt) {
      case 'num':
        return typeof val === 'number' && isFinite(val) ? val.toLocaleString('en-US') : String(val);
      case 'pct':
        return typeof val === 'number' && isFinite(val) ? val.toFixed(1).replace(/\.0$/, '') + '%' : String(val);
      case 'bool':
        return val ? 'true' : 'false';
      case 'iso':
        return String(val).replace('T', ' ').replace('Z', ' UTC');
      case 'str':
      default:
        return String(val);
    }
  }

  function renderTemplate(tpl, snap) {
    if (typeof tpl !== 'string') return '';
    return tpl.replace(TOKEN_RE, function (_m, pathStr, fmt, fallback) {
      var val = getPath(snap, pathStr);
      return formatValue(val, fmt || 'str', fallback);
    });
  }

  function resolveNodeText(node, field, snap) {
    if (!node || typeof node[field] !== 'string') return '';
    return renderTemplate(node[field], snap);
  }

  function compare(lhs, op, rhs) {
    switch (op) {
      case 'eq': return lhs === rhs;
      case 'ne': return lhs !== rhs;
      case 'gt': return typeof lhs === 'number' && lhs > rhs;
      case 'ge': return typeof lhs === 'number' && lhs >= rhs;
      case 'lt': return typeof lhs === 'number' && lhs < rhs;
      case 'le': return typeof lhs === 'number' && lhs <= rhs;
      default: return false;
    }
  }

  function evalStatus(node, snap, sim) {
    var rules = Array.isArray(node && node.statusRules) ? node.statusRules : [];
    for (var i = 0; i < rules.length; i += 1) {
      var r = rules[i];
      if (r.default === true) {
        return { kind: r.kind || 'ok', symbol: r.symbol || '✔', label: r.label || '정상' };
      }
      var w = r.when;
      if (!w) continue;
      var lhs;
      if (w.sim) {
        lhs = sim ? Boolean(sim[w.sim]) : false;
      } else if (w.path) {
        lhs = getPath(snap, w.path);
        if (lhs === undefined || lhs === null) return { kind: 'warn', symbol: '◐', label: '미측정' };
      } else {
        continue;
      }
      if (compare(lhs, w.op || 'eq', w.value)) {
        return { kind: r.kind || 'ok', symbol: r.symbol || '✔', label: r.label || '정상' };
      }
    }
    return { kind: 'ok', symbol: '✔', label: '정상' };
  }

  function evalKpis(node, snap) {
    var list = Array.isArray(node && node.kpis) ? node.kpis : [];
    return list.map(function (k) {
      return {
        label: k.label || '',
        val: renderTemplate(k.val || '', snap)
      };
    });
  }

  function evalEvidence(node, snap) {
    var ev = (node && node.evidence) || {};
    return {
      measured: renderTemplate(ev.measured || '', snap),
      projected: renderTemplate(ev.projected || '', snap)
    };
  }

  KC.bindings = {
    getPath: getPath,
    formatValue: formatValue,
    renderTemplate: renderTemplate,
    resolveNodeText: resolveNodeText,
    evalStatus: evalStatus,
    evalKpis: evalKpis,
    evalEvidence: evalEvidence
  };
})(window);
