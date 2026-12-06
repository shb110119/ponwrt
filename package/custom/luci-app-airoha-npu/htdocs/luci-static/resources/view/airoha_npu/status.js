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
 * Every colour below comes from the custom properties LuCI themes export,
 * with a literal fallback for a theme that does not define one. That is what
 * makes the page follow the active theme, including its dark mode and its
 * palette variants, without this file knowing which theme is running.
 *
 * Text that sits on a filled surface takes its ink from the matching
 * --on-*-color, because a hardcoded white fails against half of the dark
 * fills, and a chip with no status colour is drawn as an outline rather than
 * invented as a filled pair the tier makes no promise about. Nothing is
 * declared on :root and every selector carries the package prefix, so the
 * sheet cannot reach another application's page.
 */
var viewCSS = '\
.airoha-npu-card{background:var(--background-color-high,#fff);border:1px solid var(--border-color-medium,#e0e0e0);border-radius:8px;padding:12px 14px;display:flex;flex-direction:column;justify-content:space-between;transition:border-color .2s,box-shadow .2s}\
.airoha-npu-card-accent{border-left-width:3px;border-left-style:solid}\
.airoha-npu-accent-amber{border-left-color:var(--warn-color-medium,#ff9800)}\
.airoha-npu-accent-green{border-left-color:var(--success-color-medium,#4caf50)}\
.airoha-npu-accent-purple{border-left-color:#9c27b0}\
.airoha-npu-accent-blue{border-left-color:var(--primary-color-medium,#2196f3)}\
.airoha-npu-accent-cyan{border-left-color:#00acc1}\
.airoha-npu-accent-slate{border-left-color:#607d8b}\
.airoha-npu-card-active{box-shadow:0 1px 4px rgba(0,0,0,.05)}\
.airoha-npu-card-alert{border-color:var(--error-color-medium,#f44336)!important;border-left-color:var(--error-color-medium,#f44336)!important}\
.airoha-npu-title{font-weight:600;font-size:13.5px;color:var(--text-color-highest,#111)}\
.airoha-npu-muted{color:var(--text-color-medium,#666)}\
.airoha-npu-text{color:var(--text-color-high,#222)}\
.airoha-npu-label{font-size:11px;color:var(--text-color-medium,#666)}\
.airoha-npu-ok{color:var(--success-color-medium,#4caf50)}\
.airoha-npu-warn{color:var(--warn-color-medium,#ff9800)}\
.airoha-npu-error{color:var(--error-color-medium,#f44336)}\
.airoha-npu-idle{color:var(--text-color-medium,#666)}\
.airoha-npu-dot{width:7px;height:7px;border-radius:50%;background:currentColor;display:inline-block}\
.airoha-npu-chip{padding:1px 7px;border-radius:3px;font-size:10px;font-weight:600;text-transform:uppercase;white-space:nowrap}\
.airoha-npu-chip-on{background:var(--success-color-high,#2e7d32);color:var(--on-success-color,#fff)}\
.airoha-npu-chip-npu{background:var(--primary-color-high,#1565c0);color:var(--on-primary-color,#fff)}\
.airoha-npu-chip-err{background:var(--error-color-high,#c62828);color:var(--on-error-color,#fff)}\
.airoha-npu-chip-off{background:none;border:1px solid var(--border-color-medium,#d0d7de);color:var(--text-color-medium,#666)}\
.airoha-npu-bar-track{background:var(--border-color-medium,#e5e7eb);border-radius:4px;overflow:hidden}\
.airoha-npu-bar-fill{height:100%;border-radius:4px;transition:width .5s}\
.airoha-npu-bar-ok{background:var(--success-color-high,#2e7d32)}\
.airoha-npu-bar-warn{background:var(--warn-color-high,#e65100)}\
.airoha-npu-bar-error{background:var(--error-color-high,#c62828)}\
.airoha-npu-bar-idle{background:var(--border-color-high,#9aa4ad)}\
.airoha-npu-freq-value{font-weight:bold;font-size:13px;color:var(--text-color-highest,#111);margin-bottom:4px}\
.airoha-npu-freq-row{display:flex;align-items:center;gap:10px}\
.airoha-npu-freq-track{flex:1;width:100%;max-width:350px;height:12px}\
.airoha-npu-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:10px;align-items:stretch}\
.airoha-npu-pse-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(102px,1fr));gap:6px}\
.airoha-npu-pse-cell{background:var(--background-color-high,#fff);border:1px solid var(--border-color-medium,#e0e0e0);border-radius:6px;padding:6px 8px;font-size:12px}\
.airoha-npu-pse-cell-drop{border-color:var(--error-color-medium,#f44336)}\
.airoha-npu-fe-wrap{padding:12px var(--section-inset,0px) var(--field-gap,0px) var(--section-inset,0px)}\
.airoha-npu-ppe-wrap{padding:var(--field-gap,0px) var(--section-inset,0px)}\
.airoha-npu-ppe-header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:0 0 12px 0;margin:0 0 12px 0;border-bottom:1px solid var(--border-color-medium,#e5e7eb)}\
.airoha-npu-ppe-title-group{display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-width:0}\
.airoha-npu-ppe-header h3{width:auto!important;display:inline-block!important;flex:0 0 auto;background:transparent!important;box-shadow:none!important;margin:0!important;padding:0!important;border:0!important;line-height:1.3!important}\
.airoha-npu-ppe-count{display:inline-flex;align-items:center;padding:2px 9px;border-radius:999px;font-size:11px;background:var(--background-color-medium,#f1f5f9);color:var(--text-color-medium,#64748b);white-space:nowrap}\
.airoha-npu-ppe-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-left:auto}\
.airoha-npu-toggle-btn{display:inline-flex;align-items:center;gap:6px;padding:0 12px!important;margin:0!important;border-radius:6px!important;border:1px solid var(--control-border,var(--border-color-medium,#d0d7de))!important;background:var(--background-color-high,#fff)!important;color:var(--text-color-high,#333)!important;font-size:12px!important;font-weight:500;line-height:1!important;cursor:pointer;white-space:nowrap;outline:none!important;box-shadow:none!important;transition:border-color .15s,background-color .15s,color .15s;height:32px!important;min-height:32px!important;box-sizing:border-box}\
.airoha-npu-toggle-btn:hover{border-color:var(--primary-color-medium,#2196f3)!important}\
.airoha-npu-toggle-btn .airoha-npu-dot{width:6px;height:6px;opacity:.4}\
.airoha-npu-toggle-btn-on{background:var(--primary-color-high,#1565c0)!important;border-color:var(--primary-color-high,#1565c0)!important;color:var(--on-primary-color,#fff)!important}\
.airoha-npu-toggle-btn-on .airoha-npu-dot{opacity:1}\
.airoha-npu-search{height:32px!important;min-height:32px!important;padding:0 10px!important;font-size:12px!important;width:220px!important;min-width:170px!important;max-width:250px!important;border-radius:6px!important;border:1px solid var(--control-border,var(--border-color-medium,#d0d7de))!important;box-sizing:border-box;margin:0!important}\
.airoha-npu-table-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid var(--border-color-medium,#e5e7eb);border-radius:6px}\
.airoha-npu-table-wrap .table{width:100%!important;min-width:720px;margin:0!important;border:0!important;border-collapse:collapse!important;box-shadow:none!important}\
.airoha-npu-table-wrap .table th,.airoha-npu-table-wrap .table td{text-align:left!important;padding:8px 10px!important;font-size:12px;vertical-align:middle!important;border-left:0!important;border-right:0!important}\
.airoha-npu-table-wrap .table tr.cbi-section-table-titles th{background:var(--background-color-medium,#f8fafc)!important;color:var(--text-color-medium,#64748b)!important;font-size:11.5px;font-weight:600;white-space:nowrap;border-bottom:1px solid var(--border-color-medium,#e5e7eb)!important}\
.airoha-npu-table-wrap .table tr:not(.cbi-section-table-titles) td{border-top:1px solid var(--border-color-low,#f1f5f9)!important}\
.airoha-npu-table-wrap .table tr:not(.cbi-section-table-titles):hover td{background:var(--background-color-low,rgba(0,0,0,.02))}\
.airoha-npu-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:11.5px;word-break:break-word}\
.airoha-npu-nowrap{white-space:nowrap}\
.airoha-npu-num{text-align:right!important;white-space:nowrap}\
';

/* ── Runtime state for 10s live delta & PPE table filters ── */
var _prevCdm = {};
var _ppeState = { boundOnly: false, query: '', entries: [], total: 0, bound: 0, smacMap: {}, neighMap: {} };

/* ── Helpers ── */
var psePortMap = [
	'CDM1', 'GDM1', 'GDM2', 'GDM3', 'PPE1', 'CDM2', 'CDM3', 'CDM4', 'PPE2', 'GDM4'
];

var gdmAccentMap = {
	1: 'amber',
	2: 'green',
	3: 'purple',
	4: 'green'
};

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
	var left = groups.slice(0, bestStart).join(':');
	var right = groups.slice(bestStart + bestLen).join(':');
	return left + '::' + right;
}

function formatFlowEndpoint(ep) {
	if (!ep) return '';
	var parts = ep.split(':');
	if (parts.length === 9) {
		return '[' + compressIPv6(parts.slice(0, 8).join(':')) + ']:' + parts[8];
	}
	if (parts.length === 8) {
		return compressIPv6(ep);
	}
	return ep;
}

function formatPpeFlow(flow) {
	if (!flow) return '-';
	var arrow = flow.indexOf('->');
	if (arrow === -1) return formatFlowEndpoint(flow);
	return formatFlowEndpoint(flow.slice(0, arrow)) + ' → ' + formatFlowEndpoint(flow.slice(arrow + 2));
}

function buildNeighMap(raw) {
	var out = {};
	if (!raw || typeof raw !== 'object') return out;
	Object.keys(raw).forEach(function(ip) {
		var full = expandIPv6(ip);
		if (full && raw[ip]) out[full] = raw[ip];
	});
	return out;
}

function extractOrigSrcIPv6(entry) {
	var orig = entry.orig || '';
	var arrow = orig.indexOf('->');
	if (arrow <= 0) return '';
	var src = orig.slice(0, arrow);
	// IPv6 5T orig format in airoha_ppe_debugfs is "<8-group-ipv6>:<port>" (9 colon-separated parts)
	var parts = src.split(':');
	if (parts.length === 9) {
		src = parts.slice(0, 8).join(':');
	}
	return expandIPv6(src);
}

function fmtFreq(khz) { return (!khz || khz === 0) ? _('N/A') : (khz / 1000).toFixed(0) + ' MHz'; }
function fmtK(n) {
	if (!n || n === 0) return '0';
	if (n >= 1e9) return (n / 1e9).toFixed(2) + 'G';
	if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
	if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
	return n.toString();
}

function fmtBytes(b) {
	if (!b || b === 0) return '0 B';
	if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GiB';
	if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MiB';
	if (b >= 1024) return (b / 1024).toFixed(1) + ' KiB';
	return b + ' B';
}

function calcTotalMem(regions) {
	var totalBytes = 0;
	(regions || []).forEach(function(r) {
		if (r.bytes && r.bytes > 0) {
			totalBytes += r.bytes;
			return;
		}
		var m = (r.size || '').match(/([\d.]+)\s*(KiB|MiB|GiB)/i);
		if (m) {
			var s = parseFloat(m[1]);
			var u = m[2][0].toUpperCase();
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
	if (npuR.length > 0) {
		parts.push('NPU: ' + _('%s (%d regions)').format(calcTotalMem(npuR), npuR.length));
	}
	if (qdmaR.length > 0) {
		parts.push('QDMA: ' + calcTotalMem(qdmaR) + (st.qdma_pool_profile ? ' [' + st.qdma_pool_profile + ']' : ''));
	} else if (st.qdma_pool_profile) {
		parts.push('QDMA: ' + st.qdma_pool_profile);
	}
	return parts.length ? parts.join(' | ') : _('N/A');
}

function formatPpeEth(entry, smacMap, neighMap) {
	var eth = entry.eth || '';
	if (!eth || eth === '00:00:00:00:00:00->00:00:00:00:00:00') {
		return { text: '-', title: '' };
	}
	if (eth.indexOf('unknown->') === 0) {
		var dst = eth.slice('unknown->'.length);
		if (dst === '00:00:00:00:00:00' && entry.state !== 'BND') {
			return { text: '-', title: _('Unbound IPv6 candidate slot') };
		}
		var sid = entry.smac_id;
		if (sid === 15) {
			var srcV6 = extractOrigSrcIPv6(entry);
			if (srcV6 && neighMap && neighMap[srcV6]) {
				return {
					text: neighMap[srcV6] + ' → ' + dst,
					title: 'smac_id=15 (' + _('resolved via IPv6 neighbor table') + ')'
				};
			}
			return {
				text: _('orig') + ' → ' + dst,
				title: 'smac_id=15 (' + _('preserve original source MAC') + ')'
			};
		}
		if (sid >= 0 && smacMap && smacMap[String(sid)] && smacMap[String(sid)].mac) {
			var info = smacMap[String(sid)];
			return {
				text: info.mac + ' → ' + dst,
				title: 'smac_id=' + sid + ' (' + info.name + ')'
			};
		}
		if (sid >= 0) {
			return {
				text: 'smac#' + sid + ' → ' + dst,
				title: 'smac_id=' + sid
			};
		}
	}
	return { text: eth.replace('->', ' → '), title: '' };
}

function clearNode(el) {
	while (el && el.firstChild) el.removeChild(el.firstChild);
}

// Occupancy shown as a load: quiet is good, full is not. Returned as a class
// from the export tier so the shade follows the theme.
function loadClass(pct) {
	return pct > 80 ? 'error' : pct > 50 ? 'warn' : 'ok';
}

/* ── Frame Engine Diagram (NPU, PPE flows, PSE queues) ── */
function renderFeDiagram(fe, st) {
	if (!fe) return E('div', { 'class': 'airoha-npu-muted' }, _('Frame Engine status unavailable'));
	if (fe.unsupported) {
		return E('div', { 'class': 'airoha-npu-card airoha-npu-muted', 'style': 'font-size:12px' },
			_('Frame Engine register view is not enabled on this SoC (%s)').format(fe.soc || 'unknown'));
	}
	if (fe.error) return E('div', { 'class': 'airoha-npu-muted' }, _('devmem is not available on this build'));
	st = st || {};

	var ports = Array.isArray(fe.pse_ports) ? fe.pse_ports : [];
	var gdmMeta = Array.isArray(fe.gdm_meta) ? fe.gdm_meta : [];
	var wedActive = !!(fe.wed_active || st.wed_active);

	// Helper: GDM card
	function gdmCard(meta) {
		var key = 'gdm' + meta.id;
		var d = fe[key] || {};
		var active = (d.tx || 0) > 0 || (d.rx || 0) > 0;
		var accent = 'airoha-npu-accent-' + (gdmAccentMap[meta.id] || 'slate');
		return E('div', { 'class': 'airoha-npu-card airoha-npu-card-accent ' + accent + (active ? ' airoha-npu-card-active' : '') }, [
			E('div', {}, [
				E('div', { 'style': 'display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:2px' }, [
					E('span', { 'class': 'airoha-npu-title' }, 'GDM' + meta.id),
					E('span', { 'class': 'airoha-npu-label' }, 'P' + meta.pse_port)
				]),
				E('div', { 'class': 'airoha-npu-label', 'style': 'margin-bottom:6px' }, meta.label || ('GDM' + meta.id))
			]),
			E('div', { 'style': 'display:grid;grid-template-columns:auto 1fr;gap:2px 10px;font-size:12px' }, [
				E('span', { 'class': 'airoha-npu-muted' }, _('TX')), E('span', { 'class': 'airoha-npu-text', 'style': 'text-align:right' }, fmtK(d.tx)),
				E('span', { 'class': 'airoha-npu-muted' }, _('RX')), E('span', { 'class': 'airoha-npu-text', 'style': 'text-align:right' }, fmtK(d.rx))
			].concat(d.tx_drop > 0 ? [
				E('span', { 'class': 'airoha-npu-error' }, _('TX Drop')), E('span', { 'class': 'airoha-npu-error', 'style': 'text-align:right' }, fmtK(d.tx_drop))
			] : []).concat(d.rx_drop > 0 ? [
				E('span', { 'class': 'airoha-npu-error' }, _('RX Drop')), E('span', { 'class': 'airoha-npu-error', 'style': 'text-align:right' }, fmtK(d.rx_drop))
			] : []))
		]);
	}

	// Helper: CDM offload bar (live poll-window delta + cumulative reference)
	function cdmCard(key, name, label, pse) {
		var d = fe[key] || {};
		var rxCpu = d.rx_cpu || 0;
		var rxHwf = d.rx_hwf || 0;
		var cumTotal = rxCpu + rxHwf;
		var cumPct = cumTotal > 0 ? ((rxHwf / cumTotal) * 100).toFixed(1) : '0.0';

		var prev = _prevCdm[key];
		var livePct = null;
		if (prev && rxCpu >= prev.rx_cpu && rxHwf >= prev.rx_hwf) {
			var dCpu = rxCpu - prev.rx_cpu;
			var dHwf = rxHwf - prev.rx_hwf;
			if (dCpu + dHwf > 0) {
				livePct = ((dHwf / (dCpu + dHwf)) * 100).toFixed(1);
			}
		}
		_prevCdm[key] = { rx_cpu: rxCpu, rx_hwf: rxHwf };

		var displayPct = livePct !== null ? livePct : cumPct;
		var hasActivity = livePct !== null ? true : cumTotal > 0;
		var barCls = !hasActivity ? 'idle' : parseFloat(displayPct) > 80 ? 'ok' : parseFloat(displayPct) > 50 ? 'warn' : 'error';
		var pctLine = livePct !== null
			? _('HW Offload: %s%% (live) · total %s%%').format(livePct, cumPct)
			: _('HW Offload: %s%%').format(cumPct);

		return E('div', { 'class': 'airoha-npu-card airoha-npu-card-accent airoha-npu-accent-slate' }, [
			E('div', { 'style': 'display:flex;justify-content:space-between;gap:8px;margin-bottom:4px' }, [
				E('span', { 'class': 'airoha-npu-title', 'style': 'font-size:13px' }, name + ' ' + pse),
				E('span', { 'class': 'airoha-npu-label' }, label)
			]),
			E('div', { 'class': 'airoha-npu-text', 'style': 'font-size:12px;margin-bottom:6px', 'title': _('CDM channel only; direct PPE/WED hardware bypass is not counted here') }, pctLine),
			E('div', { 'class': 'airoha-npu-bar-track', 'style': 'height:6px' }, [
				E('div', { 'class': 'airoha-npu-bar-fill airoha-npu-bar-' + barCls, 'style': 'width:' + displayPct + '%' })
			]),
			E('div', { 'style': 'display:flex;justify-content:space-between;gap:6px;font-size:11px;margin-top:6px' }, [
				E('span', { 'class': 'airoha-npu-muted' }, _('CPU: %s').format(fmtK(rxCpu))),
				E('span', { 'class': 'airoha-npu-muted' }, _('HWF: %s').format(fmtK(rxHwf))),
				E('span', { 'class': 'airoha-npu-muted' }, _('TX: %s').format(fmtK(d.tx || 0)))
			])
		]);
	}

	// Build active GDM cards dynamically from DT/sysfs
	var activeGdms = gdmMeta.filter(function(m) {
		if (m.enabled) return true;
		var c = fe['gdm' + m.id] || {};
		return (c.tx || 0) > 0 || (c.rx || 0) > 0;
	});
	if (!activeGdms.length) {
		activeGdms = [
			{ id: 1, pse_port: 1, label: 'GDM1' },
			{ id: 2, pse_port: 2, label: 'GDM2' },
			{ id: 4, pse_port: 9, label: 'GDM4' }
		];
	}

	// CDM4 / TDMA / WDMA ring (PSE P7). Flag real stalls when IQ>=120 && OQ==0.
	var p7 = ports[7] || { iq: 0, oq: 0, drops: 0, stalled: false };
	var cdm4Card = E('div', { 'class': 'airoha-npu-card airoha-npu-card-accent airoha-npu-accent-cyan' + (p7.stalled ? ' airoha-npu-card-alert' : '') }, [
		E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px' }, [
			E('span', { 'class': 'airoha-npu-title', 'style': 'font-size:13px' }, 'CDM4 / WDMA'),
			E('span', { 'class': 'airoha-npu-chip ' + (p7.stalled ? 'airoha-npu-chip-err' : 'airoha-npu-chip-on') }, p7.stalled ? _('STALL') : _('OK'))
		]),
		E('div', { 'class': 'airoha-npu-label', 'style': 'margin-bottom:6px' }, 'P7 · ' + _('Wi-Fi TDMA / NPU Ring')),
		E('div', { 'style': 'display:flex;gap:14px;font-size:11px;flex-wrap:wrap' }, [
			E('span', { 'class': 'airoha-npu-muted' }, 'IQ: ' + p7.iq),
			E('span', { 'class': 'airoha-npu-muted' }, 'OQ: ' + p7.oq),
			p7.drops > 0 ? E('span', { 'class': 'airoha-npu-error' }, _('Drop %s').format(fmtK(p7.drops))) : null
		].filter(Boolean))
	]);

	// NPU indicator
	var npuActive = !!st.npu_loaded;
	var npuCores = st.npu_cores || 0;
	var npuSub = (npuCores > 0 ? (npuCores + 'x ') : '') + 'RISC-V NPU' + (st.npu_mt7916_rx ? ' (MT7916 98K RX)' : '');
	var npuCard = E('div', { 'class': 'airoha-npu-card airoha-npu-card-accent airoha-npu-accent-cyan' + (npuActive ? ' airoha-npu-card-active' : '') }, [
		E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px' }, [
			E('span', { 'class': 'airoha-npu-title' }, 'NPU'),
			E('span', { 'class': 'airoha-npu-chip ' + (npuActive ? 'airoha-npu-chip-on' : 'airoha-npu-chip-off') }, npuActive ? _('Active') : _('Off'))
		]),
		E('div', { 'class': 'airoha-npu-label', 'style': 'margin-bottom:4px' }, npuSub),
		E('div', { 'style': 'font-size:11px' }, [
			E('span', { 'class': 'airoha-npu-muted' }, _('Manages:') + ' '),
			E('span', { 'class': 'airoha-npu-text' }, _('PPE init, WDMA rings, flow stats'))
		])
	]);

	// PPE engines with flow count
	var ppeCard = E('div', { 'class': 'airoha-npu-card airoha-npu-card-accent airoha-npu-accent-blue airoha-npu-card-active' }, [
		E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px' }, [
			E('span', { 'class': 'airoha-npu-title' }, _('PPE Engines')),
			E('span', { 'class': 'airoha-npu-label' }, 'P4 + P8')
		]),
		E('div', { 'style': 'display:flex;gap:16px;font-size:12px;margin-top:4px' }, [
			E('span', {}, [
				E('span', { 'class': 'airoha-npu-muted' }, _('Bound') + ' '),
				E('span', { 'class': 'airoha-npu-text', 'style': 'font-weight:bold' }, (st.offload_bound || 0).toString())
			]),
			E('span', {}, [
				E('span', { 'class': 'airoha-npu-muted' }, _('Total') + ' '),
				E('span', { 'class': 'airoha-npu-text' }, (st.offload_total || 0).toString())
			])
		])
	]);

	// Optional QDMA0 SRAM / WRED and Intra-BSS Wi-Fi Offload cards
	var extraCards = [];
	if (fe.qdma0 && fe.qdma0.total > 0) {
		var q0 = fe.qdma0;
		extraCards.push(E('div', { 'class': 'airoha-npu-card airoha-npu-card-accent airoha-npu-accent-green' }, [
			E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px' }, [
				E('span', { 'class': 'airoha-npu-title', 'style': 'font-size:13px' }, 'QDMA0 SRAM'),
				E('span', { 'class': 'airoha-npu-chip ' + (q0.wred ? 'airoha-npu-chip-on' : 'airoha-npu-chip-off') }, q0.wred ? _('WRED On') : _('WRED Off'))
			]),
			E('div', { 'style': 'display:flex;gap:14px;font-size:11px;flex-wrap:wrap;margin-top:4px' }, [
				E('span', { 'class': 'airoha-npu-muted' }, _('Free: %d / %d').format(q0.free, q0.total)),
				E('span', { 'class': 'airoha-npu-muted' }, _('Min Free: %d').format(q0.min_free))
			])
		]));
	}
	if (st.intra_bss) {
		var ib = st.intra_bss;
		extraCards.push(E('div', { 'class': 'airoha-npu-card airoha-npu-card-accent airoha-npu-accent-purple' + (ib.enabled ? ' airoha-npu-card-active' : '') }, [
			E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px' }, [
				E('span', { 'class': 'airoha-npu-title', 'style': 'font-size:13px' }, _('Intra-BSS Wi-Fi Offload')),
				E('span', { 'class': 'airoha-npu-chip ' + (ib.enabled ? 'airoha-npu-chip-on' : 'airoha-npu-chip-off') }, ib.enabled ? _('Active') : _('Off'))
			]),
			E('div', { 'style': 'display:flex;gap:14px;font-size:11px;flex-wrap:wrap;margin-top:4px' }, [
				E('span', { 'class': 'airoha-npu-muted' }, _('Installed: %d').format(ib.installed || 0)),
				E('span', { 'class': 'airoha-npu-muted' }, 'UDP: ' + (ib.udp_count || 0) + ' / ' + (ib.udp_limit || 256)),
				(ib.hw_errors || 0) > 0 ? E('span', { 'class': 'airoha-npu-error' }, _('Errors: %d').format(ib.hw_errors)) : null
			].filter(Boolean))
		]));
	}

	// PSE buffer
	var pseT = (fe.pse_used || 0) + (fe.pse_free || 0);
	var pseP = pseT > 0 ? ((fe.pse_used / pseT) * 100).toFixed(1) : '0.0';

	// PSE port cells. P7 is drawn as the CDM4 card above; show P3 whenever
	// GDM3 or Wi-Fi WED is active.
	var gdm3Enabled = gdmMeta.some(function(m) { return m.id === 3 && m.enabled; });
	var portCells = ports.filter(function(p) {
		if (p.port === 7) return false;
		if (p.port === 3) return wedActive || gdm3Enabled || p.iq > 0 || p.oq > 0;
		return true;
	}).map(function(p) {
		var name = (p.port === 3 && wedActive && !gdm3Enabled) ? 'GDM3/WED' : (psePortMap[p.port] || '');
		var drop = (p.drops || 0) > 0;
		return E('div', { 'class': 'airoha-npu-pse-cell' + (drop ? ' airoha-npu-pse-cell-drop' : '') }, [
			E('div', { 'class': 'airoha-npu-text', 'style': 'font-weight:600;font-size:11px' }, ('P' + p.port + ' ' + name).trim()),
			E('div', { 'style': 'display:flex;gap:8px;font-size:11px;margin-top:2px' }, [
				E('span', { 'class': 'airoha-npu-muted' }, 'IQ ' + p.iq),
				E('span', { 'class': 'airoha-npu-muted' }, 'OQ ' + p.oq),
				drop ? E('span', { 'class': 'airoha-npu-error' }, fmtK(p.drops)) : null
			].filter(Boolean))
		]);
	});

	var rows = [
		// PSE buffer bar
		E('div', { 'class': 'airoha-npu-card', 'style': 'margin-bottom:10px' }, [
			E('div', { 'style': 'display:flex;justify-content:space-between;gap:8px;margin-bottom:4px' }, [
				E('span', { 'class': 'airoha-npu-title', 'style': 'font-size:13px' }, _('PSE Shared Buffer')),
				E('span', { 'class': 'airoha-npu-muted', 'style': 'font-size:12px' }, _('%d used / %d free (%s%%)').format(fe.pse_used || 0, fe.pse_free || 0, pseP))
			]),
			E('div', { 'class': 'airoha-npu-bar-track', 'style': 'height:8px' }, [
				E('div', { 'class': 'airoha-npu-bar-fill airoha-npu-bar-' + loadClass(parseFloat(pseP)), 'style': 'width:' + pseP + '%' })
			])
		]),
		// Row 1: Dynamic GDM ports
		E('div', { 'class': 'airoha-npu-grid' }, activeGdms.map(gdmCard)),
		// Row 2: CDM1/CDM2 (CPU) + CDM4
		E('div', { 'class': 'airoha-npu-grid' }, [
			cdmCard('cdm1', 'CDM1', _('CPU DMA 1'), 'P0'),
			cdmCard('cdm2', 'CDM2', _('CPU DMA 2'), 'P5'),
			cdm4Card
		]),
		// Row 3: PPE + NPU
		E('div', { 'class': 'airoha-npu-grid' }, [
			ppeCard,
			npuCard
		])
	];
	if (extraCards.length > 0) {
		rows.push(E('div', { 'class': 'airoha-npu-grid' }, extraCards));
	}
	rows.push(E('div', { 'class': 'airoha-npu-text', 'style': 'font-size:12px;font-weight:600;margin-bottom:6px' }, _('PSE Port Queue Status')));
	rows.push(E('div', { 'class': 'airoha-npu-pse-grid' }, portCells));

	return E('div', {}, rows);
}

/* ── CPU Frequency ── */
// The PLL sitting above what cpufreq is allowed to ask for is an overclock
// whichever governor is running: the direct write goes behind cpufreq's back,
// so the governor says nothing about whether it happened.
function freqBarState(hw, min, max, pll) {
	var oc = pll>0 && (pll*1000)>max;
	return { freq: oc ? pll*1000 : Math.min(hw,max), max: oc ? pll*1000 : max, oc: oc };
}

function freqBarPct(s, min) {
	if (!(s.max > min)) return 0;
	return Math.max(0, Math.min(100, Math.round(((s.freq-min)/(s.max-min))*100)));
}

function freqBarLabel(s, pll) {
	return s.oc ? (pll+' MHz (OC)') : fmtFreq(s.freq);
}

function renderFreqBar(hw, min, max, pll) {
	if (!max) return E('span',{},_('N/A'));
	var s = freqBarState(hw,min,max,pll);

	// The reading sits above the bar rather than on top of it: a label
	// overlaying the track covers both the filled and the empty part, and no
	// single ink colour is guaranteed to be readable on both.
	return E('div', {}, [
		E('div', { 'id':'airoha-npu-freq-value', 'class':'airoha-npu-freq-value' }, freqBarLabel(s, pll)),
		E('div', { 'class':'airoha-npu-freq-row' }, [
			E('span', { 'class':'airoha-npu-muted', 'style':'font-size:90%' }, fmtFreq(min)),
			E('div', { 'class':'airoha-npu-bar-track airoha-npu-freq-track' }, [
				E('div', { 'id':'airoha-npu-freq-fill', 'class':'airoha-npu-bar-fill airoha-npu-bar-'+(s.oc?'warn':'ok'), 'style':'width:'+freqBarPct(s,min)+'%' })
			]),
			E('span', { 'id':'airoha-npu-freq-max', 'class':'airoha-npu-muted', 'style':'font-size:90%' }, fmtFreq(s.max))
		])
	]);
}

function updateFreqBar(hw, min, max, pll) {
	var s = freqBarState(hw,min,max,pll);
	var el = document.getElementById('airoha-npu-freq-value');
	var fl = document.getElementById('airoha-npu-freq-fill');
	var ml = document.getElementById('airoha-npu-freq-max');
	if (el) el.textContent = freqBarLabel(s, pll);
	if (fl && s.max>0) {
		fl.style.width = freqBarPct(s,min)+'%';
		fl.className = 'airoha-npu-bar-fill airoha-npu-bar-'+(s.oc?'warn':'ok');
	}
	if (ml) ml.textContent = fmtFreq(s.max);
}

function showRpcWarning(r) {
	if (r && r.warning)
		ui.addNotification(null, E('p', {}, r.warning), 'warning');
}

function renderGovSelect(avail, active) {
	var gs = (avail||'').trim().split(/\s+/).filter(Boolean);
	if (!gs.length) return E('span',{},_('N/A'));

	var sel = E('select', { 'id':'airoha-npu-governor-select','class':'cbi-input-select','style':'min-width:140px' },
		gs.map(function(g){return E('option',{'value':g,'selected':g===active?'':null},g);}));
	var previous = sel.value;

	sel.addEventListener('change', function() {
		sel.disabled = true;
		callSetGovernor(sel.value).then(function(r) {
			if (r && r.error) {
				sel.value = previous;
				ui.addNotification(null,E('p',{},_('Error: %s').format(r.error)),'error');
			} else {
				previous = sel.value;
				showRpcWarning(r);
			}
		}).catch(function(e) {
			sel.value = previous;
			ui.addNotification(null,E('p',{},_('Could not set the governor: %s').format(e.message)),'error');
		}).then(function(){ sel.disabled = false; });
	});

	return sel;
}

function renderFreqSelect(kind, avail, cur) {
	var fs = (avail||'').trim().split(/\s+/).filter(Boolean);
	if (!fs.length) return E('span',{},_('N/A'));

	// scaling_min_freq/scaling_max_freq are not always present in
	// scaling_available_frequencies - firmware that offers a boost step puts
	// a value here that the list does not contain, and a select with no
	// matching option renders blank. Carry the current value into the list so
	// it can be displayed and set again.
	if (cur && fs.indexOf(String(parseInt(cur))) < 0) {
		fs.push(String(parseInt(cur)));
		fs.sort(function(a,b){ return parseInt(a)-parseInt(b); });
	}

	var isMin = kind === 'min';
	var id = 'airoha-npu-' + kind + 'freq-select';
	var setter = isMin ? callSetMinFreq : callSetMaxFreq;
	var sel = E('select', { 'id':id,'class':'cbi-input-select','style':'min-width:140px' },
		fs.map(function(f){return E('option',{'value':f,'selected':parseInt(f)===parseInt(cur)?'':null},(parseInt(f)/1000).toFixed(0)+' MHz');}));
	var previous = sel.value;

	sel.addEventListener('change', function() {
		sel.disabled = true;
		setter(parseInt(sel.value)).then(function(r) {
			if (r && r.error) {
				sel.value = previous;
				ui.addNotification(null,E('p',{},(isMin
					? _('Could not set the minimum frequency: %s')
					: _('Could not set the maximum frequency: %s')).format(r.error)),'error');
			} else {
				previous = sel.value;
				showRpcWarning(r);
			}
		}).catch(function(e) {
			sel.value = previous;
			ui.addNotification(null,E('p',{},(isMin
				? _('Could not set the minimum frequency: %s')
				: _('Could not set the maximum frequency: %s')).format(e.message)),'error');
		}).then(function(){ sel.disabled = false; });
	});

	return sel;
}

function socLabel(soc) {
	if (soc === 'an7583') return 'AN7583';
	if (soc === 'en7581') return 'AN7581';
	if (soc === 'en7523') return 'EN7523';
	return _('Unknown');
}

// The highest frequency this package has been run at on real hardware. The
// ceiling itself is the backend's (AIROHA_OC_MAX_MHZ), which a characterisation
// sweep may raise well past what anyone has tested.
var OC_TESTED_MHZ = 1400;

// Ask before going past the frequency the package has been tested at. A
// blocking confirm() freezes the whole page and is styled by the browser,
// so use the LuCI modal and continue on its answer.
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
		if (r && r.error)
			ui.addNotification(null, E('p', {}, _('Failed: %s').format(r.error)), 'error');
		else if (r && r.result === 'ok')
			ui.addNotification(null, E('p', {}, _('CPU set to %d MHz').format(r.actual_mhz)), 'info');
	}).catch(function(e) {
		ui.addNotification(null, E('p', {}, _('Overclock request failed: %s').format(e.message)), 'error');
	}).then(function() {
		btn.disabled = false;
		btn.textContent = _('Apply');
	});
}

function renderOcControls(soc, ocMin, ocMax) {
	// The PLL register map differs per SoC, so refuse to write anything when
	// the SoC was not identified rather than poking AN7581 addresses blindly.
	if (soc !== 'an7583' && soc !== 'en7581')
		return E('span',{'class':'airoha-npu-muted'},_('Not available: unrecognised SoC'));

	// The bounds are the backend's, not a second copy of them: it is the side
	// that enforces them, and its ceiling is configurable.
	ocMin = parseInt(ocMin) || 500;
	ocMax = parseInt(ocMax) || 1600;

	var inp = E('input',{'id':'airoha-npu-oc-input','type':'number','min':String(ocMin),'max':String(ocMax),'step':'50','value':String(Math.min(OC_TESTED_MHZ, ocMax)),'class':'cbi-input-text','style':'width:100px'});
	var btn = E('button',{'class':'cbi-button cbi-button-action','style':'margin-left:8px','click':function(){
		var f=parseInt(inp.value);
		if(isNaN(f)||f<ocMin||f>ocMax){ui.addNotification(null,E('p',{},_('The frequency must be between %d and %d MHz').format(ocMin,ocMax)),'error');return;}
		if(f>OC_TESTED_MHZ)
			confirmHighFreq(f).then(function(ok){ if(ok) applyOverclock(btn,f); });
		else
			applyOverclock(btn,f);
	}},_('Apply'));
	return E('div',{'style':'display:flex;align-items:center;gap:8px;flex-wrap:wrap'},[
		inp, E('span',{'class':'airoha-npu-muted'},'MHz'), btn,
		E('span',{'class':'airoha-npu-muted','style':'font-size:85%;margin-left:8px'},_('Direct PLL write, %d-%d MHz. Tested up to %d MHz; not re-applied after reboot.').format(ocMin,ocMax,OC_TESTED_MHZ))
	]);
}

/* ── PPE Table ── */
function filterPpeEntries() {
	var q = (_ppeState.query || '').trim().toLowerCase();
	var smacMap = _ppeState.smacMap || {};
	var neighMap = _ppeState.neighMap || {};
	return (_ppeState.entries || []).filter(function(e) {
		if (_ppeState.boundOnly && e.state !== 'BND') return false;
		if (!q) return true;
		var ethObj = formatPpeEth(e, smacMap, neighMap);
		var origFmt = formatPpeFlow(e.orig);
		var newFmt = formatPpeFlow(e.new_flow);
		var hay = [e.index, e.state, e.type, e.orig, origFmt, e.new_flow, newFmt, e.eth, ethObj.text].join(' ').toLowerCase();
		return hay.indexOf(q) !== -1;
	});
}

function renderPpeRows(entries, smacMap, neighMap) {
	if (!entries.length) {
		return [ E('tr', { 'class': 'tr' }, [
			E('td', { 'class': 'td airoha-npu-muted', 'colspan': '7', 'style': 'text-align:center' }, _('No matching PPE entries'))
		]) ];
	}
	return entries.slice(0, 150).map(function(e) {
		var ethObj = formatPpeEth(e, smacMap, neighMap);
		var traffic = ((e.packets || 0) > 0 || (e.bytes || 0) > 0) ? (fmtK(e.packets) + ' / ' + fmtBytes(e.bytes)) : '-';
		var ethNodes = [ E('span', { 'title': ethObj.title || '' }, ethObj.text) ];
		if ((e.pppoe_sid || 0) > 0) {
			ethNodes.push(E('span', { 'class': 'airoha-npu-chip airoha-npu-chip-npu', 'style': 'margin-left:6px' }, 'PPPoE #' + e.pppoe_sid));
		}
		return E('tr', { 'class': 'tr' }, [
			E('td', { 'class': 'td airoha-npu-mono airoha-npu-nowrap' }, e.index),
			E('td', { 'class': 'td airoha-npu-nowrap' }, E('span', { 'class': 'airoha-npu-chip ' + (e.state === 'BND' ? 'airoha-npu-chip-on' : 'airoha-npu-chip-off') }, e.state)),
			E('td', { 'class': 'td airoha-npu-nowrap' }, e.type),
			E('td', { 'class': 'td airoha-npu-mono', 'title': e.orig || '' }, formatPpeFlow(e.orig)),
			E('td', { 'class': 'td airoha-npu-mono', 'title': e.new_flow || '' }, formatPpeFlow(e.new_flow)),
			E('td', { 'class': 'td airoha-npu-mono' }, ethNodes),
			E('td', { 'class': 'td airoha-npu-mono airoha-npu-num' }, traffic)
		]);
	});
}

function refreshPpeTableDom() {
	var tb = document.getElementById('airoha-npu-ppe-table');
	if (!tb) return;
	while (tb.rows.length > 1) tb.deleteRow(1);
	var filtered = filterPpeEntries();
	renderPpeRows(filtered, _ppeState.smacMap, _ppeState.neighMap).forEach(function(r) { tb.appendChild(r); });
	var summary = document.getElementById('airoha-npu-ppe-summary');
	if (summary) {
		summary.textContent = _('Showing %d / %d (Bound %d, Total %d)').format(
			Math.min(filtered.length, 150), filtered.length, _ppeState.bound, _ppeState.total);
	}
}

/* ── Main View ── */
// Only getStatus is mandatory. The PPE table needs debugfs and the Frame
// Engine view needs devmem, both listed as optional in the README: a build
// without them has to show the rest of the page, not a stack trace.
function collect() {
	return Promise.all([
		L.resolveDefault(callNpuStatus(), {}),
		L.resolveDefault(callPpeEntries(), {}),
		L.resolveDefault(callFrameEngine(), {})
	]);
}

return view.extend({
	load: function() {
		return collect();
	},

	render: function(data) {
		var st = data[0] || {}, ppe = data[1] || {}, fe = data[2] || {};
		_ppeState.entries = Array.isArray(ppe.entries) ? ppe.entries : [];
		_ppeState.total = ppe.total_count || _ppeState.entries.length;
		_ppeState.bound = ppe.bound_count || st.offload_bound || 0;
		_ppeState.smacMap = st.smac_map || {};
		_ppeState.neighMap = buildNeighMap(ppe.v6_neigh);

		var heading = [ document.createTextNode(_('Airoha SoC Status')) ];
		if (st.board_model) {
			heading.push(E('span', { 'class': 'airoha-npu-label', 'style': 'margin-left:10px;font-weight:normal' }, st.board_model));
		}

		var boundBtn = E('button', {
			'type': 'button',
			'id': 'airoha-npu-ppe-bound-only',
			'class': 'airoha-npu-toggle-btn' + (_ppeState.boundOnly ? ' airoha-npu-toggle-btn-on' : ''),
			'aria-pressed': _ppeState.boundOnly ? 'true' : 'false',
			'click': function(ev) {
				ev.preventDefault();
				_ppeState.boundOnly = !_ppeState.boundOnly;
				boundBtn.className = 'airoha-npu-toggle-btn' + (_ppeState.boundOnly ? ' airoha-npu-toggle-btn-on' : '');
				boundBtn.setAttribute('aria-pressed', _ppeState.boundOnly ? 'true' : 'false');
				refreshPpeTableDom();
			}
		}, [
			E('span', { 'class': 'airoha-npu-dot' }),
			document.createTextNode(_('Bound only (BND)'))
		]);

		var searchInp = E('input', {
			'type': 'text',
			'id': 'airoha-npu-ppe-search',
			'class': 'cbi-input-text airoha-npu-search',
			'placeholder': _('Filter IP / port / MAC / type...'),
			'input': function(ev) {
				_ppeState.query = ev.target.value || '';
				refreshPpeTableDom();
			}
		});

		var initialFiltered = filterPpeEntries();

		var viewEl = E('div', { 'class': 'cbi-map' }, [
			// The stylesheet is part of the view, so it is torn down with the
			// view instead of outliving it in <head> on an SPA theme.
			E('style', { 'type': 'text/css' }, viewCSS),
			E('h2', {}, heading),

			// CPU Frequency
			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, _('CPU Frequency')),
				E('table', { 'class': 'table' }, [
					E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td', 'width': '33%' }, E('strong', {}, _('Current Frequency'))), E('td', { 'class': 'td' }, renderFreqBar(st.cpu_hw_freq, st.cpu_min_freq, st.cpu_max_freq, st.pll_freq_mhz)) ]),
					E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td' }, E('strong', {}, _('Governor'))), E('td', { 'class': 'td' }, renderGovSelect(st.cpu_avail_governors, st.cpu_governor)) ]),
					E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td' }, E('strong', {}, _('Min Frequency'))), E('td', { 'class': 'td' }, renderFreqSelect('min', st.cpu_avail_freqs, st.cpu_min_freq)) ]),
					E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td' }, E('strong', {}, _('Max Frequency'))), E('td', { 'class': 'td' }, renderFreqSelect('max', st.cpu_avail_freqs, st.cpu_max_freq)) ]),
					E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td' }, E('strong', {}, _('Overclock'))), E('td', { 'class': 'td' }, renderOcControls(st.soc, st.oc_min_mhz, st.oc_max_mhz)) ]),
					E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td' }, E('strong', {}, _('CPU Cores'))), E('td', { 'class': 'td' }, (st.cpu_count || 0).toString()) ]),
					E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td' }, E('strong', {}, _('CPU Temperature'))), E('td', { 'class': 'td', 'id': 'airoha-npu-temp' }, st.cpu_temp ? st.cpu_temp + ' °C' : _('N/A')) ]),
					E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td' }, E('strong', {}, _('SoC'))), E('td', { 'class': 'td' }, socLabel(st.soc)) ])
				]),
				E('p', { 'class': 'airoha-npu-muted', 'style': 'font-size:90%;margin-top:6px' }, _('Governor and frequency limits are saved to /etc/config/cpufreq and re-applied at boot.'))
			]),

			// NPU & Frame Engine (unified)
			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, _('NPU & Offload Engine')),
				E('table', { 'class': 'table' }, [
					E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td', 'width': '33%' }, E('strong', {}, _('NPU Status'))),
						E('td', { 'class': 'td', 'id': 'airoha-npu-status' }, st.npu_loaded ?
							E('span', { 'class': 'label-success' }, st.npu_device ? _('Active (%s)').format(st.npu_device) : _('Active')) :
							E('span', { 'class': 'label-danger' }, _('Not Active'))) ]),
					E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td' }, E('strong', {}, _('Firmware / Clock / Cores'))),
						E('td', { 'class': 'td' }, _('%s | %s | %d cores').format(st.npu_version || _('N/A'), st.npu_clock ? (st.npu_clock / 1e6).toFixed(0) + ' MHz' : _('N/A'), st.npu_cores || 0)) ]),
					E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td' }, E('strong', {}, _('Reserved Memory'))),
						E('td', { 'class': 'td', 'id': 'airoha-npu-memory' }, formatMemSummary(st)) ])
				]),

				// Frame Engine diagram (PPE flows, NPU indicator)
				E('div', { 'class': 'airoha-npu-fe-wrap' }, [
					E('h4', { 'class': 'airoha-npu-text', 'style': 'font-size:14px;margin:0 0 10px 0' }, _('Frame Engine')),
					E('div', { 'id': 'airoha-npu-fe-container' }, renderFeDiagram(fe, st))
				])
			]),

			// PPE Flow Table (title + inline controls on one row)
			E('div', { 'class': 'cbi-section' }, [
				E('div', { 'class': 'airoha-npu-ppe-wrap' }, [
					E('div', { 'class': 'airoha-npu-ppe-header' }, [
						E('div', { 'class': 'airoha-npu-ppe-title-group' }, [
							E('h3', {}, _('PPE Flow Offload Entries')),
							E('span', { 'id': 'airoha-npu-ppe-summary', 'class': 'airoha-npu-ppe-count' },
								_('Showing %d / %d (Bound %d, Total %d)').format(
									Math.min(initialFiltered.length, 150), initialFiltered.length, _ppeState.bound, _ppeState.total))
						]),
						E('div', { 'class': 'airoha-npu-ppe-controls' }, [
							boundBtn,
							searchInp
						])
					]),
					E('div', { 'class': 'airoha-npu-table-wrap' }, [
						E('table', { 'class': 'table', 'id': 'airoha-npu-ppe-table' }, [
							E('tr', { 'class': 'tr cbi-section-table-titles' }, [
								E('th', { 'class': 'th' }, _('Index')), E('th', { 'class': 'th' }, _('State')), E('th', { 'class': 'th' }, _('Type')),
								E('th', { 'class': 'th' }, _('Original Flow')), E('th', { 'class': 'th' }, _('New Flow')),
								E('th', { 'class': 'th' }, _('Ethernet')), E('th', { 'class': 'th airoha-npu-num' }, _('Packets / Bytes'))
							])
						].concat(renderPpeRows(initialFiltered, _ppeState.smacMap, _ppeState.neighMap)))
					])
				])
			])
		]);

		poll.add(L.bind(function() {
			// A hidden tab should not keep reading devmem and debugfs every
			// interval. The next visible poll picks the page up again.
			if (document.hidden)
				return Promise.resolve();

			return collect().then(L.bind(function(d) {
				var st2 = d[0] || {}, ppe2 = d[1] || {}, fe2 = d[2] || {};
				_ppeState.entries = Array.isArray(ppe2.entries) ? ppe2.entries : [];
				_ppeState.total = ppe2.total_count || _ppeState.entries.length;
				_ppeState.bound = ppe2.bound_count || st2.offload_bound || 0;
				_ppeState.smacMap = st2.smac_map || _ppeState.smacMap;
				_ppeState.neighMap = buildNeighMap(ppe2.v6_neigh);

				updateFreqBar(st2.cpu_hw_freq, st2.cpu_min_freq, st2.cpu_max_freq, st2.pll_freq_mhz);
				var gs = document.getElementById('airoha-npu-governor-select'); if (gs && !gs.matches(':focus')) gs.value = st2.cpu_governor || '';
				var mn = document.getElementById('airoha-npu-minfreq-select'); if (mn && !mn.matches(':focus')) mn.value = (st2.cpu_min_freq || 0).toString();
				var fs = document.getElementById('airoha-npu-maxfreq-select'); if (fs && !fs.matches(':focus')) fs.value = (st2.cpu_max_freq || 0).toString();
				var tp = document.getElementById('airoha-npu-temp'); if (tp) tp.textContent = st2.cpu_temp ? st2.cpu_temp + ' °C' : _('N/A');

				var se = document.getElementById('airoha-npu-status');
				if (se) {
					clearNode(se);
					se.appendChild(E('span', { 'class': st2.npu_loaded ? 'label-success' : 'label-danger' },
						st2.npu_loaded ? (st2.npu_device ? _('Active (%s)').format(st2.npu_device) : _('Active')) : _('Not Active')));
				}

				var me = document.getElementById('airoha-npu-memory');
				if (me) me.textContent = formatMemSummary(st2);

				var fc = document.getElementById('airoha-npu-fe-container');
				if (fc) { clearNode(fc); fc.appendChild(renderFeDiagram(fe2, st2)); }

				refreshPpeTableDom();
			}, this));
		}, this), 10);

		return viewEl;
	},

	handleSaveApply: null, handleSave: null, handleReset: null
});
