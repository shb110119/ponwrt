'use strict';
'require view';
'require poll';
'require rpc';
'require ui';

var callNpuStatus = rpc.declare({ object: 'luci.airoha_npu', method: 'getStatus' });
var callPpeEntries = rpc.declare({ object: 'luci.airoha_npu', method: 'getPpeEntries' });
var callFrameEngine = rpc.declare({ object: 'luci.airoha_npu', method: 'getFrameEngine' });
var callSetGovernor = rpc.declare({ object: 'luci.airoha_npu', method: 'setGovernor', params: ['governor'] });
var callSetMinFreq = rpc.declare({ object: 'luci.airoha_npu', method: 'setMinFreq', params: ['freq'] });
var callSetMaxFreq = rpc.declare({ object: 'luci.airoha_npu', method: 'setMaxFreq', params: ['freq'] });
var callSetOverclock = rpc.declare({ object: 'luci.airoha_npu', method: 'setOverclock', params: ['freq_mhz'] });

/*
 * Scoped stylesheet prefixed with .anpu- so it never leaks into other LuCI
 * pages. Every CSS custom property carries an explicit fallback so borders,
 * badges, progress bars, and toggles stay crisp across Argon (light & dark),
 * Bootstrap, and Material themes.
 */
var viewCSS = '\
.anpu-root{display:flex;flex-direction:column;gap:14px;min-width:0;box-sizing:border-box}\
.anpu-root *{box-sizing:border-box}\
.anpu-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-variant-numeric:tabular-nums}\
.anpu-num{font-variant-numeric:tabular-nums}\
.anpu-sec-pad{padding:var(--field-gap,0px) var(--section-inset,0px)}\
.anpu-hdr{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}\
.anpu-hdr-left{display:flex;align-items:center;gap:10px;min-width:0;flex:1}\
.anpu-hdr-title{font-size:17px;font-weight:700;margin:0!important;padding:0!important;background:none!important;box-shadow:none!important;width:auto!important;display:inline-block!important;line-height:1.3!important;color:var(--text-color-highest,#111)}\
.anpu-hdr-sub{font-size:12px;color:var(--text-color-medium,#64748b);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\
.anpu-hdr-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}\
.anpu-pill-grp{display:inline-flex;align-items:center;padding:2px;border-radius:7px;border:1px solid var(--control-border,var(--border-color-medium,#cbd5e1));background:var(--background-color-medium,#f1f5f9);gap:2px}\
.anpu-pill{border:0!important;background:transparent!important;color:var(--text-color-medium,#475569)!important;padding:4px 9px!important;height:26px!important;min-height:26px!important;line-height:1!important;font-size:12px!important;font-weight:600;border-radius:5px!important;cursor:pointer;margin:0!important;white-space:nowrap;box-shadow:none!important;outline:none!important}\
.anpu-pill-on{background:var(--primary-color-high,#2563eb)!important;color:var(--on-primary-color,#fff)!important}\
.anpu-btn{display:inline-flex;align-items:center;gap:5px;padding:0 11px!important;height:30px!important;min-height:30px!important;line-height:1!important;font-size:12px!important;font-weight:500;border-radius:6px!important;border:1px solid var(--control-border,var(--border-color-medium,#cbd5e1))!important;background:var(--background-color-high,#fff)!important;color:var(--text-color-high,#1e293b)!important;cursor:pointer;margin:0!important;white-space:nowrap;box-shadow:none!important;outline:none!important}\
.anpu-btn:hover{border-color:var(--primary-color-medium,#3b82f6)!important}\
.anpu-btn-on{background:var(--primary-color-high,#2563eb)!important;border-color:var(--primary-color-high,#2563eb)!important;color:var(--on-primary-color,#fff)!important}\
.anpu-badge{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;white-space:nowrap;line-height:1.3}\
.anpu-badge-ok{background:var(--success-color-high,#16a34a);color:var(--on-success-color,#fff)}\
.anpu-badge-warn{background:var(--warn-color-high,#d97706);color:var(--on-warn-color,#fff)}\
.anpu-badge-err{background:var(--error-color-high,#dc2626);color:var(--on-error-color,#fff)}\
.anpu-badge-wifi{background:#9333ea;color:#fff}\
.anpu-badge-npu{background:var(--primary-color-high,#2563eb);color:var(--on-primary-color,#fff)}\
.anpu-badge-off{background:var(--background-color-medium,#f1f5f9);border:1px solid var(--border-color-medium,#cbd5e1);color:var(--text-color-medium,#64748b)}\
.anpu-dot{width:7px;height:7px;border-radius:50%;display:inline-block;flex-shrink:0}\
.anpu-live-dot{animation:anpuPulse 1.8s ease-in-out infinite}\
@keyframes anpuPulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.85)}}\
@keyframes anpuDash{from{stroke-dashoffset:24}to{stroke-dashoffset:0}}\
.anpu-flow-line{stroke-dasharray:6 6;animation:anpuDash var(--anpu-spd,1.1s) linear infinite}\
.anpu-paused .anpu-flow-line,.anpu-paused .anpu-live-dot{animation-play-state:paused}\
.anpu-grid-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:stretch}\
.anpu-grid-4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;align-items:stretch}\
.anpu-grid-3-2{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(0,1fr);gap:12px;align-items:stretch}\
.anpu-card{background:var(--background-color-high,#fff);border:1px solid var(--border-color-medium,#cbd5e1);border-radius:10px;padding:13px 15px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;min-width:0}\
.anpu-card-hdr{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:8px;border-bottom:1px solid var(--border-color-low,#e2e8f0)}\
.anpu-card-title{font-size:13.5px;font-weight:700;color:var(--text-color-highest,#0f172a)}\
.anpu-muted{color:var(--text-color-medium,#64748b)}\
.anpu-text{color:var(--text-color-high,#1e293b)}\
.anpu-kpi-val{font-size:21px;font-weight:700;line-height:1.15;color:var(--text-color-highest,#0f172a)}\
.anpu-bar-track{width:100%;height:7px;border-radius:999px;background:var(--background-color-medium,#e2e8f0);overflow:hidden;display:flex}\
.anpu-bar-fill{height:100%;transition:width .4s ease}\
.anpu-dl{margin:0;padding:0;list-style:none}\
.anpu-dl-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;padding:7px 0;border-bottom:1px solid var(--border-color-low,#e2e8f0);font-size:12px}\
.anpu-dl-row:last-child{border-bottom:0;padding-bottom:0}\
.anpu-ctrl-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}\
.anpu-ctrl-lbl{display:flex;flex-direction:column;gap:4px;font-size:11.5px;color:var(--text-color-medium,#64748b)}\
.anpu-ctrl-lbl select{width:100%!important;min-width:0!important;height:32px!important;min-height:32px!important;padding:0 24px 0 8px!important;font-size:12px!important;margin:0!important}\
.anpu-oc-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding-top:8px;border-top:1px solid var(--border-color-low,#e2e8f0);font-size:12px}\
.anpu-oc-inp{width:86px!important;min-width:74px!important;height:30px!important;min-height:30px!important;padding:0 8px!important;font-size:12px!important;margin:0!important}\
.anpu-topo-stage{position:relative;width:100%;min-width:700px;height:372px;border-radius:10px;border:1px solid var(--border-color-medium,#cbd5e1);background:var(--background-color-medium,#f8fafc);overflow:hidden}\
.anpu-topo-svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}\
.anpu-topo-col{position:absolute;top:14px;bottom:14px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;z-index:2}\
.anpu-topo-col-l{left:14px;width:184px;justify-content:center;gap:18px}\
.anpu-topo-col-l-soc{left:14px;width:184px}\
.anpu-topo-col-c{left:50%;transform:translateX(-50%);width:228px}\
.anpu-topo-col-r{right:14px;width:214px}\
.anpu-node{background:var(--background-color-high,#fff);border:1px solid var(--border-color-medium,#cbd5e1);border-radius:8px;padding:8px 10px;cursor:pointer;transition:border-color .15s,box-shadow .15s,opacity .15s;min-width:0}\
.anpu-node:hover{border-color:var(--primary-color-medium,#3b82f6)}\
.anpu-node-sel{border-color:var(--primary-color-high,#2563eb)!important;box-shadow:0 0 0 2px rgba(37,99,235,.22)}\
.anpu-node-dim{opacity:.38}\
.anpu-insp{border-radius:8px;border:1px solid var(--border-color-medium,#cbd5e1);background:var(--background-color-medium,#f8fafc);padding:8px 12px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;font-size:12px}\
.anpu-topo-desk{display:block;overflow-x:auto}\
.anpu-topo-mob{display:none;border-radius:10px;border:1px solid var(--border-color-medium,#cbd5e1);background:var(--background-color-medium,#f8fafc);padding:10px;gap:8px;flex-direction:column}\
.anpu-trend-box{position:relative;width:100%;height:205px;border-radius:8px;border:1px solid var(--border-color-medium,#cbd5e1);background:var(--background-color-medium,#f8fafc);padding:6px}\
.anpu-trend-canvas{width:100%;height:100%;display:block}\
.anpu-band-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px}\
.anpu-band-card{border-radius:8px;border:1px solid var(--border-color-medium,#cbd5e1);background:var(--background-color-medium,#f8fafc);padding:8px 10px;display:flex;flex-direction:column;gap:4px}\
.anpu-pse-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}\
.anpu-pse-cell{border-radius:7px;border:1px solid var(--border-color-medium,#cbd5e1);background:var(--background-color-medium,#f8fafc);padding:6px 8px;font-size:11.5px;min-width:0}\
.anpu-pse-hot{border-color:var(--error-color-high,#dc2626)!important;background:rgba(220,38,38,.08)}\
.anpu-search{height:30px!important;min-height:30px!important;padding:0 10px!important;font-size:12px!important;width:200px!important;min-width:150px!important;border-radius:6px!important;border:1px solid var(--control-border,var(--border-color-medium,#cbd5e1))!important;margin:0!important}\
.anpu-tbl-wrap{overflow-x:auto;border:1px solid var(--border-color-medium,#cbd5e1);border-radius:8px}\
.anpu-tbl{width:100%!important;min-width:680px;margin:0!important;border:0!important;border-collapse:collapse!important;box-shadow:none!important}\
.anpu-tbl th,.anpu-tbl td{text-align:left!important;padding:8px 10px!important;font-size:12px;vertical-align:middle!important;border-left:0!important;border-right:0!important}\
.anpu-tbl thead th{background:var(--background-color-medium,#f8fafc)!important;color:var(--text-color-medium,#64748b)!important;font-size:11.5px;font-weight:600;white-space:nowrap;border-bottom:1px solid var(--border-color-medium,#cbd5e1)!important}\
.anpu-tbl tbody td{border-top:1px solid var(--border-color-low,#e2e8f0)!important}\
.anpu-tbl tbody tr:hover td{background:var(--background-color-medium,rgba(0,0,0,.025))}\
.anpu-tbl .anpu-r{text-align:right!important;white-space:nowrap}\
.anpu-mob-list{display:none;flex-direction:column;gap:8px}\
.anpu-mob-card{border-radius:8px;border:1px solid var(--border-color-medium,#cbd5e1);background:var(--background-color-medium,#f8fafc);padding:9px 10px;display:flex;flex-direction:column;gap:5px;font-size:12px}\
.anpu-click{cursor:pointer}\
.anpu-nowrap{white-space:nowrap}\
.anpu-break{word-break:break-word;overflow-wrap:anywhere}\
@media (max-width: 960px){\
  .anpu-grid-2,.anpu-grid-3-2{grid-template-columns:1fr}\
  .anpu-grid-4{grid-template-columns:repeat(2,minmax(0,1fr))}\
}\
@media (max-width: 767px){\
  .anpu-topo-desk,.anpu-tbl-wrap{display:none!important}\
  .anpu-topo-mob,.anpu-mob-list{display:flex!important}\
  .anpu-ctrl-grid{grid-template-columns:1fr}\
  .anpu-search{width:100%!important}\
  .anpu-kpi-val{font-size:18px}\
}\
';

/* ── Runtime state across polls (all deltas calculated client-side at 0 router cost) ── */
var _st = {
	pollSec: 5,
	paused: false,
	topoMode: 'clients',    // 'clients' | 'soc'
	focusedClient: null,    // MAC string or null
	selectedSocNode: 'ppe',
	chartMode: 'mbps',      // 'mbps' | 'pps' | 'buf'
	bottomView: 'clients',  // 'clients' | 'flows'
	typeFilter: 'ALL',      // 'ALL' | 'IPv4' | 'IPv6' | 'IBSS'
	boundOnly: false,
	query: '',
	lastTs: 0,
	prevFe: null,
	prevCpuStat: null,
	prevFlowBytes: {},
	prevStaBytes: {},
	prevBandStats: {},
	history: { hw: [], cpu: [], ppsHw: [], ppsCpu: [], pse: [], qdma: [] },
	latest: { st: {}, ppe: {}, fe: {}, metrics: null, clients: [], flowRates: {} },
	pollFn: null
};

var PSE_PORT_MAP = ['CDM1', 'GDM1', 'GDM2', 'GDM3', 'PPE1', 'CDM2', 'CDM3', 'CDM4', 'PPE2', 'GDM4'];
var OC_TESTED_MHZ = 1400;

/* ── Formatting & IPv6 Helpers ── */
function expandIPv6(ip) {
	if (!ip || ip.indexOf(':') === -1) return '';
	var s = ip.toLowerCase().trim();
	var pct = s.indexOf('%');
	if (pct !== -1) s = s.slice(0, pct);
	var halves = s.split('::');
	if (halves.length > 2) return '';
	var left = halves[0] ? halves[0].split(':') : [];
	var right = (halves.length === 2 && halves[1]) ? halves[1].split(':') : [];
	var fill = halves.length === 2 ? (8 - left.length - right.length) : 0;
	if (fill < 0) return '';
	var groups = left.slice();
	for (var i = 0; i < fill; i++) groups.push('0');
	groups = groups.concat(right);
	if (groups.length !== 8) return '';
	return groups.map(function(g) { return ('0000' + g).slice(-4); }).join(':');
}

function compressIPv6(ip) {
	var full = expandIPv6(ip);
	if (!full) return ip || '';
	var groups = full.split(':').map(function(g) { return g.replace(/^0+/, '') || '0'; });
	var bestStart = -1, bestLen = 0, curStart = -1, curLen = 0;
	for (var i = 0; i < 8; i++) {
		if (groups[i] === '0') {
			if (curStart === -1) curStart = i;
			curLen++;
			if (curLen > bestLen) { bestStart = curStart; bestLen = curLen; }
		} else {
			curStart = -1; curLen = 0;
		}
	}
	if (bestLen < 2) return groups.join(':');
	return groups.slice(0, bestStart).join(':') + '::' + groups.slice(bestStart + bestLen).join(':');
}

function formatFlowEndpoint(ep) {
	if (!ep) return '';
	var parts = ep.split(':');
	if (parts.length === 9) return '[' + compressIPv6(parts.slice(0, 8).join(':')) + ']:' + parts[8];
	if (parts.length === 8) return compressIPv6(ep);
	return ep;
}

function formatPpeFlow(flow) {
	if (!flow) return '-';
	var arrow = flow.indexOf('->');
	if (arrow === -1) return formatFlowEndpoint(flow);
	return formatFlowEndpoint(flow.slice(0, arrow)) + ' \u2192 ' + formatFlowEndpoint(flow.slice(arrow + 2));
}

function buildNeighMap(raw) {
	var out = {};
	if (!raw || typeof raw !== 'object') return out;
	Object.keys(raw).forEach(function(ip) {
		var full = expandIPv6(ip);
		if (full && raw[ip]) out[full] = raw[ip].toLowerCase();
	});
	return out;
}

function extractEndpointIPs(flowStr) {
	var out = [];
	if (!flowStr) return out;
	flowStr.split('->').forEach(function(ep) {
		var parts = ep.split(':');
		if (parts.length === 9) {
			var f = expandIPv6(parts.slice(0, 8).join(':'));
			if (f) out.push(f);
		} else if (parts.length === 2 && parts[0].indexOf('.') !== -1) {
			out.push(parts[0]);
		}
	});
	return out;
}

function extractOrigSrcIPv6(entry) {
	var orig = entry.orig || '';
	var arrow = orig.indexOf('->');
	if (arrow <= 0) return '';
	var src = orig.slice(0, arrow);
	var parts = src.split(':');
	if (parts.length === 9) src = parts.slice(0, 8).join(':');
	return expandIPv6(src);
}

function fmtFreq(khz) { return (!khz || khz === 0) ? _('N/A') : (khz / 1000).toFixed(0) + ' MHz'; }

function fmtRate(mbps) {
	if (!mbps || mbps < 0.005) return '0 Mbps';
	if (mbps >= 1000) return (mbps / 1000).toFixed(2) + ' Gbps';
	if (mbps >= 10) return mbps.toFixed(1) + ' Mbps';
	if (mbps >= 0.1) return mbps.toFixed(2) + ' Mbps';
	return (mbps * 1000).toFixed(0) + ' Kbps';
}

function fmtK(n) {
	if (!n || n === 0) return '0';
	if (n >= 1e9) return (n / 1e9).toFixed(2) + 'G';
	if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
	if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
	return Math.round(n).toString();
}

function fmtBytes(b) {
	if (!b || b === 0) return '0 B';
	if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GiB';
	if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MiB';
	if (b >= 1024) return (b / 1024).toFixed(1) + ' KiB';
	return Math.round(b) + ' B';
}

function calcTotalMem(regions) {
	var totalBytes = 0;
	(regions || []).forEach(function(r) {
		if (r.bytes && r.bytes > 0) { totalBytes += r.bytes; return; }
		var m = (r.size || '').match(/([\d.]+)\s*(KiB|MiB|GiB)/i);
		if (m) {
			var s = parseFloat(m[1]), u = m[2][0].toUpperCase();
			totalBytes += u === 'G' ? s * 1073741824 : u === 'M' ? s * 1048576 : s * 1024;
		}
	});
	if (totalBytes <= 0) return '0 KiB';
	if (totalBytes >= 1048576) {
		var mib = totalBytes / 1048576;
		return (Math.abs(mib - Math.round(mib)) < 0.05 ? Math.round(mib) : mib.toFixed(1)) + ' MiB';
	}
	return Math.round(totalBytes / 1024) + ' KiB';
}

function formatMemSummary(st) {
	var npuR = Array.isArray(st.memory_regions) ? st.memory_regions : [];
	var qdmaR = Array.isArray(st.qdma_regions) ? st.qdma_regions : [];
	var parts = [];
	if (npuR.length > 0) parts.push('NPU: ' + _('%s (%d regions)').format(calcTotalMem(npuR), npuR.length));
	if (qdmaR.length > 0) parts.push('QDMA: ' + calcTotalMem(qdmaR) + (st.qdma_pool_profile ? ' [' + st.qdma_pool_profile + ']' : ''));
	else if (st.qdma_pool_profile) parts.push('QDMA: ' + st.qdma_pool_profile);
	return parts.length ? parts.join(' | ') : _('N/A');
}

function formatPpeEth(entry, smacMap, neighMap) {
	var eth = entry.eth || '';
	if (!eth || eth === '00:00:00:00:00:00->00:00:00:00:00:00') return { text: '-', title: '', macs: [] };
	if (eth.indexOf('unknown->') === 0) {
		var dst = eth.slice('unknown->'.length).toLowerCase();
		if (dst === '00:00:00:00:00:00' && entry.state !== 'BND') {
			return { text: '-', title: _('Unbound IPv6 candidate slot'), macs: [] };
		}
		var sid = entry.smac_id;
		if (sid === 15) {
			var srcV6 = extractOrigSrcIPv6(entry);
			if (srcV6 && neighMap && neighMap[srcV6]) {
				return {
					text: neighMap[srcV6] + ' \u2192 ' + dst,
					title: 'smac_id=15 (' + _('resolved via IPv6 neighbor table') + ')',
					macs: [neighMap[srcV6], dst]
				};
			}
			return {
				text: _('orig') + ' \u2192 ' + dst,
				title: 'smac_id=15 (' + _('preserve original source MAC') + ')',
				macs: [dst]
			};
		}
		if (sid >= 0 && smacMap && smacMap[String(sid)] && smacMap[String(sid)].mac) {
			var info = smacMap[String(sid)];
			return {
				text: info.mac + ' \u2192 ' + dst,
				title: 'smac_id=' + sid + ' (' + info.name + ')',
				macs: [info.mac.toLowerCase(), dst]
			};
		}
		if (sid >= 0) return { text: 'smac#' + sid + ' \u2192 ' + dst, title: 'smac_id=' + sid, macs: [dst] };
	}
	var p = eth.toLowerCase().split('->');
	return { text: eth.replace('->', ' \u2192 '), title: '', macs: p.length === 2 ? p : [] };
}

function socLabel(soc) {
	if (soc === 'an7583') return 'AN7583';
	if (soc === 'en7581') return 'AN7581';
	if (soc === 'en7523') return 'EN7523';
	return _('Unknown');
}

function clearNode(el) {
	while (el && el.firstChild) el.removeChild(el.firstChild);
}

function deltaU(cur, prev) {
	cur = Number(cur) || 0;
	prev = Number(prev) || 0;
	return cur >= prev ? (cur - prev) : 0;
}

function pushHist(arr, v) {
	arr.push(v);
	if (arr.length > 60) arr.shift();
}

/* ── Real-Time Delta Engine (computes rates, offload %, softirq %, per-client traffic) ── */
function processSnapshot(st, ppe, fe) {
	var now = Date.now();
	var dt = _st.lastTs > 0 ? Math.max(0.5, (now - _st.lastTs) / 1000) : 0;
	var prevFe = _st.prevFe;
	var smacMap = st.smac_map || {};
	var neighMap = buildNeighMap(ppe.v6_neigh);
	var entries = Array.isArray(ppe.entries) ? ppe.entries : [];

	// 1. Per-flow live byte rates (Δbytes / Δt)
	var nextFlowBytes = {};
	var flowRates = {};
	var ppeHwMbps = 0;
	var v4Cnt = 0, v6Cnt = 0, ibssCnt = 0;

	entries.forEach(function(e) {
		var key = e.index + '|' + (e.orig || '');
		var b = Number(e.bytes) || 0;
		nextFlowBytes[key] = b;
		var mbps = 0;
		if (dt > 0 && _st.prevFlowBytes[key] !== undefined) {
			mbps = (deltaU(b, _st.prevFlowBytes[key]) * 8) / (dt * 1e6);
		}
		flowRates[key] = mbps;
		if (e.state === 'BND') {
			ppeHwMbps += mbps;
			if ((e.type || '').indexOf('IPv6') !== -1) v6Cnt++;
			else v4Cnt++;
		}
	});
	if (st.intra_bss && st.intra_bss.installed > 0) ibssCnt = st.intra_bss.installed;

	// 2. Per-GDM, per-LAN-port & WAN live Mbps + pps
	var gdmRates = {};
	var totalPpsK = 0;
	var wifiBandsCur = Array.isArray(fe && fe.wifi_bands) ? fe.wifi_bands : [];
	var wifiBandsPre = Array.isArray(prevFe && prevFe.wifi_bands) ? prevFe.wifi_bands : [];
	var wifiTxPktCur = 0, wifiTxPktPre = 0;
	wifiBandsCur.forEach(function(b) { wifiTxPktCur += (b.tx_packets || 0); });
	wifiBandsPre.forEach(function(b) { wifiTxPktPre += (b.tx_packets || 0); });

	[1, 2, 3, 4].forEach(function(id) {
		var k = 'gdm' + id;
		var cur = (fe && fe[k]) || {};
		var pre = (prevFe && prevFe[k]) || null;
		var txM = 0, rxM = 0, pps = 0;
		var txPkt = cur.tx || 0, rxPkt = cur.rx || 0;
		if (id === 3 && txPkt === 0 && wifiTxPktCur > 0) txPkt = wifiTxPktCur;
		if (dt > 0 && pre) {
			txM = (deltaU(cur.tx_bytes, pre.tx_bytes) * 8) / (dt * 1e6);
			rxM = (deltaU(cur.rx_bytes, pre.rx_bytes) * 8) / (dt * 1e6);
			var dTxP = (id === 3 && (cur.tx || 0) === 0 && wifiTxPktCur > 0)
				? deltaU(wifiTxPktCur, wifiTxPktPre)
				: deltaU(cur.tx, pre.tx);
			pps = (dTxP + deltaU(cur.rx, pre.rx)) / dt;
		}
		gdmRates[id] = { txMbps: txM, rxMbps: rxM, pps: pps, tx: txPkt, rx: rxPkt, drop: (cur.tx_drop || 0) + (cur.rx_drop || 0) };
		totalPpsK += pps / 1000;
	});

	var lanPortRates = {};
	var lpCur = (fe && fe.lan_ports) || {}, lpPre = (prevFe && prevFe.lan_ports) || {};
	Object.keys(lpCur).forEach(function(p) {
		var cur = lpCur[p] || {}, pre = lpPre[p] || null;
		var downM = 0, upM = 0;
		if (dt > 0 && pre) {
			// On a router LAN port: tx_bytes = router->client (downlink), rx_bytes = client->router (uplink)
			downM = (deltaU(cur.tx_bytes, pre.tx_bytes) * 8) / (dt * 1e6);
			upM = (deltaU(cur.rx_bytes, pre.rx_bytes) * 8) / (dt * 1e6);
		}
		lanPortRates[p] = { downMbps: downM, upMbps: upM, totalBytes: (cur.rx_bytes || 0) + (cur.tx_bytes || 0) };
	});

	var wanCur = (fe && fe.wan) || {};
	var wanPre = (prevFe && prevFe.wan) || null;
	var wanDownMbps = 0, wanUpMbps = 0;
	if (dt > 0 && wanPre && wanCur.iface === wanPre.iface) {
		wanDownMbps = (deltaU(wanCur.rx_bytes, wanPre.rx_bytes) * 8) / (dt * 1e6);
		wanUpMbps = (deltaU(wanCur.tx_bytes, wanPre.tx_bytes) * 8) / (dt * 1e6);
	}

	// 3. CDM live offload % and HW vs CPU throughput split
	var cdm1C = (fe && fe.cdm1) || {}, cdm2C = (fe && fe.cdm2) || {};
	var cdm1P = (prevFe && prevFe.cdm1) || null, cdm2P = (prevFe && prevFe.cdm2) || null;
	var dCpuPkt = 0, dHwfPkt = 0;
	if (dt > 0 && cdm1P && cdm2P) {
		dCpuPkt = deltaU(cdm1C.rx_cpu, cdm1P.rx_cpu) + deltaU(cdm2C.rx_cpu, cdm2P.rx_cpu);
		dHwfPkt = deltaU(cdm1C.rx_hwf, cdm1P.rx_hwf) + deltaU(cdm2C.rx_hwf, cdm2P.rx_hwf);
	}
	var cdmCumCpu = (cdm1C.rx_cpu || 0) + (cdm2C.rx_cpu || 0);
	var cdmCumHwf = (cdm1C.rx_hwf || 0) + (cdm2C.rx_hwf || 0);
	var cdmLivePct = (dCpuPkt + dHwfPkt) > 0
		? (dHwfPkt / (dCpuPkt + dHwfPkt)) * 100
		: ((cdmCumCpu + cdmCumHwf) > 0 ? (cdmCumHwf / (cdmCumCpu + cdmCumHwf)) * 100 : 100);

	var wifiTotalMbps = gdmRates[3].txMbps + gdmRates[3].rxMbps;
	var wanTotalMbps = wanDownMbps + wanUpMbps;
	var gdmSumMbps = (gdmRates[1].txMbps + gdmRates[1].rxMbps + gdmRates[2].txMbps + gdmRates[2].rxMbps + gdmRates[3].txMbps + gdmRates[3].rxMbps + gdmRates[4].txMbps + gdmRates[4].rxMbps) / 2;
	var totalMbps = Math.max(wanTotalMbps, ppeHwMbps, wifiTotalMbps, gdmSumMbps);
	var hwMbps = Math.min(totalMbps, Math.max(ppeHwMbps, totalMbps * (cdmLivePct / 100)));
	var cpuMbps = Math.max(0, totalMbps - hwMbps);
	var offloadPct = totalMbps > 0.01 ? (hwMbps / totalMbps) * 100 : cdmLivePct;

	// 4. CPU softirq % from /proc/stat delta
	var cpuStat = (fe && fe.cpu_stat) || null;
	var sirqPct = 0, cpuBusyPct = 0;
	if (cpuStat && _st.prevCpuStat && cpuStat.total > _st.prevCpuStat.total) {
		var dTot = cpuStat.total - _st.prevCpuStat.total;
		var dIdle = deltaU(cpuStat.idle, _st.prevCpuStat.idle);
		var dSirq = deltaU(cpuStat.softirq, _st.prevCpuStat.softirq);
		sirqPct = (dSirq / dTot) * 100;
		cpuBusyPct = ((dTot - dIdle) / dTot) * 100;
	}

	// 5. PSE & QDMA0 buffer occupancy + total drops
	var pseUsed = (fe && fe.pse_used) || 0;
	var pseFree = (fe && fe.pse_free) || 0;
	var psePct = (pseUsed + pseFree) > 0 ? (pseUsed / (pseUsed + pseFree)) * 100 : 0;
	var q0 = (fe && fe.qdma0) || null;
	var q0Pct = (q0 && q0.total > 0) ? ((q0.total - q0.free) / q0.total) * 100 : 0;
	var psePorts = Array.isArray(fe && fe.pse_ports) ? fe.pse_ports : [];
	var totalDrops = 0;
	psePorts.forEach(function(p) { if (p.port !== 7) totalDrops += (p.drops || 0); });
	var p7 = psePorts[7] || { iq: 0, oq: 0, drops: 0, stalled: false };

	// 6. Wi-Fi band live retry deltas
	var wifiBands = Array.isArray(fe && fe.wifi_bands) ? fe.wifi_bands : [];
	var nextBandStats = {};
	var enrichedBands = wifiBands.map(function(b) {
		var bk = b.band + '|' + b.iface;
		nextBandStats[bk] = { tp: b.tx_packets || 0, tr: b.tx_retries || 0 };
		var preB = _st.prevBandStats[bk];
		var retryPct = null;
		if (preB) {
			var dtp = deltaU(b.tx_packets, preB.tp);
			var dtr = deltaU(b.tx_retries, preB.tr);
			if (dtp + dtr > 0) retryPct = (dtr / (dtp + dtr)) * 100;
		}
		if (retryPct === null && ((b.tx_packets || 0) + (b.tx_retries || 0)) > 0) {
			retryPct = ((b.tx_retries || 0) / ((b.tx_packets || 0) + (b.tx_retries || 0))) * 100;
		}
		return Object.assign({}, b, { liveRetryPct: retryPct });
	});

	// 7. Per-client real-time aggregation (dhcp/fdb/neigh + wifi stations + LAN port MIB + PPE BND flows)
	var clientsMeta = (ppe && ppe.clients_meta) || {};
	var wifiStations = Array.isArray(fe && fe.wifi_stations) ? fe.wifi_stations : [];
	var routerMacs = {};
	Object.keys(smacMap).forEach(function(k) {
		if (smacMap[k] && smacMap[k].mac) routerMacs[smacMap[k].mac.toLowerCase()] = true;
	});

	var clientMap = {};
	var ipToMac = {};
	function ensureClient(mac) {
		mac = (mac || '').toLowerCase();
		if (!mac || routerMacs[mac]) return null;
		if (!clientMap[mac]) {
			clientMap[mac] = {
				mac: mac, name: '', ip: '', port: '', speed: 0, online: false,
				band: '', signal: 0, txBitrate: 0,
				downMbps: 0, upMbps: 0, hwMbps: 0, staMbps: 0,
				bndCnt: 0, flowCnt: 0, totalBytes: 0,
				hasWed: false, hasIbss: false, hasUnb: false
			};
		}
		return clientMap[mac];
	}

	Object.keys(clientsMeta).forEach(function(mac) {
		var m = clientsMeta[mac];
		var c = ensureClient(mac);
		if (!c) return;
		if (m.name) c.name = m.name;
		if (m.ip) { c.ip = m.ip; ipToMac[m.ip] = mac; }
		if (m.port) c.port = m.port;
		if (m.speed) c.speed = m.speed;
		if (m.online) c.online = true;
	});
	Object.keys(neighMap).forEach(function(v6) {
		var mac = neighMap[v6];
		if (mac && !routerMacs[mac] && clientMap[mac]) ipToMac[v6] = mac;
	});

	var nextStaBytes = {};
	wifiStations.forEach(function(s) {
		var mac = (s.mac || '').toLowerCase();
		var c = ensureClient(mac);
		if (!c) return;
		c.online = true;
		c.band = s.band || c.band;
		c.port = s.iface || c.port;
		c.signal = s.signal || 0;
		c.txBitrate = s.tx_bitrate || 0;
		c.hasWed = !!(fe && fe.wed_active);
		nextStaBytes[mac] = { rx: s.rx_bytes || 0, tx: s.tx_bytes || 0 };
		if (dt > 0 && _st.prevStaBytes[mac]) {
			// On AP, tx_bytes = router->client (downlink), rx_bytes = client->router (uplink)
			var staDown = (deltaU(s.tx_bytes, _st.prevStaBytes[mac].tx) * 8) / (dt * 1e6);
			var staUp = (deltaU(s.rx_bytes, _st.prevStaBytes[mac].rx) * 8) / (dt * 1e6);
			c.downMbps += staDown;
			c.upMbps += staUp;
			c.staMbps += staDown + staUp;
		}
		c.totalBytes = Math.max(c.totalBytes, (s.rx_bytes || 0) + (s.tx_bytes || 0));
	});

	// Attribute PPE flows to real LAN clients by checking orig IPs, new_flow IPs, and eth MACs
	entries.forEach(function(e) {
		var key = e.index + '|' + (e.orig || '');
		var mbps = flowRates[key] || 0;
		var ethObj = formatPpeEth(e, smacMap, neighMap);
		var matchedMac = null;
		for (var i = 0; i < ethObj.macs.length; i++) {
			if (clientMap[ethObj.macs[i]]) { matchedMac = ethObj.macs[i]; break; }
		}
		if (!matchedMac) {
			var ips = extractEndpointIPs(e.orig).concat(extractEndpointIPs(e.new_flow));
			for (var j = 0; j < ips.length; j++) {
				if (ipToMac[ips[j]]) { matchedMac = ipToMac[ips[j]]; break; }
			}
		}
		if (!matchedMac) return;
		var c = ensureClient(matchedMac);
		if (!c) return;
		c.flowCnt++;
		if (e.state === 'BND') {
			c.online = true;
			c.bndCnt++;
			c.hwMbps += mbps;
			if (!c.band && mbps > 0) {
				var isSrc = (e.orig || '').indexOf(c.ip + ':') === 0;
				if (isSrc) c.upMbps += mbps; else c.downMbps += mbps;
			}
			c.totalBytes += (Number(e.bytes) || 0);
			if (e.smac_id === 15 && c.band) c.hasIbss = true;
		} else {
			c.hasUnb = true;
		}
	});

	// Attribute lossless 64-bit wired LAN port hardware speeds to wired clients on that port
	// when PPE per-flow byte counters are 0 (e.g. MT7916 98K NPU firmware).
	var wiredByPort = {};
	Object.keys(clientMap).forEach(function(mac) {
		var c = clientMap[mac];
		if (c.online && !c.band && c.port && lanPortRates[c.port]) {
			if (!wiredByPort[c.port]) wiredByPort[c.port] = [];
			wiredByPort[c.port].push(c);
		}
	});
	Object.keys(wiredByPort).forEach(function(p) {
		var list = wiredByPort[p];
		var pr = lanPortRates[p];
		if (!pr || !list.length) return;
		var sumDown = 0, sumUp = 0;
		list.forEach(function(c) { sumDown += c.downMbps; sumUp += c.upMbps; });
		if (pr.downMbps > sumDown + 0.005 || pr.upMbps > sumUp + 0.005) {
			var remD = Math.max(0, pr.downMbps - sumDown);
			var remU = Math.max(0, pr.upMbps - sumUp);
			var weightSum = list.reduce(function(s, c) { return s + Math.max(1, c.bndCnt); }, 0);
			list.forEach(function(c) {
				var w = Math.max(1, c.bndCnt) / weightSum;
				c.downMbps += remD * w;
				c.upMbps += remU * w;
				if (c.totalBytes === 0 && list.length === 1) c.totalBytes = pr.totalBytes;
			});
		}
	});

	// Attribute NPU 98K RX offloaded Wi-Fi upload residual (bypasses station dump rx_bytes)
	var sumAllUp = 0, wifiBndClients = [];
	Object.keys(clientMap).forEach(function(mac) {
		var c = clientMap[mac];
		if (!c.online) return;
		sumAllUp += c.upMbps;
		if (c.band && c.bndCnt > 0) wifiBndClients.push(c);
	});
	if (wanUpMbps > sumAllUp + 0.02 && wifiBndClients.length > 0) {
		var remWifiUp = wanUpMbps - sumAllUp;
		var wbSum = wifiBndClients.reduce(function(s, c) { return s + c.bndCnt; }, 0);
		wifiBndClients.forEach(function(c) {
			c.upMbps += remWifiUp * (c.bndCnt / wbSum);
		});
	}

	var clients = Object.keys(clientMap).map(function(mac) {
		var c = clientMap[mac];
		var totalRate = Math.max(c.downMbps + c.upMbps, c.hwMbps);
		var displayName = c.name || c.ip || mac;
		var access = c.band
			? (c.band + ' Wi-Fi')
			: (c.port ? ((c.speed >= 2500 ? '2.5G ' : c.speed >= 1000 ? '1G ' : '') + c.port) : _('LAN'));
		var phy = c.band
			? ((c.signal ? c.signal + ' dBm' : '') + (c.txBitrate ? ' \u00b7 ' + c.txBitrate + 'M' : ''))
			: (c.speed > 0 ? (c.speed + 'M') : _('Wired'));
		var pathTone = 'off', pathLabel = _('Idle');
		if (totalRate > 0.05 || c.bndCnt > 0) {
			if (c.hasIbss) { pathTone = 'wifi'; pathLabel = _('Intra-BSS Offload'); }
			else if (c.band && (c.hasWed || c.bndCnt > 0)) { pathTone = 'wifi'; pathLabel = 'WED + NPU'; }
			else if (c.bndCnt > 0) { pathTone = 'ok'; pathLabel = _('PPE Hardware'); }
			else if (totalRate > 0.2) { pathTone = 'warn'; pathLabel = _('CPU Path'); }
		}
		var offloadRatio = c.bndCnt > 0 ? Math.max(offloadPct, 95) : 0;
		return Object.assign(c, {
			displayName: displayName, access: access, phy: phy,
			totalRate: totalRate, pathTone: pathTone, pathLabel: pathLabel,
			offloadRatio: offloadRatio
		});
	}).filter(function(c) {
		// Hide stale offline DHCP ghosts with no live connectivity or traffic
		return c.online || c.totalRate > 0.01 || c.bndCnt > 0;
	}).sort(function(a, b) {
		if (b.totalRate !== a.totalRate) return b.totalRate - a.totalRate;
		if (b.bndCnt !== a.bndCnt) return b.bndCnt - a.bndCnt;
		return b.totalBytes - a.totalBytes;
	});

	// Per-lane rates for non-overlapping Client Flow Topology
	var ppeLaneMbps = 0, npuLaneMbps = 0;
	clients.forEach(function(c) {
		if (c.pathTone === 'wifi') npuLaneMbps += c.totalRate;
		else if (c.pathTone === 'ok') ppeLaneMbps += c.totalRate;
	});
	if (ppeLaneMbps === 0 && npuLaneMbps === 0 && hwMbps > 0.05) ppeLaneMbps = hwMbps;

	// 8. Push rolling history
	var ppsRatio = totalMbps > 0.01 ? (hwMbps / totalMbps) : (cdmLivePct / 100);
	pushHist(_st.history.hw, hwMbps);
	pushHist(_st.history.cpu, cpuMbps);
	pushHist(_st.history.ppsHw, totalPpsK * ppsRatio);
	pushHist(_st.history.ppsCpu, totalPpsK * (1 - ppsRatio));
	pushHist(_st.history.pse, psePct);
	pushHist(_st.history.qdma, q0Pct);

	_st.lastTs = now;
	_st.prevFe = fe;
	_st.prevCpuStat = cpuStat;
	_st.prevFlowBytes = nextFlowBytes;
	_st.prevStaBytes = nextStaBytes;
	_st.prevBandStats = nextBandStats;

	var metrics = {
		totalMbps: totalMbps, hwMbps: hwMbps, cpuMbps: cpuMbps, offloadPct: offloadPct,
		ppeLaneMbps: ppeLaneMbps, npuLaneMbps: npuLaneMbps,
		wifiTotalMbps: wifiTotalMbps, wanDownMbps: wanDownMbps, wanUpMbps: wanUpMbps,
		wanIface: wanCur.iface || '', wanGdm: wanCur.gdm || 0,
		totalPpsK: totalPpsK, v4Cnt: v4Cnt, v6Cnt: v6Cnt, ibssCnt: ibssCnt,
		pseUsed: pseUsed, pseFree: pseFree, psePct: psePct, q0: q0, q0Pct: q0Pct,
		p7: p7, psePorts: psePorts, totalDrops: totalDrops,
		sirqPct: sirqPct, cpuBusyPct: cpuBusyPct,
		gdmRates: gdmRates, wifiBands: enrichedBands,
		smacMap: smacMap, neighMap: neighMap
	};

	_st.latest = { st: st, ppe: ppe, fe: fe, metrics: metrics, clients: clients, flowRates: flowRates };
}

/* ── CPU Controls (preserves all /etc/config/cpufreq & PLL overclock logic) ── */
function freqBarState(hw, min, max, pll) {
	var oc = pll > 0 && (pll * 1000) > max;
	return { freq: oc ? pll * 1000 : Math.min(hw || 0, max || 0), max: oc ? pll * 1000 : (max || 0), oc: oc };
}

function freqBarPct(s, min) {
	if (!(s.max > min)) return 0;
	return Math.max(2, Math.min(100, Math.round(((s.freq - min) / (s.max - min)) * 100)));
}

function freqBarLabel(s, pll) {
	return s.oc ? (pll + ' MHz (OC)') : fmtFreq(s.freq);
}

function showRpcWarning(r) {
	if (r && r.warning) ui.addNotification(null, E('p', {}, r.warning), 'warning');
}

function renderGovSelect(avail, active) {
	var gs = (avail || '').trim().split(/\s+/).filter(Boolean);
	if (!gs.length) return E('span', { 'class': 'anpu-muted' }, _('N/A'));
	var sel = E('select', { 'id': 'anpu-gov-sel', 'class': 'cbi-input-select' },
		gs.map(function(g) { return E('option', { 'value': g, 'selected': g === active ? '' : null }, g); }));
	var previous = sel.value;
	sel.addEventListener('change', function() {
		sel.disabled = true;
		callSetGovernor(sel.value).then(function(r) {
			if (r && r.error) { sel.value = previous; ui.addNotification(null, E('p', {}, _('Error: %s').format(r.error)), 'error'); }
			else { previous = sel.value; showRpcWarning(r); }
		}).catch(function(e) {
			sel.value = previous; ui.addNotification(null, E('p', {}, _('Could not set the governor: %s').format(e.message)), 'error');
		}).then(function() { sel.disabled = false; });
	});
	return sel;
}

function renderFreqSelect(kind, avail, cur) {
	var fs = (avail || '').trim().split(/\s+/).filter(Boolean);
	if (!fs.length) return E('span', { 'class': 'anpu-muted' }, _('N/A'));
	if (cur && fs.indexOf(String(parseInt(cur, 10))) < 0) {
		fs.push(String(parseInt(cur, 10)));
		fs.sort(function(a, b) { return parseInt(a, 10) - parseInt(b, 10); });
	}
	var isMin = kind === 'min';
	var setter = isMin ? callSetMinFreq : callSetMaxFreq;
	var sel = E('select', { 'id': 'anpu-' + kind + 'freq-sel', 'class': 'cbi-input-select' },
		fs.map(function(f) { return E('option', { 'value': f, 'selected': parseInt(f, 10) === parseInt(cur, 10) ? '' : null }, (parseInt(f, 10) / 1000).toFixed(0) + ' MHz'); }));
	var previous = sel.value;
	sel.addEventListener('change', function() {
		sel.disabled = true;
		setter(parseInt(sel.value, 10)).then(function(r) {
			if (r && r.error) {
				sel.value = previous;
				ui.addNotification(null, E('p', {}, (isMin ? _('Could not set the minimum frequency: %s') : _('Could not set the maximum frequency: %s')).format(r.error)), 'error');
			} else { previous = sel.value; showRpcWarning(r); }
		}).catch(function(e) {
			sel.value = previous;
			ui.addNotification(null, E('p', {}, (isMin ? _('Could not set the minimum frequency: %s') : _('Could not set the maximum frequency: %s')).format(e.message)), 'error');
		}).then(function() { sel.disabled = false; });
	});
	return sel;
}

function confirmHighFreq(mhz) {
	return new Promise(function(resolve) {
		ui.showModal(_('Confirm overclock'), [
			E('p', {}, _('%d MHz is above %d MHz, which is as far as this has been tested. The board may run unstable or stop responding until it is power cycled.').format(mhz, OC_TESTED_MHZ)),
			E('div', { 'class': 'right' }, [
				E('button', { 'class': 'cbi-button', 'click': function() { ui.hideModal(); resolve(false); } }, _('Cancel')),
				' ',
				E('button', { 'class': 'cbi-button cbi-button-negative', 'click': function() { ui.hideModal(); resolve(true); } }, _('Continue'))
			])
		]);
	});
}

function applyOverclock(btn, mhz) {
	btn.disabled = true;
	btn.textContent = _('Applying...');
	return callSetOverclock(mhz).then(function(r) {
		if (r && r.error) ui.addNotification(null, E('p', {}, _('Failed: %s').format(r.error)), 'error');
		else if (r && r.result === 'ok') ui.addNotification(null, E('p', {}, _('CPU set to %d MHz').format(r.actual_mhz)), 'info');
	}).catch(function(e) {
		ui.addNotification(null, E('p', {}, _('Overclock request failed: %s').format(e.message)), 'error');
	}).then(function() {
		btn.disabled = false;
		btn.textContent = _('Apply');
	});
}

function renderOcControls(soc, ocMin, ocMax) {
	if (soc !== 'an7583' && soc !== 'en7581') {
		return E('span', { 'class': 'anpu-muted' }, _('Not available: unrecognised SoC'));
	}
	ocMin = parseInt(ocMin, 10) || 500;
	ocMax = parseInt(ocMax, 10) || 1600;
	var inp = E('input', {
		'id': 'anpu-oc-input', 'type': 'number', 'min': String(ocMin), 'max': String(ocMax),
		'step': '50', 'value': String(Math.min(OC_TESTED_MHZ, ocMax)),
		'class': 'cbi-input-text anpu-oc-inp anpu-mono'
	});
	var btn = E('button', {
		'type': 'button', 'class': 'anpu-btn anpu-btn-on',
		'click': function() {
			var f = parseInt(inp.value, 10);
			if (isNaN(f) || f < ocMin || f > ocMax) {
				ui.addNotification(null, E('p', {}, _('The frequency must be between %d and %d MHz').format(ocMin, ocMax)), 'error');
				return;
			}
			if (f > OC_TESTED_MHZ) confirmHighFreq(f).then(function(ok) { if (ok) applyOverclock(btn, f); });
			else applyOverclock(btn, f);
		}
	}, _('Apply'));
	return E('div', { 'class': 'anpu-oc-row' }, [
		E('span', { 'class': 'anpu-muted' }, _('Overclock')),
		inp,
		E('span', { 'class': 'anpu-muted anpu-mono' }, 'MHz'),
		btn
	]);
}

/* ── SVG Topology Helpers (GPU CSS dashed animation, 0fps JS cost!) ── */
function makeSvgEl(tag, attrs) {
	var el = document.createElementNS('http://www.w3.org/2000/svg', tag);
	Object.keys(attrs || {}).forEach(function(k) { el.setAttribute(k, attrs[k]); });
	return el;
}

function drawSvgCurve(svg, x1, y1, x2, y2, rate, color, highlighted) {
	var dx = (x2 - x1) * 0.46;
	var d = 'M ' + x1.toFixed(1) + ' ' + y1.toFixed(1) +
		' C ' + (x1 + dx).toFixed(1) + ' ' + y1.toFixed(1) +
		' ' + (x2 - dx).toFixed(1) + ' ' + y2.toFixed(1) +
		' ' + x2.toFixed(1) + ' ' + y2.toFixed(1);
	var active = rate > 0.05;
	var w = active ? Math.min(4.5, 1.8 + Math.log10(rate + 1) * 0.9) : 1.1;
	// Base subtle track
	svg.appendChild(makeSvgEl('path', {
		'd': d, 'fill': 'none',
		'stroke': active ? color : 'var(--border-color-medium,#cbd5e1)',
		'stroke-width': w.toFixed(1),
		'stroke-opacity': highlighted ? (active ? '0.32' : '0.45') : '0.10',
		'stroke-linecap': 'round'
	}));
	// Animated flowing dashes only when traffic is active & highlighted
	if (active && highlighted) {
		var spd = Math.max(0.28, 1.35 - Math.min(1.0, Math.log10(rate + 1) * 0.32)).toFixed(2) + 's';
		var p = makeSvgEl('path', {
			'd': d, 'fill': 'none', 'stroke': color,
			'stroke-width': (w + 0.4).toFixed(1),
			'stroke-opacity': '0.92', 'stroke-linecap': 'round',
			'class': 'anpu-flow-line'
		});
		p.style.setProperty('--anpu-spd', spd);
		svg.appendChild(p);
	}
}

function renderTopologySection() {
	var container = document.getElementById('anpu-topo-body');
	if (!container) return;
	clearNode(container);

	var fe = _st.latest.fe || {}, st = _st.latest.st || {}, M = _st.latest.metrics;
	if (!M || fe.unsupported || fe.error) {
		container.appendChild(E('div', { 'class': 'anpu-muted', 'style': 'font-size:12px;padding:8px 0' },
			fe.unsupported ? _('Frame Engine register view is not enabled on this SoC (%s)').format(fe.soc || 'unknown')
				: _('devmem is not available on this build')));
		return;
	}

	var clients = (_st.latest.clients || []).slice(0, 5);
	var focus = _st.focusedClient;
	var cHw = 'var(--success-color-high,#16a34a)';
	var cWifi = '#9333ea';
	var cWarn = M.sirqPct > 50 ? 'var(--error-color-high,#dc2626)' : 'var(--warn-color-high,#d97706)';
	var toneColor = function(t) { return t === 'ok' ? cHw : t === 'wifi' ? cWifi : t === 'warn' ? cWarn : 'var(--border-color-medium,#cbd5e1)'; };

	if (_st.topoMode === 'clients') {
		var localMbps = Math.max(0, M.totalMbps - (M.wanDownMbps + M.wanUpMbps));

		// Desktop 3-column Client Flow Stage
		var svg = makeSvgEl('svg', { 'class': 'anpu-topo-svg' });
		var stage = E('div', { 'class': 'anpu-topo-stage', 'id': 'anpu-cf-stage' }, [
			svg,
			// Left col: WAN + Local Direct
			E('div', { 'class': 'anpu-topo-col anpu-topo-col-l' }, [
				E('div', { 'class': 'anpu-node', 'data-cf': 'wan' }, [
					E('div', { 'style': 'display:flex;justify-content:space-between;font-size:12px' }, [
						E('strong', {}, _('WAN / Upstream')),
						E('span', { 'class': 'anpu-mono anpu-muted' }, M.wanIface || ('GDM' + (M.wanGdm || 2)))
					]),
					E('div', { 'class': 'anpu-mono', 'style': 'font-size:15px;font-weight:700;margin-top:4px;color:' + cHw }, '\u2193 ' + fmtRate(M.wanDownMbps)),
					E('div', { 'class': 'anpu-mono anpu-muted', 'style': 'font-size:11.5px' }, '\u2191 ' + fmtRate(M.wanUpMbps))
				]),
				E('div', { 'class': 'anpu-node', 'data-cf': 'local' }, [
					E('div', { 'style': 'display:flex;justify-content:space-between;font-size:12px' }, [
						E('strong', {}, _('LAN / Intra-BSS')),
						E('span', { 'class': 'anpu-mono anpu-muted' }, 'LAN')
					]),
					E('div', { 'class': 'anpu-mono', 'style': 'font-size:14px;font-weight:700;margin-top:4px;color:' + cWifi }, fmtRate(localMbps)),
					E('div', { 'class': 'anpu-muted', 'style': 'font-size:11px;margin-top:2px' }, _('Local direct switching'))
				])
			]),
			// Center col: 3 Forwarding Lanes
			E('div', { 'class': 'anpu-topo-col anpu-topo-col-c' }, [
				E('div', { 'class': 'anpu-node', 'data-cf': 'lane-ppe', 'style': 'border-left:3px solid ' + cHw }, [
					E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;font-size:12px' }, [
						E('strong', {}, _('PPE Fast Lane')),
						E('span', { 'class': 'anpu-badge ' + (M.offloadPct < 60 && M.totalMbps > 1 ? 'anpu-badge-err' : 'anpu-badge-ok') }, M.offloadPct.toFixed(1) + '%')
					]),
					E('div', { 'class': 'anpu-mono', 'style': 'font-size:15px;font-weight:700;margin-top:4px;color:' + cHw }, fmtRate(M.ppeLaneMbps)),
					E('div', { 'class': 'anpu-muted', 'style': 'font-size:11px;margin-top:2px' }, 'P4+P8 \u00b7 ' + _('Bound') + ' ' + (st.offload_bound || 0))
				]),
				E('div', { 'class': 'anpu-node', 'data-cf': 'lane-npu', 'style': 'border-left:3px solid ' + cWifi }, [
					E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;font-size:12px' }, [
						E('strong', {}, 'Wi-Fi WED + NPU'),
						E('span', { 'class': 'anpu-mono', 'style': 'font-size:11px;color:' + (M.p7.stalled ? 'var(--error-color-high,#dc2626)' : 'var(--text-color-medium,#64748b)') }, 'P7 IQ ' + M.p7.iq)
					]),
					E('div', { 'class': 'anpu-mono', 'style': 'font-size:15px;font-weight:700;margin-top:4px;color:' + cWifi }, fmtRate(M.npuLaneMbps)),
					E('div', { 'class': 'anpu-muted', 'style': 'font-size:11px;margin-top:2px' }, _('Intra-BSS: %d').format(M.ibssCnt))
				]),
				E('div', { 'class': 'anpu-node', 'data-cf': 'lane-cpu', 'style': 'border-left:3px solid ' + cWarn }, [
					E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;font-size:12px' }, [
						E('strong', {}, _('CPU Slow Lane')),
						E('span', { 'class': 'anpu-mono', 'style': 'font-size:11.5px;font-weight:600;color:' + cWarn }, M.sirqPct.toFixed(1) + '%')
					]),
					E('div', { 'class': 'anpu-mono', 'style': 'font-size:15px;font-weight:700;margin-top:4px;color:' + cWarn }, fmtRate(M.cpuMbps)),
					E('div', { 'class': 'anpu-muted', 'style': 'font-size:11px;margin-top:2px' }, 'CDM1/CDM2 \u00b7 ' + _('First packet / fallback'))
				])
			]),
			// Right col: Top 5 Live Clients
			E('div', { 'class': 'anpu-topo-col anpu-topo-col-r' }, clients.length ? clients.map(function(c) {
				var col = toneColor(c.pathTone);
				var isSel = focus === c.mac;
				var cls = 'anpu-node' + (isSel ? ' anpu-node-sel' : (focus ? ' anpu-node-dim' : ''));
				return E('div', {
					'class': cls, 'data-cf': 'cli-' + c.mac,
					'style': 'border-right:3px solid ' + col,
					'click': function() {
						_st.focusedClient = (_st.focusedClient === c.mac) ? null : c.mac;
						renderTopologySection();
					}
				}, [
					E('div', { 'style': 'display:flex;justify-content:space-between;gap:6px;font-size:12px' }, [
						E('strong', { 'style': 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, c.displayName),
						E('span', { 'class': 'anpu-mono', 'style': 'font-weight:700;white-space:nowrap;color:' + (c.totalRate > 0.05 ? col : 'var(--text-color-medium,#64748b)') }, fmtRate(c.totalRate))
					]),
					E('div', { 'style': 'display:flex;justify-content:space-between;gap:6px;font-size:11px;margin-top:2px', 'class': 'anpu-muted' }, [
						E('span', { 'style': 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, c.access),
						E('span', { 'class': 'anpu-mono anpu-nowrap' }, c.bndCnt > 0 ? ('BND ' + c.bndCnt) : c.pathLabel)
					])
				]);
			}) : [
				E('div', { 'class': 'anpu-node anpu-muted', 'style': 'font-size:12px;text-align:center' }, _('No active LAN clients detected'))
			])
		]);

		// Mobile Vertical Client Flow Stack (zero horizontal scrolling)
		var mob = E('div', { 'class': 'anpu-topo-mob' }, [
			E('div', { 'style': 'display:grid;grid-template-columns:1fr 1fr;gap:8px' }, [
				E('div', { 'class': 'anpu-node' }, [
					E('div', { 'style': 'font-size:11.5px;font-weight:700' }, _('WAN / Upstream') + (M.wanIface ? ' (' + M.wanIface + ')' : '')),
					E('div', { 'class': 'anpu-mono', 'style': 'font-size:12px;font-weight:700;margin-top:2px;color:' + cHw }, '\u2193 ' + fmtRate(M.wanDownMbps) + ' / \u2191 ' + fmtRate(M.wanUpMbps))
				]),
				E('div', { 'class': 'anpu-node' }, [
					E('div', { 'style': 'font-size:11.5px;font-weight:700' }, _('LAN / Intra-BSS')),
					E('div', { 'class': 'anpu-mono', 'style': 'font-size:12px;font-weight:700;margin-top:2px;color:' + cWifi }, fmtRate(localMbps))
				])
			]),
			E('div', { 'style': 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px' }, [
				E('div', { 'class': 'anpu-node', 'style': 'border-top:2.5px solid ' + cHw }, [
					E('div', { 'style': 'font-size:11px;font-weight:700' }, 'PPE'),
					E('div', { 'class': 'anpu-mono', 'style': 'font-size:11.5px;color:' + cHw }, fmtRate(M.hwMbps))
				]),
				E('div', { 'class': 'anpu-node', 'style': 'border-top:2.5px solid ' + cWifi }, [
					E('div', { 'style': 'font-size:11px;font-weight:700' }, 'WED/NPU'),
					E('div', { 'class': 'anpu-mono', 'style': 'font-size:11.5px;color:' + cWifi }, fmtRate(M.wifiTotalMbps))
				]),
				E('div', { 'class': 'anpu-node', 'style': 'border-top:2.5px solid ' + cWarn }, [
					E('div', { 'style': 'font-size:11px;font-weight:700' }, 'CPU'),
					E('div', { 'class': 'anpu-mono', 'style': 'font-size:11.5px;color:' + cWarn }, fmtRate(M.cpuMbps))
				])
			])
		].concat(clients.map(function(c) {
			var col = toneColor(c.pathTone);
			return E('div', {
				'class': 'anpu-node' + (focus === c.mac ? ' anpu-node-sel' : ''),
				'style': 'border-left:3px solid ' + col,
				'click': function() {
					_st.focusedClient = (_st.focusedClient === c.mac) ? null : c.mac;
					renderTopologySection();
				}
			}, [
				E('div', { 'style': 'display:flex;justify-content:space-between;gap:8px;font-size:12px' }, [
					E('strong', {}, c.displayName + ' (' + c.access + ')'),
					E('span', { 'class': 'anpu-mono', 'style': 'font-weight:700;color:' + (c.totalRate > 0.05 ? col : 'var(--text-color-medium,#64748b)') }, fmtRate(c.totalRate))
				]),
				E('div', { 'class': 'anpu-muted anpu-mono', 'style': 'font-size:11px;margin-top:2px;display:flex;justify-content:space-between' }, [
					E('span', {}, c.pathLabel),
					E('span', {}, 'BND ' + c.bndCnt)
				])
			]);
		})));

		container.appendChild(E('div', { 'class': 'anpu-topo-desk' }, [stage]));
		container.appendChild(mob);

		// Compute real pixel coordinates once attached to DOM and render SVG curves
		requestAnimationFrame(function() {
			var box = stage.getBoundingClientRect();
			if (box.width <= 0) return;
			svg.setAttribute('viewBox', '0 0 ' + box.width + ' ' + box.height);
			function rectOf(attr) {
				var n = stage.querySelector('[data-cf="' + attr + '"]');
				if (!n) return null;
				var r = n.getBoundingClientRect();
				return { l: r.left - box.left, r: r.right - box.left, cy: r.top - box.top + r.height / 2 };
			}
			var rWan = rectOf('wan'), rLoc = rectOf('local');
			var rPpe = rectOf('lane-ppe'), rNpu = rectOf('lane-npu'), rCpu = rectOf('lane-cpu');
			if (!rWan || !rPpe || !rNpu || !rCpu) return;

			var ppeMacs = [], npuMacs = [], cpuMacs = [];
			clients.forEach(function(c) {
				var rC = rectOf('cli-' + c.mac);
				if (!rC) return;
				var hl = !focus || focus === c.mac;
				if (c.pathTone === 'warn') {
					cpuMacs.push(c.mac);
					drawSvgCurve(svg, rCpu.r, rCpu.cy, rC.l, rC.cy, c.totalRate, cWarn, hl);
				} else if (c.pathTone === 'wifi') {
					npuMacs.push(c.mac);
					drawSvgCurve(svg, rNpu.r, rNpu.cy, rC.l, rC.cy, c.totalRate, cWifi, hl);
				} else {
					ppeMacs.push(c.mac);
					drawSvgCurve(svg, rPpe.r, rPpe.cy, rC.l, rC.cy, c.totalRate, cHw, hl);
				}
			});
			drawSvgCurve(svg, rWan.r, rWan.cy - 6, rPpe.l, rPpe.cy, M.ppeLaneMbps, cHw, !focus || ppeMacs.indexOf(focus) !== -1);
			drawSvgCurve(svg, rWan.r, rWan.cy + 4, rNpu.l, rNpu.cy - 6, M.npuLaneMbps, cWifi, !focus || npuMacs.indexOf(focus) !== -1);
			drawSvgCurve(svg, rWan.r, rWan.cy + 10, rCpu.l, rCpu.cy, M.cpuMbps, cWarn, !focus || cpuMacs.indexOf(focus) !== -1);
			if (rLoc) {
				drawSvgCurve(svg, rLoc.r, rLoc.cy - 4, rPpe.l, rPpe.cy + 10, localMbps > 0.1 ? localMbps * 0.5 : 0, cHw, !focus || ppeMacs.indexOf(focus) !== -1);
				drawSvgCurve(svg, rLoc.r, rLoc.cy + 4, rNpu.l, rNpu.cy + 6, M.ibssCnt > 0 ? Math.max(0.5, localMbps) : 0, cWifi, !focus || npuMacs.indexOf(focus) !== -1);
			}
		});

		// Update inspector bar
		var inspTitle = document.getElementById('anpu-insp-title');
		var inspDesc = document.getElementById('anpu-insp-desc');
		if (inspTitle && inspDesc) {
			var fc = focus ? clients.filter(function(x) { return x.mac === focus; })[0] : null;
			if (fc) {
				inspTitle.textContent = fc.displayName + ' (' + (fc.ip || fc.mac) + ' \u00b7 ' + fc.access + ')';
				inspDesc.textContent = fc.pathLabel + ' \u00b7 \u2193 ' + fmtRate(fc.downMbps) + ' / \u2191 ' + fmtRate(fc.upMbps) + ' \u00b7 BND ' + fc.bndCnt;
			} else {
				inspTitle.textContent = _('Client Traffic Path');
				inspDesc.textContent = _('Click any client to highlight its forwarding lane across PPE, Wi-Fi WED/NPU, or CPU.');
			}
		}
		return;
	}

	// Mode B: SoC Port Architecture View (GDM1-4 -> PPE/PSE/NPU -> CDM1/CPU/CDM2)
	var gdmMeta = Array.isArray(fe.gdm_meta) ? fe.gdm_meta : [];
	var activeGdms = gdmMeta.filter(function(m) {
		var gr = M.gdmRates[m.id] || {};
		return m.enabled || gr.tx > 0 || gr.rx > 0;
	});
	if (!activeGdms.length) {
		activeGdms = [{ id: 1, pse_port: 1, label: 'GDM1' }, { id: 2, pse_port: 2, label: 'GDM2' }, { id: 4, pse_port: 9, label: 'GDM4' }];
	}
	var socSvg = makeSvgEl('svg', { 'class': 'anpu-topo-svg' });
	var sel = _st.selectedSocNode;
	function socNode(id, title, tag, line1, line2, borderCss) {
		return E('div', {
			'class': 'anpu-node' + (sel === id ? ' anpu-node-sel' : ''),
			'data-sn': id,
			'style': borderCss || '',
			'click': function() { _st.selectedSocNode = id; renderTopologySection(); }
		}, [
			E('div', { 'style': 'display:flex;justify-content:space-between;gap:6px;font-size:12px' }, [
				E('strong', {}, title),
				E('span', { 'class': 'anpu-mono anpu-muted' }, tag)
			]),
			E('div', { 'class': 'anpu-mono', 'style': 'font-size:12px;font-weight:600;margin-top:3px' }, line1),
			line2 ? E('div', { 'class': 'anpu-muted anpu-mono', 'style': 'font-size:11px;margin-top:2px' }, line2) : null
		].filter(Boolean));
	}

	var socStage = E('div', { 'class': 'anpu-topo-stage' }, [
		socSvg,
		E('div', { 'class': 'anpu-topo-col anpu-topo-col-l-soc' }, activeGdms.map(function(m) {
			var gr = M.gdmRates[m.id] || {};
			var rateLine = (gr.txMbps > 0.01 || gr.rxMbps > 0.01)
				? ('\u2191 ' + fmtRate(gr.txMbps) + '  \u2193 ' + fmtRate(gr.rxMbps))
				: (_('TX') + ' ' + fmtK(gr.tx) + '  ' + _('RX') + ' ' + fmtK(gr.rx));
			return socNode('gdm' + m.id, 'GDM' + m.id, 'P' + m.pse_port, rateLine, m.label || '');
		})),
		E('div', { 'class': 'anpu-topo-col anpu-topo-col-c' }, [
			socNode('ppe', _('PPE Engines'), 'P4+P8', fmtRate(M.hwMbps) + ' (' + M.offloadPct.toFixed(1) + '%)', _('Bound') + ' ' + (st.offload_bound || 0) + ' / ' + _('Total') + ' ' + (st.offload_total || 0), 'border-left:3px solid ' + cHw),
			socNode('pse', 'PSE + QDMA0', M.q0 && M.q0.wred ? _('WRED On') : 'PSE', 'PSE ' + M.psePct.toFixed(1) + '%', M.q0 ? ('Q0 ' + M.q0.free + '/' + M.q0.total) : (_('Free') + ' ' + M.pseFree), 'border-left:3px solid #0284c7'),
			socNode('npu', 'RISC-V NPU', (st.npu_cores || 0) + 'x', fmtRate(M.wifiTotalMbps), 'P7 IQ ' + M.p7.iq + ' / OQ ' + M.p7.oq, 'border-left:3px solid ' + cWifi)
		]),
		E('div', { 'class': 'anpu-topo-col anpu-topo-col-r' }, [
			socNode('cdm1', 'CDM1', 'P0', _('HW Offload: %s%%').format(M.offloadPct.toFixed(1)), _('CPU: %s').format(fmtK((fe.cdm1 || {}).rx_cpu)) + ' / ' + _('HWF: %s').format(fmtK((fe.cdm1 || {}).rx_hwf))),
			socNode('cpu', 'Cortex-A53', (st.cpu_count || 4) + 'C', _('SoftIRQ') + ' ' + M.sirqPct.toFixed(1) + '%', (st.cpu_temp ? st.cpu_temp + ' \u00b0C' : _('N/A')), 'border-left:3px solid ' + cWarn),
			socNode('cdm2', 'CDM2', 'P5', _('CPU: %s').format(fmtK((fe.cdm2 || {}).rx_cpu)), _('TX: %s').format(fmtK((fe.cdm2 || {}).tx)))
		])
	]);

	var socMob = E('div', { 'class': 'anpu-topo-mob' }, [
		E('div', { 'style': 'display:grid;grid-template-columns:1fr 1fr;gap:6px' }, activeGdms.map(function(m) {
			var gr = M.gdmRates[m.id] || {};
			return socNode('gdm' + m.id, 'GDM' + m.id, 'P' + m.pse_port, fmtRate(gr.txMbps + gr.rxMbps), m.label || '');
		})),
		socNode('ppe', _('PPE Engines'), 'P4+P8', fmtRate(M.hwMbps) + ' (' + M.offloadPct.toFixed(1) + '%)', _('Bound') + ' ' + (st.offload_bound || 0), 'border-left:3px solid ' + cHw),
		E('div', { 'style': 'display:grid;grid-template-columns:1fr 1fr;gap:6px' }, [
			socNode('pse', 'PSE/QDMA0', M.psePct.toFixed(1) + '%', M.q0 ? ('Q0 ' + M.q0.free + '/' + M.q0.total) : '-', ''),
			socNode('npu', 'NPU', 'P7 IQ ' + M.p7.iq, fmtRate(M.wifiTotalMbps), '')
		]),
		socNode('cpu', 'Cortex-A53 / CDM', M.sirqPct.toFixed(1) + '%', fmtRate(M.cpuMbps), (st.cpu_temp ? st.cpu_temp + ' \u00b0C' : ''), 'border-left:3px solid ' + cWarn)
	]);

	container.appendChild(E('div', { 'class': 'anpu-topo-desk' }, [socStage]));
	container.appendChild(socMob);

	requestAnimationFrame(function() {
		var box = socStage.getBoundingClientRect();
		if (box.width <= 0) return;
		socSvg.setAttribute('viewBox', '0 0 ' + box.width + ' ' + box.height);
		function rOf(id) {
			var n = socStage.querySelector('[data-sn="' + id + '"]');
			if (!n) return null;
			var r = n.getBoundingClientRect();
			return { l: r.left - box.left, r: r.right - box.left, cy: r.top - box.top + r.height / 2 };
		}
		var rPpe = rOf('ppe'), rPse = rOf('pse'), rNpu = rOf('npu'), rC1 = rOf('cdm1'), rCpu = rOf('cpu'), rC2 = rOf('cdm2');
		if (!rPpe || !rPse || !rNpu || !rCpu) return;
		activeGdms.forEach(function(m) {
			var rG = rOf('gdm' + m.id);
			if (!rG) return;
			var gr = M.gdmRates[m.id] || {};
			var rate = gr.txMbps + gr.rxMbps;
			var target = m.id === 3 ? rNpu : (m.id === 1 ? rPse : rPpe);
			drawSvgCurve(socSvg, rG.r, rG.cy, target.l, target.cy, rate, m.id === 3 ? cWifi : cHw, true);
		});
		if (rC1) drawSvgCurve(socSvg, rPpe.r, rPpe.cy, rC1.l, rC1.cy, M.cpuMbps, cWarn, true);
		drawSvgCurve(socSvg, rPse.r, rPse.cy, rCpu.l, rCpu.cy, M.cpuMbps, cWarn, true);
		if (rC2) drawSvgCurve(socSvg, rNpu.r, rNpu.cy, rC2.l, rC2.cy, M.cpuMbps * 0.2, cWarn, true);
	});

	var inspTitle2 = document.getElementById('anpu-insp-title');
	var inspDesc2 = document.getElementById('anpu-insp-desc');
	if (inspTitle2 && inspDesc2) {
		inspTitle2.textContent = _('SoC Port View') + ' \u00b7 ' + sel.toUpperCase();
		inspDesc2.textContent = _('Hardware counters read directly from AN7581 Frame Engine registers and sysfs 64-bit MIBs.');
	}
}

/* ── 60-Point Live Trend Canvas (redraws ONLY on poll arrival) ── */
function drawTrendChart() {
	var canvas = document.getElementById('anpu-trend-canvas');
	if (!canvas || !canvas.parentElement) return;
	var w = canvas.parentElement.clientWidth - 12;
	var h = canvas.parentElement.clientHeight - 12;
	if (w <= 0 || h <= 0) return;

	var dpr = window.devicePixelRatio || 1;
	canvas.width = Math.round(w * dpr);
	canvas.height = Math.round(h * dpr);
	var ctx = canvas.getContext('2d');
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	ctx.clearRect(0, 0, w, h);

	var seriesA, seriesB, unit, labelA, labelB;
	if (_st.chartMode === 'mbps') {
		seriesA = _st.history.hw; seriesB = _st.history.cpu;
		unit = 'Mbps'; labelA = _('Hardware Offload'); labelB = _('CPU Slow Lane');
	} else if (_st.chartMode === 'pps') {
		seriesA = _st.history.ppsHw; seriesB = _st.history.ppsCpu;
		unit = 'Kpps'; labelA = _('HW Forward'); labelB = _('CPU SoftIRQ');
	} else {
		seriesA = _st.history.pse; seriesB = _st.history.qdma;
		unit = '%'; labelA = _('PSE Shared Buffer'); labelB = 'QDMA0 SRAM';
	}

	var cs = getComputedStyle(document.documentElement);
	var cA = (cs.getPropertyValue('--success-color-high') || '').trim() || '#16a34a';
	var cB = (cs.getPropertyValue('--warn-color-high') || '').trim() || '#d97706';
	var cGrid = (cs.getPropertyValue('--border-color-medium') || '').trim() || '#cbd5e1';
	var cText = (cs.getPropertyValue('--text-color-medium') || '').trim() || '#64748b';

	var padL = 44, padR = 8, padT = 10, padB = 18;
	var gw = w - padL - padR, gh = h - padT - padB;
	var maxAll = 0;
	seriesA.forEach(function(v) { if (v > maxAll) maxAll = v; });
	seriesB.forEach(function(v) { if (v > maxAll) maxAll = v; });
	var maxVal = _st.chartMode === 'buf' ? 100 : Math.max(5, maxAll * 1.2);

	ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
	ctx.fillStyle = cText;
	ctx.strokeStyle = cGrid;
	ctx.lineWidth = 1;
	for (var i = 0; i <= 4; i++) {
		var y = padT + (gh * i) / 4;
		ctx.globalAlpha = 0.45;
		ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
		ctx.globalAlpha = 0.9;
		var v = maxVal * (1 - i / 4);
		ctx.fillText(v >= 1000 ? (v / 1000).toFixed(1) + 'G' : (v >= 10 ? Math.round(v) : v.toFixed(1)), 2, y + 4);
	}
	ctx.globalAlpha = 1;

	function plot(arr, col) {
		if (!arr.length) return;
		var n = Math.max(1, arr.length - 1);
		ctx.beginPath();
		arr.forEach(function(val, idx) {
			var x = padL + (arr.length === 1 ? gw : (idx / n) * gw);
			var yy = padT + gh - (Math.min(val, maxVal) / maxVal) * gh;
			if (idx === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
		});
		ctx.strokeStyle = col;
		ctx.lineWidth = 2;
		ctx.stroke();
		if (arr.length > 1) {
			ctx.lineTo(padL + gw, padT + gh);
			ctx.lineTo(padL, padT + gh);
			ctx.closePath();
			ctx.fillStyle = col;
			ctx.globalAlpha = 0.14;
			ctx.fill();
			ctx.globalAlpha = 1;
		}
	}

	plot(seriesA, cA);
	plot(seriesB, cB);

	var curA = seriesA.length ? seriesA[seriesA.length - 1] : 0;
	var curB = seriesB.length ? seriesB[seriesB.length - 1] : 0;
	var elA = document.getElementById('anpu-leg-a');
	var elB = document.getElementById('anpu-leg-b');
	var elPk = document.getElementById('anpu-leg-peak');
	if (elA) elA.textContent = labelA + ': ' + curA.toFixed(1) + ' ' + unit;
	if (elB) elB.textContent = labelB + ': ' + curB.toFixed(1) + ' ' + unit;
	if (elPk) elPk.textContent = _('Peak: %s %s').format(maxAll.toFixed(1), unit);
}

/* ── Bottom Views: Per-Client Traffic & PPE Flow Table ── */
function renderBottomSection() {
	var M = _st.latest.metrics || {};
	var ppe = _st.latest.ppe || {};
	var entries = Array.isArray(ppe.entries) ? ppe.entries : [];
	var clients = _st.latest.clients || [];
	var q = (_st.query || '').trim().toLowerCase();

	var cliView = document.getElementById('anpu-view-clients');
	var flwView = document.getElementById('anpu-view-flows');
	var flwGrp = document.getElementById('anpu-flow-filters');
	var sumEl = document.getElementById('anpu-bottom-summary');
	if (!cliView || !flwView) return;

	cliView.style.display = _st.bottomView === 'clients' ? '' : 'none';
	flwView.style.display = _st.bottomView === 'flows' ? '' : 'none';
	if (flwGrp) flwGrp.style.display = _st.bottomView === 'flows' ? 'flex' : 'none';

	// 1. Per-Client List
	var fClients = clients.filter(function(c) {
		if (!q) return true;
		return [c.displayName, c.ip, c.mac, c.access, c.pathLabel].join(' ').toLowerCase().indexOf(q) !== -1;
	});
	var maxCliRate = Math.max(0.1, fClients.reduce(function(m, c) { return Math.max(m, c.totalRate); }, 0));

	var cTbody = document.getElementById('anpu-cli-tbody');
	var cMob = document.getElementById('anpu-cli-mob');
	if (cTbody && cMob) {
		clearNode(cTbody); clearNode(cMob);
		if (!fClients.length) {
			cTbody.appendChild(E('tr', {}, [E('td', { 'colspan': '5', 'class': 'anpu-muted', 'style': 'text-align:center!important;padding:16px!important' }, _('No matching online clients'))]));
			cMob.appendChild(E('div', { 'class': 'anpu-mob-card anpu-muted', 'style': 'text-align:center' }, _('No matching online clients')));
		} else {
			fClients.forEach(function(c) {
				var badgeCls = c.pathTone === 'ok' ? 'anpu-badge-ok' : c.pathTone === 'wifi' ? 'anpu-badge-wifi' : c.pathTone === 'warn' ? 'anpu-badge-warn' : 'anpu-badge-off';
				var barCol = c.pathTone === 'ok' ? 'var(--success-color-high,#16a34a)' : c.pathTone === 'wifi' ? '#9333ea' : 'var(--warn-color-high,#d97706)';
				var barW = Math.max(3, Math.round((c.totalRate / maxCliRate) * 100));
				var onDrill = function() {
					_st.query = c.ip || c.mac;
					var inp = document.getElementById('anpu-search');
					if (inp) inp.value = _st.query;
					setBottomView('flows');
				};
				cTbody.appendChild(E('tr', { 'class': 'anpu-click', 'click': onDrill }, [
					E('td', {}, [
						E('div', { 'style': 'font-weight:600' }, c.displayName),
						E('div', { 'class': 'anpu-mono anpu-muted', 'style': 'font-size:11px' }, (c.ip ? c.ip + ' \u00b7 ' : '') + c.mac)
					]),
					E('td', { 'class': 'anpu-nowrap' }, [
						E('div', { 'style': 'font-weight:500;color:' + (c.band ? '#9333ea' : 'var(--primary-color-high,#2563eb)') }, c.access),
						E('div', { 'class': 'anpu-mono anpu-muted', 'style': 'font-size:11px' }, c.phy)
					]),
					E('td', { 'class': 'anpu-nowrap' }, [
						E('span', { 'class': 'anpu-badge ' + badgeCls }, c.pathLabel)
					]),
					E('td', { 'class': 'anpu-r' }, [
						E('div', { 'class': 'anpu-mono', 'style': 'font-weight:600' }, '\u2193 ' + fmtRate(c.downMbps) + ' / \u2191 ' + fmtRate(c.upMbps)),
						E('div', { 'class': 'anpu-bar-track', 'style': 'width:110px;height:5px;margin-left:auto;margin-top:4px' }, [
							E('div', { 'class': 'anpu-bar-fill', 'style': 'width:' + barW + '%;background:' + barCol })
						])
					]),
					E('td', { 'class': 'anpu-r anpu-mono anpu-muted' }, [
						E('div', {}, 'BND ' + c.bndCnt),
						E('div', { 'style': 'font-size:11px' }, fmtBytes(c.totalBytes))
					])
				]));

				cMob.appendChild(E('div', { 'class': 'anpu-mob-card anpu-click', 'click': onDrill }, [
					E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;gap:6px' }, [
						E('strong', {}, c.displayName + ' (' + c.access + ')'),
						E('span', { 'class': 'anpu-badge ' + badgeCls }, c.pathLabel)
					]),
					E('div', { 'class': 'anpu-mono anpu-muted', 'style': 'font-size:11px;display:flex;justify-content:space-between;gap:6px' }, [
						E('span', {}, c.ip || c.mac),
						E('span', {}, c.phy)
					]),
					E('div', { 'class': 'anpu-mono', 'style': 'display:flex;justify-content:space-between;gap:6px;font-weight:600' }, [
						E('span', {}, '\u2193 ' + fmtRate(c.downMbps) + ' \u00b7 \u2191 ' + fmtRate(c.upMbps)),
						E('span', { 'class': 'anpu-muted', 'style': 'font-weight:400' }, 'BND ' + c.bndCnt + ' \u00b7 ' + fmtBytes(c.totalBytes))
					]),
					E('div', { 'class': 'anpu-bar-track', 'style': 'height:5px' }, [
						E('div', { 'class': 'anpu-bar-fill', 'style': 'width:' + barW + '%;background:' + barCol })
					])
				]));
			});
		}
	}

	// 2. PPE Raw Flow Details (sorted by live rate desc, then BND first)
	var smacMap = M.smacMap || {}, neighMap = M.neighMap || {}, flowRates = _st.latest.flowRates || {};
	var fFlows = entries.filter(function(e) {
		if (_st.boundOnly && e.state !== 'BND') return false;
		if (_st.typeFilter === 'IPv4' && (e.type || '').indexOf('IPv4') === -1) return false;
		if (_st.typeFilter === 'IPv6' && (e.type || '').indexOf('IPv6') === -1) return false;
		if (_st.typeFilter === 'IBSS' && e.smac_id !== 15) return false;
		if (!q) return true;
		var ethObj = formatPpeEth(e, smacMap, neighMap);
		var origFmt = formatPpeFlow(e.orig), newFmt = formatPpeFlow(e.new_flow);
		return [e.index, e.state, e.type, e.orig, origFmt, e.new_flow, newFmt, e.eth, ethObj.text].join(' ').toLowerCase().indexOf(q) !== -1;
	}).sort(function(a, b) {
		var ra = flowRates[a.index + '|' + (a.orig || '')] || 0;
		var rb = flowRates[b.index + '|' + (b.orig || '')] || 0;
		if (rb !== ra) return rb - ra;
		if (a.state !== b.state) return a.state === 'BND' ? -1 : 1;
		return (b.bytes || 0) - (a.bytes || 0);
	});

	var maxFlowRate = Math.max(0.1, fFlows.slice(0, 150).reduce(function(m, e) {
		return Math.max(m, flowRates[e.index + '|' + (e.orig || '')] || 0);
	}, 0));

	if (sumEl) {
		if (_st.bottomView === 'clients') {
			sumEl.textContent = _('%d online clients').format(fClients.length);
		} else {
			sumEl.textContent = _('Showing %d / %d (Bound %d, Total %d)').format(
				Math.min(fFlows.length, 150), fFlows.length, ppe.bound_count || 0, ppe.total_count || entries.length);
		}
	}

	var fTbody = document.getElementById('anpu-flow-tbody');
	var fMob = document.getElementById('anpu-flow-mob');
	if (fTbody && fMob) {
		clearNode(fTbody); clearNode(fMob);
		if (!fFlows.length) {
			fTbody.appendChild(E('tr', {}, [E('td', { 'colspan': '7', 'class': 'anpu-muted', 'style': 'text-align:center!important;padding:16px!important' }, _('No matching PPE entries'))]));
			fMob.appendChild(E('div', { 'class': 'anpu-mob-card anpu-muted', 'style': 'text-align:center' }, _('No matching PPE entries')));
		} else {
			fFlows.slice(0, 150).forEach(function(e) {
				var key = e.index + '|' + (e.orig || '');
				var rate = flowRates[key] || 0;
				var ethObj = formatPpeEth(e, smacMap, neighMap);
				var traffic = ((e.packets || 0) > 0 || (e.bytes || 0) > 0) ? (fmtK(e.packets) + ' / ' + fmtBytes(e.bytes)) : '-';
				var bnd = e.state === 'BND';
				var barW = rate > 0.01 ? Math.max(4, Math.round((rate / maxFlowRate) * 100)) : 0;
				var ethNodes = [E('span', { 'title': ethObj.title || '' }, ethObj.text)];
				if ((e.pppoe_sid || 0) > 0) {
					ethNodes.push(E('span', { 'class': 'anpu-badge anpu-badge-npu', 'style': 'margin-left:5px' }, 'PPPoE #' + e.pppoe_sid));
				}
				fTbody.appendChild(E('tr', {}, [
					E('td', { 'class': 'anpu-mono anpu-nowrap' }, e.index),
					E('td', { 'class': 'anpu-nowrap' }, E('span', { 'class': 'anpu-badge ' + (bnd ? 'anpu-badge-ok' : 'anpu-badge-off') }, e.state)),
					E('td', { 'class': 'anpu-nowrap' }, e.type),
					E('td', { 'class': 'anpu-mono anpu-break', 'title': e.orig || '' }, formatPpeFlow(e.orig)),
					E('td', { 'class': 'anpu-mono anpu-break' }, ethNodes),
					E('td', { 'class': 'anpu-r' }, [
						E('div', { 'class': 'anpu-mono', 'style': 'font-weight:600' }, rate > 0.005 ? fmtRate(rate) : '-'),
						barW > 0 ? E('div', { 'class': 'anpu-bar-track', 'style': 'width:80px;height:4px;margin-left:auto;margin-top:3px' }, [
							E('div', { 'class': 'anpu-bar-fill', 'style': 'width:' + barW + '%;background:' + (bnd ? 'var(--success-color-high,#16a34a)' : 'var(--warn-color-high,#d97706)') })
						]) : null
					].filter(Boolean)),
					E('td', { 'class': 'anpu-r anpu-mono anpu-muted' }, traffic)
				]));

				fMob.appendChild(E('div', { 'class': 'anpu-mob-card' }, [
					E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;gap:6px' }, [
						E('div', { 'style': 'display:flex;align-items:center;gap:6px' }, [
							E('span', { 'class': 'anpu-badge ' + (bnd ? 'anpu-badge-ok' : 'anpu-badge-off') }, e.state),
							E('strong', {}, e.type + ' #' + e.index)
						]),
						E('span', { 'class': 'anpu-mono', 'style': 'font-weight:700' }, rate > 0.005 ? fmtRate(rate) : traffic)
					]),
					E('div', { 'class': 'anpu-mono anpu-break', 'style': 'font-size:11.5px' }, formatPpeFlow(e.orig)),
					E('div', { 'class': 'anpu-mono anpu-muted anpu-break', 'style': 'font-size:11px;display:flex;justify-content:space-between;gap:6px' }, [
						E('span', { 'title': ethObj.title || '' }, ethObj.text),
						E('span', { 'class': 'anpu-nowrap' }, traffic)
					])
				]));
			});
		}
	}
}

function setBottomView(v) {
	_st.bottomView = v;
	document.querySelectorAll('.anpu-btab').forEach(function(b) {
		b.className = 'anpu-pill anpu-btab' + (b.getAttribute('data-view') === v ? ' anpu-pill-on' : '');
	});
	renderBottomSection();
}

/* ── Refresh All Live DOM Panels ── */
function updateAllDom() {
	var st = _st.latest.st || {}, fe = _st.latest.fe || {}, M = _st.latest.metrics;
	if (!M) return;

	// 1. CPU Frequency & NPU Status (Top Row)
	var fs = freqBarState(st.cpu_hw_freq, st.cpu_min_freq, st.cpu_max_freq, st.pll_freq_mhz);
	var elFreqLbl = document.getElementById('anpu-freq-lbl');
	var elFreqFill = document.getElementById('anpu-freq-fill');
	var elFreqMin = document.getElementById('anpu-freq-min');
	var elFreqMax = document.getElementById('anpu-freq-max');
	if (elFreqLbl) {
		elFreqLbl.textContent = freqBarLabel(fs, st.pll_freq_mhz);
		elFreqLbl.style.color = fs.oc ? 'var(--warn-color-high,#d97706)' : 'var(--text-color-highest,#0f172a)';
	}
	if (elFreqFill && fs.max > 0) {
		elFreqFill.style.width = freqBarPct(fs, st.cpu_min_freq) + '%';
		elFreqFill.style.background = fs.oc ? 'var(--warn-color-high,#d97706)' : 'var(--success-color-high,#16a34a)';
	}
	if (elFreqMin) elFreqMin.textContent = fmtFreq(st.cpu_min_freq);
	if (elFreqMax) elFreqMax.textContent = fmtFreq(fs.max);

	var gs = document.getElementById('anpu-gov-sel'); if (gs && !gs.matches(':focus')) gs.value = st.cpu_governor || '';
	var mn = document.getElementById('anpu-minfreq-sel'); if (mn && !mn.matches(':focus')) mn.value = String(st.cpu_min_freq || 0);
	var mx = document.getElementById('anpu-maxfreq-sel'); if (mx && !mx.matches(':focus')) mx.value = String(st.cpu_max_freq || 0);

	var elNpuBadge = document.getElementById('anpu-npu-badge');
	if (elNpuBadge) {
		elNpuBadge.className = 'anpu-badge ' + (st.npu_loaded ? 'anpu-badge-ok' : 'anpu-badge-err');
		elNpuBadge.textContent = st.npu_loaded ? _('Active') : _('Not Active');
	}
	var elNpuDev = document.getElementById('anpu-npu-dev');
	if (elNpuDev) elNpuDev.textContent = (st.npu_device || '-') + ' \u00b7 ' + (st.npu_clock ? (st.npu_clock / 1e6).toFixed(0) + ' MHz' : _('N/A')) + ' \u00b7 ' + _('%d cores').format(st.npu_cores || 0);
	var elNpuFw = document.getElementById('anpu-npu-fw');
	if (elNpuFw) elNpuFw.textContent = st.npu_version || _('N/A');
	var elNpuMem = document.getElementById('anpu-npu-mem');
	if (elNpuMem) elNpuMem.textContent = formatMemSummary(st);
	var elNpuIbss = document.getElementById('anpu-npu-ibss');
	if (elNpuIbss) {
		if (st.intra_bss) {
			elNpuIbss.textContent = (st.intra_bss.enabled ? _('Active') : _('Off')) + ' \u00b7 ' + _('Installed: %d').format(st.intra_bss.installed || 0) + ' \u00b7 UDP ' + (st.intra_bss.udp_count || 0) + '/' + (st.intra_bss.udp_limit || 256);
		} else {
			elNpuIbss.textContent = _('N/A');
		}
	}
	var elNpuSoc = document.getElementById('anpu-npu-soc');
	if (elNpuSoc) elNpuSoc.textContent = socLabel(st.soc) + ' \u00b7 ' + (st.cpu_temp ? st.cpu_temp + ' \u00b0C' : _('N/A'));

	// 2. 4 KPI Cards
	var elKRate = document.getElementById('anpu-kpi-rate');
	if (elKRate) elKRate.textContent = fmtRate(M.totalMbps);
	var elKPps = document.getElementById('anpu-kpi-pps');
	if (elKPps) elKPps.textContent = M.totalPpsK.toFixed(1) + ' Kpps';
	var elKOff = document.getElementById('anpu-kpi-off');
	if (elKOff) {
		if (M.totalMbps < 0.05 && !(st.offload_bound > 0)) {
			elKOff.textContent = _('Idle');
			elKOff.className = 'anpu-badge anpu-badge-off';
		} else {
			elKOff.textContent = M.offloadPct.toFixed(1) + '% ' + _('HW');
			elKOff.className = 'anpu-badge ' + (M.offloadPct < 60 && M.totalMbps > 1 ? 'anpu-badge-err' : 'anpu-badge-ok');
		}
	}
	var elHwB = document.getElementById('anpu-kpi-hwbar'), elCpuB = document.getElementById('anpu-kpi-cpubar');
	if (elHwB && elCpuB) {
		elHwB.style.width = M.offloadPct.toFixed(1) + '%';
		elCpuB.style.width = (100 - M.offloadPct).toFixed(1) + '%';
	}
	var elHwT = document.getElementById('anpu-kpi-hwt'), elCpuT = document.getElementById('anpu-kpi-cput');
	if (elHwT) elHwT.textContent = _('HW') + ' ' + fmtRate(M.hwMbps);
	if (elCpuT) elCpuT.textContent = 'CPU ' + fmtRate(M.cpuMbps);

	var elBnd = document.getElementById('anpu-kpi-bnd'), elTot = document.getElementById('anpu-kpi-tot');
	if (elBnd) elBnd.textContent = String(st.offload_bound || 0);
	if (elTot) elTot.textContent = _('Total') + ' ' + (st.offload_total || 0);
	var elV4 = document.getElementById('anpu-kpi-v4'), elV6 = document.getElementById('anpu-kpi-v6'), elIb = document.getElementById('anpu-kpi-ib');
	if (elV4) elV4.textContent = 'v4:' + M.v4Cnt;
	if (elV6) elV6.textContent = 'v6:' + M.v6Cnt;
	if (elIb) elIb.textContent = 'BSS:' + M.ibssCnt;

	var elPse = document.getElementById('anpu-kpi-pse'), elP7 = document.getElementById('anpu-kpi-p7');
	if (elPse) elPse.textContent = M.psePct.toFixed(1) + '%';
	if (elP7) {
		elP7.textContent = 'P7 IQ ' + M.p7.iq + (M.p7.stalled ? ' ' + _('STALL') : '');
		elP7.style.color = M.p7.stalled ? 'var(--error-color-high,#dc2626)' : '';
	}
	var elWred = document.getElementById('anpu-kpi-wred');
	if (elWred && M.q0) {
		elWred.textContent = M.q0.wred ? _('WRED On') : _('WRED Off');
		elWred.className = 'anpu-badge ' + (M.q0.wred ? 'anpu-badge-ok' : 'anpu-badge-off');
	}
	var elQBar = document.getElementById('anpu-kpi-qbar'), elQFree = document.getElementById('anpu-kpi-qfree'), elPFree = document.getElementById('anpu-kpi-pfree');
	if (elQBar) elQBar.style.width = Math.max(2, M.q0Pct).toFixed(1) + '%';
	if (elQFree) elQFree.textContent = M.q0 ? ('Q0 ' + M.q0.free + '/' + M.q0.total) : 'Q0 -';
	if (elPFree) elPFree.textContent = 'PSE ' + M.pseFree;

	var elSirq = document.getElementById('anpu-kpi-sirq'), elTemp = document.getElementById('anpu-kpi-temp');
	var elSBar = document.getElementById('anpu-kpi-sbar'), elDrp = document.getElementById('anpu-kpi-drops');
	var elKFreq = document.getElementById('anpu-kpi-freq');
	if (elSirq) {
		elSirq.textContent = M.sirqPct.toFixed(1) + '%';
		elSirq.style.color = M.sirqPct > 50 ? 'var(--error-color-high,#dc2626)' : '';
	}
	if (elTemp) elTemp.textContent = st.cpu_temp ? (st.cpu_temp + ' \u00b0C') : _('N/A');
	if (elKFreq) elKFreq.textContent = freqBarLabel(fs, st.pll_freq_mhz);
	if (elSBar) {
		elSBar.style.width = Math.max(2, M.sirqPct).toFixed(1) + '%';
		elSBar.style.background = M.sirqPct > 50 ? 'var(--error-color-high,#dc2626)' : '#0d9488';
	}
	if (elDrp) {
		elDrp.textContent = _('Drops: %s').format(fmtK(M.totalDrops));
		elDrp.style.color = M.totalDrops > 0 ? 'var(--error-color-high,#dc2626)' : '';
	}

	// 3. Topology + Trend Chart
	renderTopologySection();
	drawTrendChart();

	// 4. CDM4 / WDMA (with 2.4G / 5G band sub-cards)
	var elC4Chip = document.getElementById('anpu-cdm4-chip');
	if (elC4Chip) {
		elC4Chip.textContent = M.p7.stalled ? _('STALL') : _('OK');
		elC4Chip.className = 'anpu-badge ' + (M.p7.stalled ? 'anpu-badge-err' : 'anpu-badge-ok');
	}
	var elC4Q = document.getElementById('anpu-cdm4-q');
	if (elC4Q) elC4Q.textContent = 'IQ ' + M.p7.iq + '   OQ ' + M.p7.oq;
	var elC4R = document.getElementById('anpu-cdm4-rate');
	if (elC4R) elC4R.textContent = fmtRate(M.wifiTotalMbps);

	var bandsEl = document.getElementById('anpu-wifi-bands');
	if (bandsEl) {
		clearNode(bandsEl);
		if (M.wifiBands.length > 0) {
			bandsEl.style.display = 'grid';
			M.wifiBands.forEach(function(b) {
				var hText = _('Good'), hCol = 'var(--success-color-high,#16a34a)';
				if (!b.clients) { hText = _('No clients'); hCol = 'var(--text-color-medium,#64748b)'; }
				else if (b.liveRetryPct === null) { hText = _('Idle'); hCol = 'var(--text-color-medium,#64748b)'; }
				else if (b.liveRetryPct > 50) { hText = _('Poor'); hCol = 'var(--error-color-high,#dc2626)'; }
				else if (b.liveRetryPct > 20) { hText = _('Fair'); hCol = 'var(--warn-color-high,#d97706)'; }
				var metaParts = [];
				if (b.channel > 0) metaParts.push('ch' + b.channel);
				if (b.width > 0) metaParts.push(b.width + ' MHz');
				if (b.txpower > 0) metaParts.push(b.txpower + ' dBm');
				bandsEl.appendChild(E('div', { 'class': 'anpu-band-card' }, [
					E('strong', { 'style': 'font-size:12.5px' }, b.band),
					E('div', { 'class': 'anpu-mono anpu-muted', 'style': 'font-size:11.5px' }, metaParts.join(' \u00b7 ') || b.iface),
					E('div', { 'style': 'display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11.5px;margin-top:2px' }, [
						E('span', { 'style': 'display:inline-flex;align-items:center;gap:4px;font-weight:600;color:' + hCol }, [
							E('span', { 'class': 'anpu-dot', 'style': 'background:' + hCol }),
							hText
						]),
						E('span', { 'class': 'anpu-muted' }, _('%d clients').format(b.clients || 0)),
						E('span', { 'class': 'anpu-mono anpu-muted' }, b.liveRetryPct !== null ? (b.liveRetryPct.toFixed(1) + '%') : '-')
					])
				]));
			});
		} else {
			bandsEl.style.display = 'none';
		}
	}

	// 5. PSE 9-Port Queue Matrix
	var pseEl = document.getElementById('anpu-pse-matrix');
	if (pseEl) {
		clearNode(pseEl);
		var gdm3En = Array.isArray(fe.gdm_meta) && fe.gdm_meta.some(function(m) { return m.id === 3 && m.enabled; });
		M.psePorts.filter(function(p) {
			if (p.port === 7) return false;
			if (p.port === 3) return !!(fe.wed_active || st.wed_active || gdm3En || p.iq > 0 || p.oq > 0);
			return true;
		}).forEach(function(p) {
			var nm = (p.port === 3 && (fe.wed_active || st.wed_active) && !gdm3En) ? 'WED' : (PSE_PORT_MAP[p.port] || '');
			var hot = (p.drops || 0) > 0 || p.iq >= 64;
			pseEl.appendChild(E('div', { 'class': 'anpu-pse-cell' + (hot ? ' anpu-pse-hot' : '') }, [
				E('div', { 'style': 'font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, 'P' + p.port + ' ' + nm),
				E('div', { 'class': 'anpu-mono anpu-muted', 'style': 'display:flex;justify-content:space-between;margin-top:2px' }, [
					E('span', {}, 'IQ ' + p.iq),
					E('span', {}, 'OQ ' + p.oq)
				]),
				p.drops > 0 ? E('div', { 'class': 'anpu-mono', 'style': 'color:var(--error-color-high,#dc2626);font-weight:600;margin-top:1px' }, _('Drop %s').format(fmtK(p.drops))) : null
			].filter(Boolean)));
		});
	}
	var mh = document.getElementById('anpu-pse-health');
	if (mh) {
		var bad = M.totalDrops > 0 || M.p7.stalled;
		mh.textContent = bad ? _('Congestion / Drops') : _('All Healthy');
		mh.style.color = bad ? 'var(--error-color-high,#dc2626)' : 'var(--success-color-high,#16a34a)';
	}

	// 6. Bottom Per-Client & PPE Flow Views
	renderBottomSection();
}

function collect() {
	return Promise.all([
		L.resolveDefault(callNpuStatus(), {}),
		L.resolveDefault(callPpeEntries(), {}),
		L.resolveDefault(callFrameEngine(), {})
	]);
}

function restartPoll() {
	if (_st.pollFn) {
		try { poll.remove(_st.pollFn); } catch (e) {}
	}
	_st.pollFn = function() {
		if (document.hidden || _st.paused) return Promise.resolve();
		return collect().then(function(d) {
			processSnapshot(d[0] || {}, d[1] || {}, d[2] || {});
			updateAllDom();
		});
	};
	poll.add(_st.pollFn, _st.pollSec);
}

return view.extend({
	load: function() {
		return collect();
	},

	render: function(data) {
		var st = data[0] || {}, ppe = data[1] || {}, fe = data[2] || {};
		processSnapshot(st, ppe, fe);

		var rootEl = E('div', { 'class': 'cbi-map anpu-root', 'id': 'anpu-root' }, [
			E('style', { 'type': 'text/css' }, viewCSS),

			// ── Top Header Bar ──
			E('div', { 'class': 'cbi-section' }, [
				E('div', { 'class': 'anpu-sec-pad anpu-hdr' }, [
					E('div', { 'class': 'anpu-hdr-left' }, [
						E('div', { 'style': 'min-width:0' }, [
							E('div', { 'style': 'display:flex;align-items:center;gap:8px;flex-wrap:wrap' }, [
								E('h2', { 'class': 'anpu-hdr-title' }, _('Airoha SoC Status')),
								E('span', { 'class': 'anpu-badge anpu-badge-off', 'id': 'anpu-live-badge' }, [
									E('span', { 'class': 'anpu-dot anpu-live-dot', 'id': 'anpu-live-dot', 'style': 'background:var(--success-color-high,#16a34a)' }),
									E('span', { 'id': 'anpu-live-txt' }, _('Live') + ' \u00b7 ' + _st.pollSec + 's')
								])
							]),
							st.board_model ? E('div', { 'class': 'anpu-hdr-sub' }, st.board_model + (st.npu_version ? (' \u00b7 ' + st.npu_version) : '')) : null
						].filter(Boolean))
					]),
					E('div', { 'class': 'anpu-hdr-actions' }, [
						E('div', { 'class': 'anpu-pill-grp' }, [3, 5, 10].map(function(sec) {
							return E('button', {
								'type': 'button',
								'class': 'anpu-pill anpu-sec-btn' + (_st.pollSec === sec ? ' anpu-pill-on' : ''),
								'data-sec': String(sec),
								'click': function() {
									_st.pollSec = sec;
									document.querySelectorAll('.anpu-sec-btn').forEach(function(b) {
										b.className = 'anpu-pill anpu-sec-btn' + (parseInt(b.getAttribute('data-sec'), 10) === sec ? ' anpu-pill-on' : '');
									});
									var lt = document.getElementById('anpu-live-txt');
									if (lt && !_st.paused) lt.textContent = _('Live') + ' \u00b7 ' + sec + 's';
									restartPoll();
								}
							}, sec + 's');
						})),
						E('button', {
							'type': 'button', 'id': 'anpu-pause-btn', 'class': 'anpu-btn',
							'click': function(ev) {
								_st.paused = !_st.paused;
								ev.target.textContent = _st.paused ? _('Resume') : _('Pause');
								var r = document.getElementById('anpu-root');
								if (r) r.classList.toggle('anpu-paused', _st.paused);
								var dot = document.getElementById('anpu-live-dot');
								var lt = document.getElementById('anpu-live-txt');
								if (dot) dot.style.background = _st.paused ? 'var(--warn-color-high,#d97706)' : 'var(--success-color-high,#16a34a)';
								if (lt) lt.textContent = _st.paused ? _('Paused') : (_('Live') + ' \u00b7 ' + _st.pollSec + 's');
							}
						}, _('Pause'))
					])
				])
			]),

			// ── Row 1 (TOP): CPU Frequency & Overclock + NPU Status ──
			E('div', { 'class': 'anpu-grid-2' }, [
				// CPU Frequency Card
				E('div', { 'class': 'anpu-card' }, [
					E('div', { 'class': 'anpu-card-hdr' }, [
						E('span', { 'class': 'anpu-card-title' }, _('CPU Frequency')),
						E('span', { 'class': 'anpu-mono anpu-muted', 'style': 'font-size:12px' }, socLabel(st.soc) + ' \u00b7 ' + _('%d cores').format(st.cpu_count || 0))
					]),
					E('div', { 'style': 'display:flex;flex-direction:column;gap:5px' }, [
						E('div', { 'style': 'display:flex;justify-content:space-between;font-size:12px' }, [
							E('span', { 'class': 'anpu-muted' }, _('Current Frequency')),
							E('strong', { 'id': 'anpu-freq-lbl', 'class': 'anpu-mono' }, fmtFreq(st.cpu_hw_freq))
						]),
						E('div', { 'style': 'display:flex;align-items:center;gap:8px;font-size:11.5px', 'class': 'anpu-mono anpu-muted' }, [
							E('span', { 'id': 'anpu-freq-min' }, fmtFreq(st.cpu_min_freq)),
							E('div', { 'class': 'anpu-bar-track', 'style': 'flex:1;height:9px' }, [
								E('div', { 'id': 'anpu-freq-fill', 'class': 'anpu-bar-fill', 'style': 'width:50%;background:var(--success-color-high,#16a34a)' })
							]),
							E('span', { 'id': 'anpu-freq-max' }, fmtFreq(st.cpu_max_freq))
						])
					]),
					E('div', { 'class': 'anpu-ctrl-grid' }, [
						E('label', { 'class': 'anpu-ctrl-lbl' }, [E('span', {}, _('Governor')), renderGovSelect(st.cpu_avail_governors, st.cpu_governor)]),
						E('label', { 'class': 'anpu-ctrl-lbl' }, [E('span', {}, _('Min Frequency')), renderFreqSelect('min', st.cpu_avail_freqs, st.cpu_min_freq)]),
						E('label', { 'class': 'anpu-ctrl-lbl' }, [E('span', {}, _('Max Frequency')), renderFreqSelect('max', st.cpu_avail_freqs, st.cpu_max_freq)])
					]),
					renderOcControls(st.soc, st.oc_min_mhz, st.oc_max_mhz),
					E('div', { 'class': 'anpu-muted', 'style': 'font-size:11px;line-height:1.4' },
						_('Governor and frequency limits are saved to /etc/config/cpufreq and re-applied at boot.') + ' ' +
						_('Direct PLL write, %d-%d MHz. Tested up to %d MHz; not re-applied after reboot.').format(parseInt(st.oc_min_mhz, 10) || 500, parseInt(st.oc_max_mhz, 10) || 1600, OC_TESTED_MHZ))
				]),

				// NPU Status Card
				E('div', { 'class': 'anpu-card' }, [
					E('div', { 'class': 'anpu-card-hdr' }, [
						E('span', { 'class': 'anpu-card-title' }, _('NPU & Offload Engine')),
						E('span', { 'id': 'anpu-npu-badge', 'class': 'anpu-badge ' + (st.npu_loaded ? 'anpu-badge-ok' : 'anpu-badge-err') }, st.npu_loaded ? _('Active') : _('Not Active'))
					]),
					E('ul', { 'class': 'anpu-dl' }, [
						E('li', { 'class': 'anpu-dl-row' }, [E('span', { 'class': 'anpu-muted' }, _('NPU Device')), E('span', { 'id': 'anpu-npu-dev', 'class': 'anpu-mono' }, '-')]),
						E('li', { 'class': 'anpu-dl-row' }, [E('span', { 'class': 'anpu-muted' }, _('Firmware / Clock / Cores')), E('span', { 'id': 'anpu-npu-fw', 'class': 'anpu-mono anpu-break' }, '-')]),
						E('li', { 'class': 'anpu-dl-row' }, [E('span', { 'class': 'anpu-muted' }, _('Reserved Memory')), E('span', { 'id': 'anpu-npu-mem', 'class': 'anpu-mono anpu-break' }, '-')]),
						E('li', { 'class': 'anpu-dl-row' }, [E('span', { 'class': 'anpu-muted' }, _('Intra-BSS Wi-Fi Offload')), E('span', { 'id': 'anpu-npu-ibss', 'class': 'anpu-mono' }, '-')]),
						E('li', { 'class': 'anpu-dl-row' }, [E('span', { 'class': 'anpu-muted' }, _('SoC') + ' / ' + _('CPU Temperature')), E('span', { 'id': 'anpu-npu-soc', 'class': 'anpu-mono' }, '-')])
					])
				])
			]),

			// ── Row 2: 4 Live KPI Cards ──
			E('div', { 'class': 'anpu-grid-4' }, [
				E('div', { 'class': 'anpu-card' }, [
					E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:12px' }, [
						E('span', { 'class': 'anpu-muted' }, _('Throughput / Offload')),
						E('span', { 'id': 'anpu-kpi-off', 'class': 'anpu-badge anpu-badge-ok' }, '100%')
					]),
					E('div', { 'style': 'display:flex;align-items:baseline;justify-content:space-between;gap:6px' }, [
						E('span', { 'id': 'anpu-kpi-rate', 'class': 'anpu-kpi-val anpu-mono' }, '0 Mbps'),
						E('span', { 'id': 'anpu-kpi-pps', 'class': 'anpu-mono anpu-muted', 'style': 'font-size:11.5px' }, '0.0 Kpps')
					]),
					E('div', { 'style': 'display:flex;flex-direction:column;gap:4px' }, [
						E('div', { 'class': 'anpu-bar-track' }, [
							E('div', { 'id': 'anpu-kpi-hwbar', 'class': 'anpu-bar-fill', 'style': 'width:100%;background:var(--success-color-high,#16a34a)' }),
							E('div', { 'id': 'anpu-kpi-cpubar', 'class': 'anpu-bar-fill', 'style': 'width:0%;background:var(--warn-color-high,#d97706)' })
						]),
						E('div', { 'style': 'display:flex;justify-content:space-between;font-size:11px', 'class': 'anpu-muted anpu-mono' }, [
							E('span', { 'id': 'anpu-kpi-hwt' }, 'HW 0 Mbps'),
							E('span', { 'id': 'anpu-kpi-cput' }, 'CPU 0 Mbps')
						])
					])
				]),
				E('div', { 'class': 'anpu-card' }, [
					E('div', { 'style': 'display:flex;justify-content:space-between;font-size:12px' }, [
						E('span', { 'class': 'anpu-muted' }, _('PPE Engines')),
						E('span', { 'class': 'anpu-mono anpu-muted' }, 'P4 + P8')
					]),
					E('div', { 'style': 'display:flex;align-items:baseline;justify-content:space-between;gap:6px' }, [
						E('div', {}, [
							E('span', { 'id': 'anpu-kpi-bnd', 'class': 'anpu-kpi-val anpu-mono' }, '0'),
							E('span', { 'class': 'anpu-muted', 'style': 'font-size:11.5px;margin-left:5px' }, _('Bound'))
						]),
						E('span', { 'id': 'anpu-kpi-tot', 'class': 'anpu-mono anpu-muted', 'style': 'font-size:11.5px' }, '0')
					]),
					E('div', { 'style': 'display:flex;flex-wrap:wrap;gap:5px' }, [
						E('span', { 'id': 'anpu-kpi-v4', 'class': 'anpu-badge anpu-badge-off anpu-mono' }, 'v4:0'),
						E('span', { 'id': 'anpu-kpi-v6', 'class': 'anpu-badge anpu-badge-off anpu-mono' }, 'v6:0'),
						E('span', { 'id': 'anpu-kpi-ib', 'class': 'anpu-badge anpu-badge-off anpu-mono' }, 'BSS:0')
					])
				]),
				E('div', { 'class': 'anpu-card' }, [
					E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:12px' }, [
						E('span', { 'class': 'anpu-muted' }, 'PSE / QDMA0'),
						E('span', { 'id': 'anpu-kpi-wred', 'class': 'anpu-badge anpu-badge-ok' }, _('WRED On'))
					]),
					E('div', { 'style': 'display:flex;align-items:baseline;justify-content:space-between;gap:6px' }, [
						E('span', { 'id': 'anpu-kpi-pse', 'class': 'anpu-kpi-val anpu-mono' }, '0.0%'),
						E('span', { 'id': 'anpu-kpi-p7', 'class': 'anpu-mono anpu-muted', 'style': 'font-size:11.5px' }, 'P7 IQ 0')
					]),
					E('div', { 'style': 'display:flex;flex-direction:column;gap:4px' }, [
						E('div', { 'class': 'anpu-bar-track' }, [
							E('div', { 'id': 'anpu-kpi-qbar', 'class': 'anpu-bar-fill', 'style': 'width:2%;background:#0284c7' })
						]),
						E('div', { 'style': 'display:flex;justify-content:space-between;font-size:11px', 'class': 'anpu-muted anpu-mono' }, [
							E('span', { 'id': 'anpu-kpi-qfree' }, 'Q0 -'),
							E('span', { 'id': 'anpu-kpi-pfree' }, 'PSE -')
						])
					])
				]),
				E('div', { 'class': 'anpu-card' }, [
					E('div', { 'style': 'display:flex;justify-content:space-between;font-size:12px' }, [
						E('span', { 'class': 'anpu-muted' }, _('CPU SoftIRQ')),
						E('span', { 'id': 'anpu-kpi-freq', 'class': 'anpu-mono anpu-muted' }, '-')
					]),
					E('div', { 'style': 'display:flex;align-items:baseline;justify-content:space-between;gap:6px' }, [
						E('span', { 'id': 'anpu-kpi-sirq', 'class': 'anpu-kpi-val anpu-mono' }, '0.0%'),
						E('span', { 'id': 'anpu-kpi-temp', 'class': 'anpu-mono anpu-muted', 'style': 'font-size:12px' }, '-')
					]),
					E('div', { 'style': 'display:flex;flex-direction:column;gap:4px' }, [
						E('div', { 'class': 'anpu-bar-track' }, [
							E('div', { 'id': 'anpu-kpi-sbar', 'class': 'anpu-bar-fill', 'style': 'width:2%;background:#0d9488' })
						]),
						E('div', { 'style': 'display:flex;justify-content:space-between;font-size:11px', 'class': 'anpu-muted anpu-mono' }, [
							E('span', {}, 'Cortex-A53'),
							E('span', { 'id': 'anpu-kpi-drops' }, _('Drops: %s').format('0'))
						])
					])
				])
			]),

			// ── Row 3: Dual-Mode Live Forwarding Topology ──
			E('div', { 'class': 'anpu-card', 'style': 'gap:10px' }, [
				E('div', { 'style': 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px' }, [
					E('div', {}, [
						E('div', { 'class': 'anpu-card-title' }, _('Live Forwarding Path')),
						E('div', { 'class': 'anpu-muted', 'style': 'font-size:11.5px;margin-top:2px' }, _('Switch between end-to-end client traffic flow and hardware GDM/CDM architecture.'))
					]),
					E('div', { 'class': 'anpu-pill-grp' }, [
						E('button', {
							'type': 'button', 'class': 'anpu-pill anpu-tmode anpu-pill-on', 'data-mode': 'clients',
							'click': function() {
								_st.topoMode = 'clients';
								document.querySelectorAll('.anpu-tmode').forEach(function(b) { b.className = 'anpu-pill anpu-tmode' + (b.getAttribute('data-mode') === 'clients' ? ' anpu-pill-on' : ''); });
								renderTopologySection();
							}
						}, _('Client Flow View')),
						E('button', {
							'type': 'button', 'class': 'anpu-pill anpu-tmode', 'data-mode': 'soc',
							'click': function() {
								_st.topoMode = 'soc';
								document.querySelectorAll('.anpu-tmode').forEach(function(b) { b.className = 'anpu-pill anpu-tmode' + (b.getAttribute('data-mode') === 'soc' ? ' anpu-pill-on' : ''); });
								renderTopologySection();
							}
						}, _('SoC Port View'))
					])
				]),
				E('div', { 'id': 'anpu-topo-body' }),
				E('div', { 'class': 'anpu-insp' }, [
					E('strong', { 'id': 'anpu-insp-title', 'style': 'color:var(--primary-color-high,#2563eb)' }, _('Client Traffic Path')),
					E('span', { 'id': 'anpu-insp-desc', 'class': 'anpu-muted' }, '')
				])
			]),

			// ── Row 4: 60-Sample Trend Chart + CDM4 (2.4G/5G) & PSE Matrix ──
			E('div', { 'class': 'anpu-grid-3-2' }, [
				E('div', { 'class': 'anpu-card' }, [
					E('div', { 'style': 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px' }, [
						E('span', { 'class': 'anpu-card-title' }, _('Real-Time Forwarding Trend')),
						E('div', { 'class': 'anpu-pill-grp' }, [
							{ k: 'mbps', l: _('Throughput') },
							{ k: 'pps', l: _('Packet Rate') },
							{ k: 'buf', l: _('Buffer %') }
						].map(function(t) {
							return E('button', {
								'type': 'button',
								'class': 'anpu-pill anpu-cmode' + (_st.chartMode === t.k ? ' anpu-pill-on' : ''),
								'data-cm': t.k,
								'click': function() {
									_st.chartMode = t.k;
									document.querySelectorAll('.anpu-cmode').forEach(function(b) { b.className = 'anpu-pill anpu-cmode' + (b.getAttribute('data-cm') === t.k ? ' anpu-pill-on' : ''); });
									drawTrendChart();
								}
							}, t.l);
						}))
					]),
					E('div', { 'class': 'anpu-trend-box' }, [
						E('canvas', { 'id': 'anpu-trend-canvas', 'class': 'anpu-trend-canvas' })
					]),
					E('div', { 'style': 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px', 'class': 'anpu-muted anpu-mono' }, [
						E('div', { 'style': 'display:flex;flex-wrap:wrap;gap:12px' }, [
							E('span', { 'style': 'display:inline-flex;align-items:center;gap:5px' }, [
								E('span', { 'class': 'anpu-dot', 'style': 'background:var(--success-color-high,#16a34a)' }),
								E('span', { 'id': 'anpu-leg-a' }, '-')
							]),
							E('span', { 'style': 'display:inline-flex;align-items:center;gap:5px' }, [
								E('span', { 'class': 'anpu-dot', 'style': 'background:var(--warn-color-high,#d97706)' }),
								E('span', { 'id': 'anpu-leg-b' }, '-')
							])
						]),
						E('span', { 'id': 'anpu-leg-peak' }, '')
					])
				]),

				E('div', { 'style': 'display:flex;flex-direction:column;gap:12px;min-width:0' }, [
					// CDM4 / WDMA + 2.4G / 5G Sub-cards
					E('div', { 'class': 'anpu-card' }, [
						E('div', { 'style': 'display:flex;align-items:center;justify-content:space-between;gap:8px' }, [
							E('div', { 'style': 'display:flex;align-items:center;gap:8px' }, [
								E('span', { 'class': 'anpu-card-title' }, 'CDM4 / WDMA'),
								E('span', { 'id': 'anpu-cdm4-chip', 'class': 'anpu-badge anpu-badge-ok' }, _('OK'))
							]),
							E('span', { 'class': 'anpu-mono anpu-muted', 'style': 'font-size:11.5px' }, 'P7 Wi-Fi DMA')
						]),
						E('div', { 'style': 'display:flex;justify-content:space-between;font-size:12px', 'class': 'anpu-mono anpu-muted' }, [
							E('span', { 'id': 'anpu-cdm4-q' }, 'IQ 0   OQ 0'),
							E('span', { 'id': 'anpu-cdm4-rate', 'style': 'color:#9333ea;font-weight:600' }, '0 Mbps')
						]),
						E('div', { 'id': 'anpu-wifi-bands', 'class': 'anpu-band-grid' })
					]),

					// PSE 9-Port Queue Heat Matrix
					E('div', { 'class': 'anpu-card', 'style': 'flex:1' }, [
						E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;gap:8px' }, [
							E('span', { 'class': 'anpu-card-title' }, _('PSE Port Queue Status')),
							E('span', { 'id': 'anpu-pse-health', 'style': 'font-size:11.5px;font-weight:600' }, _('All Healthy'))
						]),
						E('div', { 'id': 'anpu-pse-matrix', 'class': 'anpu-pse-grid' })
					])
				])
			]),

			// ── Row 5 (Bottom): Per-Client Live Traffic & PPE Hardware Flow Table ──
			E('div', { 'class': 'anpu-card', 'style': 'gap:10px' }, [
				E('div', { 'style': 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding-bottom:10px;border-bottom:1px solid var(--border-color-low,#e2e8f0)' }, [
					E('div', { 'style': 'display:flex;flex-wrap:wrap;align-items:center;gap:8px' }, [
						E('div', { 'class': 'anpu-pill-grp' }, [
							E('button', { 'type': 'button', 'class': 'anpu-pill anpu-btab anpu-pill-on', 'data-view': 'clients', 'click': function() { setBottomView('clients'); } }, _('Client Live Traffic')),
							E('button', { 'type': 'button', 'class': 'anpu-pill anpu-btab', 'data-view': 'flows', 'click': function() { setBottomView('flows'); } }, _('PPE Flow Offload Entries'))
						]),
						E('span', { 'id': 'anpu-bottom-summary', 'class': 'anpu-badge anpu-badge-off' }, '')
					]),
					E('div', { 'style': 'display:flex;flex-wrap:wrap;align-items:center;gap:6px' }, [
						E('div', { 'id': 'anpu-flow-filters', 'style': 'display:none;align-items:center;gap:5px;flex-wrap:wrap' }, [
							E('div', { 'class': 'anpu-pill-grp' }, [
								{ k: 'ALL', l: _('All') }, { k: 'IPv4', l: 'IPv4' }, { k: 'IPv6', l: 'IPv6' }, { k: 'IBSS', l: _('Intra-BSS') }
							].map(function(f) {
								return E('button', {
									'type': 'button',
									'class': 'anpu-pill anpu-fchip' + (_st.typeFilter === f.k ? ' anpu-pill-on' : ''),
									'data-tf': f.k,
									'click': function() {
										_st.typeFilter = f.k;
										document.querySelectorAll('.anpu-fchip').forEach(function(b) { b.className = 'anpu-pill anpu-fchip' + (b.getAttribute('data-tf') === f.k ? ' anpu-pill-on' : ''); });
										renderBottomSection();
									}
								}, f.l);
							})),
							E('button', {
								'type': 'button', 'class': 'anpu-btn',
								'click': function(ev) {
									_st.boundOnly = !_st.boundOnly;
									ev.target.className = 'anpu-btn' + (_st.boundOnly ? ' anpu-btn-on' : '');
									renderBottomSection();
								}
							}, _('Bound only (BND)'))
						]),
						E('input', {
							'type': 'text', 'id': 'anpu-search', 'class': 'cbi-input-text anpu-search',
							'placeholder': _('Filter IP / port / MAC / type...'),
							'input': function(ev) { _st.query = ev.target.value || ''; renderBottomSection(); }
						})
					])
				]),

				// View 1: Clients
				E('div', { 'id': 'anpu-view-clients' }, [
					E('div', { 'class': 'anpu-tbl-wrap' }, [
						E('table', { 'class': 'table anpu-tbl' }, [
							E('thead', {}, [E('tr', {}, [
								E('th', {}, _('Client / IP \u00b7 MAC')),
								E('th', {}, _('Access')),
								E('th', {}, _('Offload Path')),
								E('th', { 'class': 'anpu-r' }, _('Live Down / Up')),
								E('th', { 'class': 'anpu-r' }, _('Flows / Bytes'))
							])]),
							E('tbody', { 'id': 'anpu-cli-tbody' })
						])
					]),
					E('div', { 'id': 'anpu-cli-mob', 'class': 'anpu-mob-list' })
				]),

				// View 2: PPE Flows
				E('div', { 'id': 'anpu-view-flows', 'style': 'display:none' }, [
					E('div', { 'class': 'anpu-tbl-wrap' }, [
						E('table', { 'class': 'table anpu-tbl' }, [
							E('thead', {}, [E('tr', {}, [
								E('th', {}, _('Index')),
								E('th', {}, _('State')),
								E('th', {}, _('Type')),
								E('th', {}, _('Original Flow')),
								E('th', {}, _('Ethernet')),
								E('th', { 'class': 'anpu-r' }, _('Live Rate')),
								E('th', { 'class': 'anpu-r' }, _('Packets / Bytes'))
							])]),
							E('tbody', { 'id': 'anpu-flow-tbody' })
						])
					]),
					E('div', { 'id': 'anpu-flow-mob', 'class': 'anpu-mob-list' })
				])
			])
		]);

		requestAnimationFrame(function() {
			updateAllDom();
			window.addEventListener('resize', function() {
				drawTrendChart();
				renderTopologySection();
			});
		});

		restartPoll();
		return rootEl;
	},

	handleSaveApply: null, handleSave: null, handleReset: null
});
