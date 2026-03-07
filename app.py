from flask import Flask, render_template, jsonify, request
import random
import uuid
from datetime import datetime, timedelta

app = Flask(__name__)

# ─── TENANTS ────────────────────────────────────────────────────────────────
TENANTS = {
    "ops":  {"name": "Mysha — Ops Command",  "role": "admin",  "avatar": "M"},
    "t1":   {"name": "Pfizer Global",         "role": "client", "avatar": "P"},
    "t2":   {"name": "Moderna Tx",            "role": "client", "avatar": "Mo"},
    "t3":   {"name": "Johnson & Johnson",     "role": "client", "avatar": "J"},
    "t4":   {"name": "AstraZeneca",           "role": "client", "avatar": "A"},
}

# ─── RAW MATERIAL INVENTORY ─────────────────────────────────────────────────
INVENTORY_DATA = {
    "t1": [
        {"id":"INV-001","item":"mRNA Lipid Nanoparticles","stock":450,"unit":"kg","status":"Certified","risk":"Low","temp_range":"-70°C","expiry":"2026-09-15","supplier":"BioSynth AG","cert":"ISO 13485"},
        {"id":"INV-002","item":"Vial Stoppers (Bromobutyl)","stock":50000,"unit":"pcs","status":"Certified","risk":"Low","temp_range":"Ambient","expiry":"2027-01-10","supplier":"West Pharma","cert":"USP Class VI"},
        {"id":"INV-003","item":"Phospholipid DSPC","stock":120,"unit":"kg","status":"In-Review","risk":"Medium","temp_range":"-20°C","expiry":"2026-07-01","supplier":"Avanti Polar","cert":"Pending"},
    ],
    "t2": [
        {"id":"INV-004","item":"Adjuvant AL03","stock":1200,"unit":"L","status":"In-Review","risk":"Medium","temp_range":"2-8°C","expiry":"2026-06-30","supplier":"GSK Adjuvants","cert":"In Review"},
        {"id":"INV-005","item":"Polysorbate 80","stock":800,"unit":"kg","status":"Certified","risk":"Low","temp_range":"Ambient","expiry":"2026-12-01","supplier":"Croda Pharma","cert":"Ph. Eur."},
    ],
    "t3": [
        {"id":"INV-006","item":"Viral Vector AAV9","stock":85,"unit":"L","status":"Certified","risk":"Low","temp_range":"-70°C","expiry":"2026-08-20","supplier":"VectorBio","cert":"GMP Grade A"},
        {"id":"INV-007","item":"Sucrose Stabiliser","stock":2000,"unit":"kg","status":"Certified","risk":"Low","temp_range":"Ambient","expiry":"2027-03-15","supplier":"Cargill Pharma","cert":"USP/NF"},
    ],
    "t4": [
        {"id":"INV-008","item":"Buffer Solution X9","stock":9000,"unit":"L","status":"Expired","risk":"High","temp_range":"2-8°C","expiry":"2025-12-01","supplier":"Sigma Aldrich","cert":"EXPIRED"},
        {"id":"INV-009","item":"Tween 20 Surfactant","stock":350,"unit":"kg","status":"Certified","risk":"Low","temp_range":"Ambient","expiry":"2026-11-15","supplier":"Merck KGaA","cert":"Ph. Eur."},
    ],
}

# ─── SHIPMENTS ───────────────────────────────────────────────────────────────
SHIPMENTS = [
    {"id":"PF-9021","tenant":"t1","type":"Air","carrier":"DHL Aero","temp":4.2,"range":"2-8°C","lat":50.0,"lng":8.5,"origin":"Frankfurt","dest":"Mumbai","delay_risk":"Low","progress":72,"eta":"2026-03-11","co2":"1.2t","cost":18400,"status":"In Transit"},
    {"id":"MD-3341","tenant":"t2","type":"Sea","carrier":"Maersk Cold","temp":-71.4,"range":"-70°C","lat":40.7,"lng":-74.0,"origin":"Newark","dest":"Singapore","delay_risk":"Medium","progress":38,"eta":"2026-03-22","co2":"0.4t","cost":6200,"status":"Port Hold"},
    {"id":"JJ-1002","tenant":"t3","type":"Road","carrier":"FedEx Custom","temp":5.1,"range":"2-8°C","lat":34.0,"lng":-118.2,"origin":"Los Angeles","dest":"Mexico City","delay_risk":"High","progress":18,"eta":"2026-03-09","co2":"0.08t","cost":3100,"status":"Customs Delay"},
    {"id":"AZ-8820","tenant":"t4","type":"Rail","carrier":"DB Cargo","temp":3.9,"range":"2-8°C","lat":52.5,"lng":13.4,"origin":"Berlin","dest":"Warsaw","delay_risk":"Low","progress":91,"eta":"2026-03-09","co2":"0.05t","cost":1900,"status":"On Schedule"},
    {"id":"PF-9044","tenant":"t1","type":"Sea","carrier":"CMA CGM Cryo","temp":-19.8,"range":"-20°C","lat":1.35,"lng":103.8,"origin":"Singapore","dest":"Chicago","delay_risk":"Low","progress":55,"eta":"2026-03-18","co2":"0.6t","cost":9800,"status":"In Transit"},
]

# ─── PROCUREMENT REQUESTS ────────────────────────────────────────────────────
PROCUREMENT_REQUESTS = [
    {"id":"PR-4401","tenant":"t1","item":"mRNA Lipid Nanoparticles","qty":50,"unit":"kg","temp_range":"-70°C","urgency":"Standard","status":"Approved","submitted":"2026-03-01","eta":"2026-03-14","cost_est":24000},
    {"id":"PR-4402","tenant":"t2","item":"Adjuvant AL03","qty":200,"unit":"L","temp_range":"2-8°C","urgency":"Express","status":"Pending","submitted":"2026-03-06","eta":"2026-03-10","cost_est":8800},
    {"id":"PR-4403","tenant":"t3","item":"Viral Vector AAV9","qty":10,"unit":"L","temp_range":"-70°C","urgency":"Critical","status":"In-Fulfillment","submitted":"2026-03-07","eta":"2026-03-09","cost_est":62000},
    {"id":"PR-4404","tenant":"t4","item":"Buffer Solution X9","qty":500,"unit":"L","temp_range":"2-8°C","urgency":"Standard","status":"Blocked","submitted":"2026-03-05","eta":"TBD","cost_est":1200},
    {"id":"PR-4405","tenant":"t1","item":"Phospholipid DSPC","qty":30,"unit":"kg","temp_range":"-20°C","urgency":"Standard","status":"Pending","submitted":"2026-03-08","eta":"2026-03-16","cost_est":15000},
]

# ─── COMPLIANCE DOCS ─────────────────────────────────────────────────────────
COMPLIANCE_DOCS = {
    "t1": [
        {"doc":"Certificate of Analysis","ref":"COA-PF-2026-031","status":"Valid","expires":"2026-09-01","shipment":"PF-9021"},
        {"doc":"GDP Transport Certificate","ref":"GDP-PF-9021","status":"Valid","expires":"2026-03-11","shipment":"PF-9021"},
        {"doc":"Temperature Excursion Log","ref":"TEL-PF-9021","status":"Clean","expires":"N/A","shipment":"PF-9021"},
        {"doc":"Import Permit — India","ref":"IMP-IN-PF9021","status":"Valid","expires":"2026-03-15","shipment":"PF-9021"},
    ],
    "t2": [
        {"doc":"Certificate of Analysis","ref":"COA-MD-2026-028","status":"Pending","expires":"—","shipment":"MD-3341"},
        {"doc":"Customs Declaration SG","ref":"CUS-SG-MD3341","status":"Valid","expires":"2026-03-22","shipment":"MD-3341"},
    ],
    "t3": [
        {"doc":"GMP Certificate — VectorBio","ref":"GMP-JJ-2026","status":"Valid","expires":"2026-08-20","shipment":"JJ-1002"},
        {"doc":"Customs Hold Notice — MEX","ref":"CHN-MEX-JJ1002","status":"Action Required","expires":"2026-03-09","shipment":"JJ-1002"},
    ],
    "t4": [
        {"doc":"Certificate of Analysis","ref":"COA-AZ-2025-EXP","status":"Expired","expires":"2025-12-01","shipment":"AZ-8820"},
        {"doc":"Rail Waybill — DB Cargo","ref":"RWB-AZ-8820","status":"Valid","expires":"2026-03-09","shipment":"AZ-8820"},
    ],
}

# ─── ALERTS ──────────────────────────────────────────────────────────────────
ALERTS = {
    "t1": [
        {"id":"ALT-001","type":"warning","msg":"PF-9044: Temperature spike detected +0.4°C above baseline","time":"10 min ago","shipment":"PF-9044"},
    ],
    "t2": [
        {"id":"ALT-002","type":"critical","msg":"MD-3341: Port hold extended — estimated 18h delay","time":"2h ago","shipment":"MD-3341"},
    ],
    "t3": [
        {"id":"ALT-003","type":"critical","msg":"JJ-1002: Customs clearance stalled — action required","time":"5h ago","shipment":"JJ-1002"},
        {"id":"ALT-004","type":"warning","msg":"JJ-1002: Ambient temp 5.1°C — near upper excursion limit","time":"1h ago","shipment":"JJ-1002"},
    ],
    "t4": [
        {"id":"ALT-005","type":"info","msg":"AZ-8820: Arrival in 4h — prepare receiving dock","time":"30 min ago","shipment":"AZ-8820"},
    ],
    "ops": [
        {"id":"ALT-006","type":"critical","msg":"INV-008: Buffer Solution X9 certification expired","time":"3 days ago","shipment":"—"},
        {"id":"ALT-007","type":"warning","msg":"PR-4402: Moderna express order awaiting procurement approval","time":"1h ago","shipment":"—"},
        {"id":"ALT-003","type":"critical","msg":"JJ-1002: Customs clearance stalled — action required","time":"5h ago","shipment":"JJ-1002"},
        {"id":"ALT-002","type":"critical","msg":"MD-3341: Port hold — 18h delay forecast","time":"2h ago","shipment":"MD-3341"},
    ],
}

# ─── ROUTE OPTIONS (for procurement routing engine) ─────────────────────────
ROUTES = {
    "air":  {"name":"Air Freight","days":2,"cost_per_kg":85,"co2":"High","reliability":96,"temp_capable":["-70°C","-20°C","2-8°C"]},
    "sea":  {"name":"Sea Freight","days":18,"cost_per_kg":12,"co2":"Low","reliability":88,"temp_capable":["-70°C","-20°C","2-8°C"]},
    "rail": {"name":"Rail Cargo","days":6,"cost_per_kg":28,"co2":"Very Low","reliability":93,"temp_capable":["2-8°C","-20°C"]},
    "road": {"name":"Refrigerated Road","days":3,"cost_per_kg":45,"co2":"Medium","reliability":91,"temp_capable":["2-8°C","-20°C","-70°C"]},
}

# ─── AUDIT LOG ───────────────────────────────────────────────────────────────
AUDIT_LOG = [
    {"ts":"2026-03-08 01:42","user":"ops","action":"Approved PR-4401 for Pfizer — mRNA Lipids 50kg"},
    {"ts":"2026-03-07 18:11","user":"t3","action":"Submitted PR-4403 — Viral Vector AAV9 Critical urgency"},
    {"ts":"2026-03-07 10:05","user":"ops","action":"Flagged INV-008 AstraZeneca — expired certification"},
    {"ts":"2026-03-06 22:30","user":"t2","action":"Submitted PR-4402 — Adjuvant AL03 Express"},
    {"ts":"2026-03-06 14:00","user":"ops","action":"Carrier capacity allocated: DHL Aero PF-9021"},
    {"ts":"2026-03-05 09:15","user":"t4","action":"Submitted PR-4404 — Buffer Solution X9"},
    {"ts":"2026-03-04 16:40","user":"ops","action":"Temperature excursion cleared on PF-9021"},
]

# ─── TELEMETRY HISTORY (sparkline data) ─────────────────────────────────────
def gen_telemetry(base, variance, n=12):
    return [round(base + random.uniform(-variance, variance), 2) for _ in range(n)]

# ─── ROUTES ──────────────────────────────────────────────────────────────────
@app.route('/')
def home(): return render_template('index.html')

@app.route('/login')
def login_page(): return render_template('login.html')

@app.route('/api/data/<user_id>')
def get_data(user_id):
    user = TENANTS.get(user_id)
    if not user: return jsonify({"error": "Unauthorized"}), 403

    is_admin = user['role'] == 'admin'

    if is_admin:
        visible_shipments = SHIPMENTS
        visible_inventory = [{"tenant": tid, **item}
                             for tid, items in INVENTORY_DATA.items()
                             for item in items]
        visible_procurement = PROCUREMENT_REQUESTS
        visible_compliance = [{"tenant": tid, **doc}
                               for tid, docs in COMPLIANCE_DOCS.items()
                               for doc in docs]
        visible_alerts = ALERTS.get("ops", [])
    else:
        visible_shipments = [s for s in SHIPMENTS if s['tenant'] == user_id]
        visible_inventory = INVENTORY_DATA.get(user_id, [])
        visible_procurement = [p for p in PROCUREMENT_REQUESTS if p['tenant'] == user_id]
        visible_compliance = COMPLIANCE_DOCS.get(user_id, [])
        visible_alerts = ALERTS.get(user_id, [])

    # Live telemetry simulation
    for s in visible_shipments:
        s['temp'] = round(s['temp'] + random.uniform(-0.15, 0.15), 2)
        s['capacity'] = random.randint(68, 98)
        s['telemetry'] = gen_telemetry(s['temp'], 0.3)

    # Stats
    high_risk = sum(1 for s in visible_shipments if s['delay_risk'] == 'High')
    expired_inv = sum(1 for i in visible_inventory if i.get('status') == 'Expired')
    pending_docs = sum(1 for d in visible_compliance if d.get('status') in ['Pending','Action Required','Expired'])

    return jsonify({
        "user": user,
        "shipments": visible_shipments,
        "inventory": visible_inventory,
        "procurement": visible_procurement,
        "compliance": visible_compliance,
        "alerts": visible_alerts,
        "audit_log": AUDIT_LOG if is_admin else [],
        "routes": ROUTES,
        "stats": {
            "active_shipments": len(visible_shipments),
            "global_alerts": len(visible_alerts),
            "avg_compliance": "98.4%",
            "fleet_utilization": "82%",
            "high_risk_shipments": high_risk,
            "expired_inventory": expired_inv,
            "pending_docs": pending_docs,
            "total_procurement": len(visible_procurement),
        }
    })

@app.route('/api/procurement/submit', methods=['POST'])
def submit_procurement():
    data = request.json
    user_id = data.get('user_id')
    user = TENANTS.get(user_id)
    if not user: return jsonify({"error": "Unauthorized"}), 403

    pr_id = f"PR-{random.randint(5000,9999)}"
    new_pr = {
        "id": pr_id,
        "tenant": user_id,
        "item": data.get('item'),
        "qty": data.get('qty'),
        "unit": data.get('unit', 'kg'),
        "temp_range": data.get('temp_range'),
        "urgency": data.get('urgency', 'Standard'),
        "status": "Pending",
        "submitted": datetime.now().strftime("%Y-%m-%d"),
        "eta": "TBD",
        "cost_est": random.randint(3000, 80000),
    }
    PROCUREMENT_REQUESTS.append(new_pr)
    AUDIT_LOG.insert(0, {
        "ts": datetime.now().strftime("%Y-%m-%d %H:%M"),
        "user": user_id,
        "action": f"Submitted {pr_id} — {new_pr['item']} {new_pr['qty']}{new_pr['unit']} ({new_pr['urgency']})"
    })
    return jsonify({"success": True, "pr_id": pr_id, "request": new_pr})

@app.route('/api/routes/evaluate', methods=['POST'])
def evaluate_routes():
    data = request.json
    temp_range = data.get('temp_range', '2-8°C')
    urgency = data.get('urgency', 'Standard')
    qty = float(data.get('qty', 10))

    results = []
    for key, r in ROUTES.items():
        if temp_range not in r['temp_capable']:
            continue
        score = r['reliability']
        if urgency == 'Critical': score += (10 - r['days']) * 2
        if urgency == 'Express': score += (8 - r['days'])
        results.append({
            "mode": key,
            "name": r['name'],
            "days": r['days'],
            "cost": round(r['cost_per_kg'] * qty),
            "co2": r['co2'],
            "reliability": r['reliability'],
            "score": min(score, 100),
            "recommended": False
        })

    results.sort(key=lambda x: -x['score'])
    if results: results[0]['recommended'] = True
    return jsonify({"routes": results})

if __name__ == '__main__':
    app.run(debug=True, port=5000)