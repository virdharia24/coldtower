/* ═══════════════════════════════════════════════════════════════════════════
   ColdTower OS · Frontend Application
   ═══════════════════════════════════════════════════════════════════════════ */

let map;
let markers = [];
let allInventory = [];
let currentData = null;
const userId = localStorage.getItem('coldchain_user') || 'ops';

// ─── SECTION NAVIGATION ─────────────────────────────────────────────────────
function showSection(sec) {
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));

    const el = document.getElementById('sec-' + sec);
    if (el) el.classList.add('active');

    const btn = document.querySelector(`[data-sec="${sec}"]`);
    if (btn) btn.classList.add('active');

    if (sec === 'analytics' && currentData) {
        setTimeout(() => renderCharts(currentData), 60);
    }
}

// ─── INIT ────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    map = L.map('map', { zoomControl: false, attributionControl: false })
        .setView([20, 10], 2);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png').addTo(map);

    refreshData();
    setInterval(refreshData, 5000);
    showSection('dashboard');
});

// ─── DATA REFRESH ────────────────────────────────────────────────────────────
async function refreshData() {
    try {
        const res = await fetch(`/api/data/${userId}`);
        if (!res.ok) { window.location.href = '/login'; return; }
        const data = await res.json();
        currentData = data;

        // Header
        document.getElementById('userTitle').textContent = data.user.name + ' · Tower';
        document.getElementById('userAvatarEl').textContent = data.user.avatar || data.user.name[0];

        // Admin-only elements
        if (data.user.role === 'admin') {
            document.getElementById('auditNavBtn').style.display = 'flex';
        }

        renderKPIs(data);
        renderMap(data.shipments);
        renderShipments(data.shipments);
        renderInventory(data.inventory);
        renderProcurement(data.procurement);
        renderCompliance(data.compliance);
        renderAlerts(data.alerts);
        renderAuditLog(data.audit_log);

        // Sidebar alert badge
        document.getElementById('sidebarAlertCount').textContent = data.alerts.length;

    } catch (e) {
        console.error('Data fetch error:', e);
    }
}

// ─── KPIs ────────────────────────────────────────────────────────────────────
function renderKPIs(data) {
    const s = data.stats;
    const strip = document.getElementById('kpiStrip');

    const kpis = [
        { label: 'Active Shipments', val: s.active_shipments, cls: 'accent', card: '' },
        { label: 'Avg Compliance', val: s.avg_compliance, cls: 'success', card: 'success' },
        { label: 'Global Alerts', val: s.global_alerts, cls: 'danger', card: 'danger' },
        { label: 'Fleet Utilization', val: s.fleet_utilization, cls: 'cyan', card: 'cyan' },
        { label: 'High Risk Ships', val: s.high_risk_shipments, cls: s.high_risk_shipments > 0 ? 'warning' : 'success', card: s.high_risk_shipments > 0 ? 'warning' : '' },
        { label: 'Procurement Orders', val: s.total_procurement, cls: 'accent', card: '' },
        { label: 'Expired Inventory', val: s.expired_inventory, cls: s.expired_inventory > 0 ? 'danger' : 'success', card: s.expired_inventory > 0 ? 'danger' : '' },
        { label: 'Pending Docs', val: s.pending_docs, cls: s.pending_docs > 0 ? 'warning' : 'success', card: s.pending_docs > 0 ? 'warning' : '' },
    ];

    strip.innerHTML = kpis.map(k => `
        <div class="kpi-card ${k.card}">
            <div class="kpi-label">${k.label}</div>
            <div class="kpi-val ${k.cls}">${k.val}</div>
        </div>
    `).join('');
}

// ─── MAP ─────────────────────────────────────────────────────────────────────
function renderMap(ships) {
    markers.forEach(m => map.removeLayer(m));
    markers = [];

    ships.forEach(s => {
        const color = s.delay_risk === 'High' ? '#ef4444' : s.delay_risk === 'Medium' ? '#f59e0b' : '#3b82f6';
        const pulse = s.delay_risk === 'High' ? 8 : 6;

        const m = L.circleMarker([s.lat, s.lng], {
            color: color,
            fillColor: color,
            fillOpacity: 0.85,
            radius: pulse,
            weight: 2,
        }).addTo(map);

        m.bindPopup(`
            <strong style="color:#e2e8f0">${s.id} → ${s.dest}</strong><br>
            Carrier: ${s.carrier}<br>
            Temp: ${s.temp}°C (${s.range})<br>
            Risk: <span style="color:${color}">${s.delay_risk}</span><br>
            ETA: ${s.eta}
        `);

        markers.push(m);
    });
}

// ─── SHIPMENTS ───────────────────────────────────────────────────────────────
function renderShipments(ships) {
    const list = document.getElementById('shipmentList');

    list.innerHTML = ships.map(s => {
        const riskCls = s.delay_risk === 'High' ? 'high' : s.delay_risk === 'Medium' ? 'medium' : 'low';
        const statusCls = getStatusCls(s.status);
        const sparkSvg = buildSparkline(s.telemetry || []);
        const tempColor = isTempExcursion(s.temp, s.range) ? '#ef4444' : '#e2e8f0';

        return `
        <div class="shipment-card risk-${riskCls}" onclick="openDrawer('${s.id}')">
            <div class="ship-carrier">${s.carrier} · ${s.type} · ${s.origin} → ${s.dest}</div>
            <div class="ship-route">${s.id} ➜ ${s.dest}</div>
            <div class="ship-status-row">
                <span class="status-badge ${statusCls}">${s.status}</span>
                <span class="status-badge" style="background:rgba(71,85,105,0.3);color:#94a3b8">ETA ${s.eta}</span>
            </div>
            <div class="ship-metrics">
                <div>
                    <div class="ship-temp" style="color:${tempColor}">${s.temp}°C</div>
                    <div class="ship-temp-range">Range: ${s.range}</div>
                </div>
                <div class="ship-progress-wrap">
                    <div class="ship-progress-label">
                        <span>Progress</span><span>${s.progress}%</span>
                    </div>
                    <div class="progress-bar">
                        <div class="progress-fill" style="width:${s.progress}%"></div>
                    </div>
                    <div style="font-family:'JetBrains Mono',monospace;font-size:9px;color:var(--muted);margin-top:4px">Capacity: ${s.capacity || '—'}%</div>
                </div>
                <svg class="ship-sparkline" viewBox="0 0 80 32">${sparkSvg}</svg>
            </div>
        </div>`;
    }).join('');
}

function getStatusCls(status) {
    if (!status) return 'status-intransit';
    const s = status.toLowerCase();
    if (s.includes('transit')) return 'status-intransit';
    if (s.includes('delay') || s.includes('customs')) return 'status-delay';
    if (s.includes('hold') || s.includes('port')) return 'status-hold';
    if (s.includes('schedule')) return 'status-onschedule';
    return 'status-intransit';
}

function isTempExcursion(temp, range) {
    if (range === '-70°C') return temp > -68 || temp < -72;
    if (range === '-20°C') return temp > -18 || temp < -22;
    if (range === '2-8°C') return temp > 8.5 || temp < 1.5;
    return false;
}

function buildSparkline(data) {
    if (!data || data.length < 2) return '';
    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    const w = 80; const h = 32;
    const pts = data.map((v, i) => {
        const x = (i / (data.length - 1)) * w;
        const y = h - ((v - min) / range) * (h - 4) - 2;
        return `${x},${y}`;
    }).join(' ');
    return `<polyline points="${pts}" fill="none" stroke="rgba(59,130,246,0.7)" stroke-width="1.5" stroke-linejoin="round"/>`;
}

// ─── SHIPMENT DRAWER ──────────────────────────────────────────────────────────
function openDrawer(shipId) {
    if (!currentData) return;
    const s = currentData.shipments.find(x => x.id === shipId);
    if (!s) return;

    document.getElementById('drawerEyebrow').textContent = `${s.type} · ${s.carrier}`;
    document.getElementById('drawerTitle').textContent = `${s.id} → ${s.dest}`;

    const sparkSvg = buildSparkline(s.telemetry || []);
    const excursion = isTempExcursion(s.temp, s.range);

    document.getElementById('drawerBody').innerHTML = `
        <div>
            <div class="drawer-section-title">Shipment Details</div>
            <div class="detail-grid">
                <div class="detail-item">
                    <div class="detail-label">Origin</div>
                    <div class="detail-val">${s.origin}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">Destination</div>
                    <div class="detail-val">${s.dest}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">Status</div>
                    <div class="detail-val"><span class="status-badge ${getStatusCls(s.status)}">${s.status}</span></div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">ETA</div>
                    <div class="detail-val">${s.eta}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">Progress</div>
                    <div class="detail-val">${s.progress}%</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">Delay Risk</div>
                    <div class="detail-val" style="color:${s.delay_risk==='High'?'#ef4444':s.delay_risk==='Medium'?'#f59e0b':'#22c55e'}">${s.delay_risk}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">Est. Cost</div>
                    <div class="detail-val">$${s.cost ? s.cost.toLocaleString() : '—'}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">CO₂ Impact</div>
                    <div class="detail-val">${s.co2 || '—'}</div>
                </div>
            </div>
        </div>

        <div class="telemetry-chart">
            <div class="telemetry-title">Live Temperature Telemetry</div>
            <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px">
                <span style="font-size:28px;font-weight:800;font-family:'JetBrains Mono',monospace;color:${excursion?'#ef4444':'#e2e8f0'}">${s.temp}°C</span>
                <div>
                    <div style="font-family:'JetBrains Mono',monospace;font-size:10px;color:var(--muted)">Required: ${s.range}</div>
                    ${excursion ? '<div style="font-family:\'JetBrains Mono\',monospace;font-size:9px;color:#ef4444;margin-top:2px">⚠ EXCURSION DETECTED</div>' : '<div style="font-family:\'JetBrains Mono\',monospace;font-size:9px;color:#22c55e;margin-top:2px">✓ Within Range</div>'}
                </div>
            </div>
            <svg width="100%" height="60" viewBox="0 0 380 60" preserveAspectRatio="none">
                ${buildSparklineLarge(s.telemetry || [], 380, 60)}
            </svg>
        </div>

        <div>
            <div class="drawer-section-title">Carrier Capacity</div>
            <div style="background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:14px">
                <div style="display:flex;justify-content:space-between;font-family:'JetBrains Mono',monospace;font-size:10px;color:var(--muted);margin-bottom:6px">
                    <span>Current Utilization</span><span>${s.capacity || 0}%</span>
                </div>
                <div class="progress-bar" style="height:6px">
                    <div class="progress-fill" style="width:${s.capacity||0}%;background:${(s.capacity||0)>90?'#ef4444':(s.capacity||0)>75?'#f59e0b':'#3b82f6'}"></div>
                </div>
            </div>
        </div>
    `;

    document.getElementById('drawerOverlay').classList.add('open');
    document.getElementById('shipmentDrawer').classList.add('open');
}

function buildSparklineLarge(data, w, h) {
    if (!data || data.length < 2) return '';
    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    const pts = data.map((v, i) => {
        const x = (i / (data.length - 1)) * w;
        const y = h - ((v - min) / range) * (h - 8) - 4;
        return `${x},${y}`;
    }).join(' ');
    const fillPts = pts + ` ${w},${h} 0,${h}`;
    return `
        <defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#3b82f6" stop-opacity="0.3"/><stop offset="100%" stop-color="#3b82f6" stop-opacity="0"/></linearGradient></defs>
        <polygon points="${fillPts}" fill="url(#sg)"/>
        <polyline points="${pts}" fill="none" stroke="#3b82f6" stroke-width="2" stroke-linejoin="round"/>
    `;
}

function closeDrawer() {
    document.getElementById('drawerOverlay').classList.remove('open');
    document.getElementById('shipmentDrawer').classList.remove('open');
}

// ─── INVENTORY ────────────────────────────────────────────────────────────────
function renderInventory(inv) {
    allInventory = inv;
    renderInventoryFiltered('all');
}

function renderInventoryFiltered(filter) {
    const grid = document.getElementById('inventoryGrid');
    const filtersDiv = document.getElementById('inventoryFilters');

    const statuses = ['all', 'Certified', 'In-Review', 'Expired'];
    filtersDiv.innerHTML = statuses.map(s =>
        `<button class="filter-btn ${filter === s ? 'active' : ''}" onclick="renderInventoryFiltered('${s}')">${s}</button>`
    ).join('');

    const filtered = filter === 'all' ? allInventory : allInventory.filter(i => i.status === filter);

    grid.innerHTML = filtered.map(i => {
        const statusCls = i.status === 'Certified' ? 'inv-certified' : i.status === 'In-Review' ? 'inv-inreview' : 'inv-expired';
        const cardCls = i.status === 'Expired' ? 'expired' : i.status === 'In-Review' ? 'in-review' : '';
        const riskColor = i.risk === 'High' ? '#ef4444' : i.risk === 'Medium' ? '#f59e0b' : '#22c55e';

        return `
        <div class="inv-card ${cardCls}">
            <div class="inv-id">${i.id}${i.tenant ? ` · ${i.tenant.toUpperCase()}` : ''}</div>
            <div class="inv-name">${i.item}</div>
            <div class="inv-stock">${i.stock.toLocaleString()} <span>${i.unit}</span></div>
            <div class="inv-meta">
                <div class="inv-meta-row">
                    <span class="inv-meta-label">Temp Range</span>
                    <span class="inv-meta-val">${i.temp_range}</span>
                </div>
                <div class="inv-meta-row">
                    <span class="inv-meta-label">Supplier</span>
                    <span class="inv-meta-val">${i.supplier || '—'}</span>
                </div>
                <div class="inv-meta-row">
                    <span class="inv-meta-label">Cert</span>
                    <span class="inv-meta-val">${i.cert || '—'}</span>
                </div>
                <div class="inv-meta-row">
                    <span class="inv-meta-label">Expiry</span>
                    <span class="inv-meta-val" style="color:${i.status==='Expired'?'#ef4444':'inherit'}">${i.expiry}</span>
                </div>
                <div class="inv-meta-row">
                    <span class="inv-meta-label">Risk</span>
                    <span class="inv-meta-val" style="color:${riskColor}">${i.risk}</span>
                </div>
            </div>
            <span class="inv-status ${statusCls}">${i.status}</span>
        </div>`;
    }).join('');
}

// ─── PROCUREMENT ──────────────────────────────────────────────────────────────
function renderProcurement(procurement) {
    const tbody = document.getElementById('procurementBody');
    tbody.innerHTML = procurement.map(p => {
        const urgCls = `urgency-${p.urgency.toLowerCase()}`;
        const statusCls = getPrStatusCls(p.status);

        return `
        <tr>
            <td><span class="pr-id">${p.id}</span></td>
            <td style="font-weight:600">${p.item}</td>
            <td style="font-family:'JetBrains Mono',monospace;font-size:11px">${p.qty} ${p.unit}</td>
            <td style="font-family:'JetBrains Mono',monospace;font-size:11px">${p.temp_range}</td>
            <td><span class="urgency-badge ${urgCls}">${p.urgency}</span></td>
            <td><span class="pr-status ${statusCls}">${p.status}</span></td>
            <td style="font-family:'JetBrains Mono',monospace;font-size:10px;color:var(--muted)">${p.submitted}</td>
            <td style="font-family:'JetBrains Mono',monospace;font-size:10px">${p.eta}</td>
            <td style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#22c55e">$${(p.cost_est||0).toLocaleString()}</td>
        </tr>`;
    }).join('');
}

function getPrStatusCls(status) {
    const s = (status || '').toLowerCase();
    if (s === 'approved') return 'pr-approved';
    if (s === 'pending') return 'pr-pending';
    if (s.includes('fulfillment')) return 'pr-fulfillment';
    if (s === 'blocked') return 'pr-blocked';
    return 'pr-pending';
}

// ─── PROCUREMENT MODAL ────────────────────────────────────────────────────────
function openProcurementModal() {
    document.getElementById('procModal').classList.add('open');
    document.getElementById('modalRouteResults').innerHTML = '';
}

function closeProcurementModal() {
    document.getElementById('procModal').classList.remove('open');
}

function closeModalOutside(e) {
    if (e.target === document.getElementById('procModal')) closeProcurementModal();
}

async function evaluateRoutes() {
    const temp = document.getElementById('fm_temp').value;
    const urgency = document.getElementById('fm_urgency').value;
    const qty = parseFloat(document.getElementById('fm_qty').value) || 10;

    const res = await fetch('/api/routes/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ temp_range: temp, urgency, qty })
    });
    const data = await res.json();

    document.getElementById('modalRouteResults').innerHTML = data.routes.map(r => `
        <div class="modal-route-row ${r.recommended ? 'recommended' : ''}">
            <span class="modal-route-mode">${r.name}</span>
            <span class="modal-route-days">${r.days}d transit</span>
            <span class="modal-route-cost">$${r.cost.toLocaleString()}</span>
            <span style="font-family:'JetBrains Mono',monospace;font-size:10px;color:var(--muted)">CO₂ ${r.co2}</span>
            <span class="modal-route-score">Score ${r.score}</span>
            ${r.recommended ? '<span class="modal-rec-badge">✓ Optimal</span>' : ''}
        </div>
    `).join('');
}

async function submitProcurement() {
    const item = document.getElementById('fm_item').value.trim();
    const qty = parseFloat(document.getElementById('fm_qty').value);

    if (!item || !qty) {
        showToast('Please fill in material name and quantity.', 'error');
        return;
    }

    const payload = {
        user_id: userId,
        item,
        qty,
        unit: document.getElementById('fm_unit').value,
        temp_range: document.getElementById('fm_temp').value,
        urgency: document.getElementById('fm_urgency').value,
        dest: document.getElementById('fm_dest').value,
        notes: document.getElementById('fm_notes').value,
    };

    const res = await fetch('/api/procurement/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });

    const data = await res.json();

    if (data.success) {
        closeProcurementModal();
        showToast(`✓ ${data.pr_id} submitted successfully`, 'success');
        await refreshData();
    } else {
        showToast('Submission failed. Please try again.', 'error');
    }
}

// ─── COMPLIANCE ───────────────────────────────────────────────────────────────
function renderCompliance(docs) {
    const tbody = document.getElementById('complianceBody');
    tbody.innerHTML = docs.map(d => {
        const statusCls = getCompStatusCls(d.status);
        const expColor = d.status === 'Expired' || d.status === 'Action Required' ? '#ef4444' : 'inherit';

        return `
        <tr>
            <td style="font-weight:600">${d.doc}</td>
            <td><span class="comp-ref">${d.ref}</span></td>
            <td><span class="pr-id">${d.shipment || '—'}</span></td>
            <td><span class="comp-status ${statusCls}">${d.status}</span></td>
            <td style="font-family:'JetBrains Mono',monospace;font-size:11px;color:${expColor}">${d.expires}</td>
            <td><button class="btn-download" onclick="showToast('Downloading ${d.ref}…', 'success')">↓ Download</button></td>
        </tr>`;
    }).join('');
}

function getCompStatusCls(s) {
    if (s === 'Valid') return 'comp-valid';
    if (s === 'Clean') return 'comp-clean';
    if (s === 'Pending') return 'comp-pending';
    if (s === 'Action Required') return 'comp-action';
    if (s === 'Expired') return 'comp-expired';
    return 'comp-pending';
}

// ─── ALERTS ───────────────────────────────────────────────────────────────────
function renderAlerts(alerts) {
    const list = document.getElementById('alertList');

    if (!alerts || alerts.length === 0) {
        list.innerHTML = `<div style="padding:40px;text-align:center;font-family:'JetBrains Mono',monospace;font-size:11px;color:var(--muted)">No active alerts for your tenant.</div>`;
        return;
    }

    list.innerHTML = alerts.map(a => `
        <div class="alert-item alert-${a.type}">
            <div class="alert-dot"></div>
            <div style="flex:1">
                <div class="alert-msg">${a.msg}</div>
                ${a.shipment !== '—' ? `<div class="alert-ref">${a.shipment}</div>` : ''}
            </div>
            <div class="alert-time">${a.time}</div>
        </div>
    `).join('');
}

// ─── AUDIT LOG ────────────────────────────────────────────────────────────────
function renderAuditLog(log) {
    const list = document.getElementById('auditList');
    if (!log || log.length === 0) {
        list.innerHTML = '<div style="padding:20px;font-family:\'JetBrains Mono\',monospace;font-size:11px;color:var(--muted)">No audit entries visible at your access level.</div>';
        return;
    }

    list.innerHTML = log.map(entry => `
        <div class="audit-item">
            <span class="audit-ts">${entry.ts}</span>
            <span class="audit-user">${entry.user}</span>
            <span class="audit-action">${entry.action}</span>
        </div>
    `).join('');
}

// ─── TOAST ────────────────────────────────────────────────────────────────────
let toastTimer;
function showToast(msg, type = '') {
    const toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.className = `toast ${type} show`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.className = 'toast'; }, 3500);
}

// ─── CHART INSTANCES (kept for update) ───────────────────────────────────────
const CHARTS = {};

// Chart.js global defaults for dark theme
function applyChartDefaults() {
    Chart.defaults.color = '#475569';
    Chart.defaults.borderColor = 'rgba(99,179,237,0.07)';
    Chart.defaults.font.family = "'JetBrains Mono', monospace";
    Chart.defaults.font.size = 10;
}

// ─── MASTER CHART RENDERER ───────────────────────────────────────────────────
function renderCharts(data) {
    applyChartDefaults();
    renderRiskDonut(data.shipments);
    renderInvDonut(data.inventory);
    renderUrgencyDonut(data.procurement);
    renderModeBar(data.shipments);
    renderProcBar(data.procurement);
    renderTempLine(data.shipments);
    renderRouteRadar();
}

// ─── HELPER: destroy & recreate chart ────────────────────────────────────────
function makeChart(id, config) {
    if (CHARTS[id]) { CHARTS[id].destroy(); }
    const ctx = document.getElementById(id);
    if (!ctx) return;
    CHARTS[id] = new Chart(ctx, config);
}

// ─── HELPER: build donut legend HTML ─────────────────────────────────────────
function buildLegend(containerId, labels, colors, values) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = labels.map((l, i) => `
        <div class="legend-row-item">
            <div class="legend-row-left">
                <div class="legend-swatch" style="background:${colors[i]}"></div>
                <span>${l}</span>
            </div>
            <span class="legend-count">${values[i]}</span>
        </div>
    `).join('');
}

// ─── 1. SHIPMENT RISK DONUT ───────────────────────────────────────────────────
function renderRiskDonut(ships) {
    const counts = { Low: 0, Medium: 0, High: 0 };
    ships.forEach(s => { if (counts[s.delay_risk] !== undefined) counts[s.delay_risk]++; });
    const labels = ['Low', 'Medium', 'High'];
    const values = [counts.Low, counts.Medium, counts.High];
    const colors = ['#3b82f6', '#f59e0b', '#ef4444'];

    document.getElementById('donutRiskCenter').textContent = ships.length;

    makeChart('chartRiskDonut', {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: colors.map(c => c + 'cc'),
                borderColor: colors,
                borderWidth: 2,
                hoverOffset: 6,
            }]
        },
        options: {
            cutout: '72%',
            animation: { animateRotate: true, duration: 800 },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: ctx => ` ${ctx.label}: ${ctx.raw} shipment${ctx.raw !== 1 ? 's' : ''}`
                    }
                }
            }
        }
    });

    buildLegend('riskLegend', labels, colors, values);
}

// ─── 2. INVENTORY STATUS DONUT ────────────────────────────────────────────────
function renderInvDonut(inv) {
    const counts = { Certified: 0, 'In-Review': 0, Expired: 0 };
    inv.forEach(i => { if (counts[i.status] !== undefined) counts[i.status]++; });
    const labels = Object.keys(counts);
    const values = Object.values(counts);
    const colors = ['#22c55e', '#f59e0b', '#ef4444'];

    document.getElementById('donutInvCenter').textContent = inv.length;

    makeChart('chartInvDonut', {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: colors.map(c => c + 'cc'),
                borderColor: colors,
                borderWidth: 2,
                hoverOffset: 6,
            }]
        },
        options: {
            cutout: '72%',
            animation: { animateRotate: true, duration: 900 },
            plugins: {
                legend: { display: false },
                tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ${ctx.raw}` } }
            }
        }
    });

    buildLegend('invLegend', labels, colors, values);
}

// ─── 3. PROCUREMENT URGENCY DONUT ────────────────────────────────────────────
function renderUrgencyDonut(procurement) {
    const counts = { Standard: 0, Express: 0, Critical: 0 };
    procurement.forEach(p => { if (counts[p.urgency] !== undefined) counts[p.urgency]++; });
    const labels = Object.keys(counts);
    const values = Object.values(counts);
    const colors = ['#475569', '#06b6d4', '#ef4444'];

    document.getElementById('donutUrgencyCenter').textContent = procurement.length;

    makeChart('chartUrgencyDonut', {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: colors.map(c => c + 'cc'),
                borderColor: colors,
                borderWidth: 2,
                hoverOffset: 6,
            }]
        },
        options: {
            cutout: '72%',
            animation: { animateRotate: true, duration: 1000 },
            plugins: {
                legend: { display: false },
                tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ${ctx.raw}` } }
            }
        }
    });

    buildLegend('urgencyLegend', labels, colors, values);
}

// ─── 4. TRANSPORT MODE BAR ────────────────────────────────────────────────────
function renderModeBar(ships) {
    const counts = {};
    ships.forEach(s => { counts[s.type] = (counts[s.type] || 0) + 1; });
    const labels = Object.keys(counts);
    const values = Object.values(counts);
    const palette = ['#3b82f6', '#06b6d4', '#8b5cf6', '#f59e0b', '#22c55e'];

    makeChart('chartModeBar', {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Shipments',
                data: values,
                backgroundColor: labels.map((_, i) => palette[i % palette.length] + '99'),
                borderColor: labels.map((_, i) => palette[i % palette.length]),
                borderWidth: 1.5,
                borderRadius: 6,
                borderSkipped: false,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 700 },
            plugins: { legend: { display: false } },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: { color: '#475569' }
                },
                y: {
                    beginAtZero: true,
                    ticks: { stepSize: 1, color: '#475569' },
                    grid: { color: 'rgba(99,179,237,0.06)' }
                }
            }
        }
    });
}

// ─── 5. PROCUREMENT STATUS BAR ────────────────────────────────────────────────
function renderProcBar(procurement) {
    const counts = {};
    procurement.forEach(p => { counts[p.status] = (counts[p.status] || 0) + 1; });
    const labels = Object.keys(counts);
    const values = Object.values(counts);
    const colorMap = {
        'Approved':       '#22c55e',
        'Pending':        '#f59e0b',
        'In-Fulfillment': '#3b82f6',
        'Blocked':        '#ef4444',
    };
    const colors = labels.map(l => colorMap[l] || '#475569');

    makeChart('chartProcBar', {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Requests',
                data: values,
                backgroundColor: colors.map(c => c + '99'),
                borderColor: colors,
                borderWidth: 1.5,
                borderRadius: 6,
                borderSkipped: false,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: 'y',
            animation: { duration: 700 },
            plugins: { legend: { display: false } },
            scales: {
                x: {
                    beginAtZero: true,
                    ticks: { stepSize: 1, color: '#475569' },
                    grid: { color: 'rgba(99,179,237,0.06)' }
                },
                y: {
                    grid: { display: false },
                    ticks: { color: '#94a3b8' }
                }
            }
        }
    });
}

// ─── 6. TEMPERATURE LINE CHART ────────────────────────────────────────────────
function renderTempLine(ships) {
    const labels = Array.from({ length: 12 }, (_, i) => `T-${11 - i}`);
    const lineColors = ['#3b82f6', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6'];

    const datasets = ships.map((s, i) => ({
        label: s.id,
        data: s.telemetry || Array.from({ length: 12 }, () => s.temp + (Math.random() - 0.5) * 0.5),
        borderColor: lineColors[i % lineColors.length],
        backgroundColor: lineColors[i % lineColors.length] + '18',
        borderWidth: 2,
        pointRadius: 2,
        pointHoverRadius: 5,
        tension: 0.4,
        fill: false,
    }));

    makeChart('chartTempLine', {
        type: 'line',
        data: { labels, datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 600 },
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: {
                        color: '#94a3b8',
                        usePointStyle: true,
                        pointStyle: 'circle',
                        boxWidth: 6,
                        padding: 12,
                        font: { size: 9 }
                    }
                },
                tooltip: {
                    callbacks: {
                        label: ctx => ` ${ctx.dataset.label}: ${ctx.raw.toFixed(2)}°C`
                    }
                }
            },
            scales: {
                x: {
                    grid: { color: 'rgba(99,179,237,0.05)' },
                    ticks: { color: '#475569' }
                },
                y: {
                    grid: { color: 'rgba(99,179,237,0.06)' },
                    ticks: {
                        color: '#475569',
                        callback: v => `${v}°C`
                    }
                }
            }
        }
    });
}

// ─── 7. ROUTE PERFORMANCE RADAR ───────────────────────────────────────────────
function renderRouteRadar() {
    // Normalised scores 0-100 across: Speed, Cost Efficiency, Reliability, Low CO2, Temp Capability
    const datasets = [
        {
            label: 'Air Freight',
            data: [95, 20, 96, 15, 100],
            borderColor: '#3b82f6',
            backgroundColor: 'rgba(59,130,246,0.12)',
            borderWidth: 2,
            pointBackgroundColor: '#3b82f6',
            pointRadius: 3,
        },
        {
            label: 'Sea Freight',
            data: [20, 95, 88, 90, 95],
            borderColor: '#22c55e',
            backgroundColor: 'rgba(34,197,94,0.10)',
            borderWidth: 2,
            pointBackgroundColor: '#22c55e',
            pointRadius: 3,
        },
        {
            label: 'Rail',
            data: [55, 70, 93, 95, 70],
            borderColor: '#8b5cf6',
            backgroundColor: 'rgba(139,92,246,0.10)',
            borderWidth: 2,
            pointBackgroundColor: '#8b5cf6',
            pointRadius: 3,
        },
        {
            label: 'Road',
            data: [70, 55, 91, 50, 100],
            borderColor: '#f59e0b',
            backgroundColor: 'rgba(245,158,11,0.10)',
            borderWidth: 2,
            pointBackgroundColor: '#f59e0b',
            pointRadius: 3,
        },
    ];

    makeChart('chartRouteRadar', {
        type: 'radar',
        data: {
            labels: ['Speed', 'Cost Eff.', 'Reliability', 'Low CO₂', 'Temp Cap.'],
            datasets,
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 900 },
            plugins: {
                legend: {
                    display: true,
                    position: 'bottom',
                    labels: {
                        color: '#94a3b8',
                        usePointStyle: true,
                        pointStyle: 'circle',
                        boxWidth: 6,
                        padding: 10,
                        font: { size: 9 }
                    }
                }
            },
            scales: {
                r: {
                    min: 0,
                    max: 100,
                    ticks: {
                        stepSize: 25,
                        color: '#334155',
                        backdropColor: 'transparent',
                        font: { size: 8 }
                    },
                    grid: { color: 'rgba(99,179,237,0.12)' },
                    angleLines: { color: 'rgba(99,179,237,0.10)' },
                    pointLabels: {
                        color: '#94a3b8',
                        font: { size: 10, weight: '600' }
                    }
                }
            }
        }
    });
}