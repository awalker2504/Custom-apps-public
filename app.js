// CCRT PWA with UK auto-fetch, history, and charts.
// Storage helpers
const $ = (sel, el=document) => el.querySelector(sel);
const $$ = (sel, el=document) => [...el.querySelectorAll(sel)];
const deepClone = (o) => JSON.parse(JSON.stringify(o));

const DEFAULT_PROFILE = {
  meta: { name: "UK", version: 2 },
  settings: { autoSnapshot: true },
  indicators: [
    {
      id: "policyRates",
      name: "Central Bank Policy Rates (UK)",
      description: "Bank Rate changes over the last 24 months (bps).",
      fields: [
        { key: "cumChangeBps", label: "Cumulative Change (bps, 24m)", type: "number", value: 0 },
        { key: "months", label: "Months Observed", type: "number", value: 24 },
      ],
      thresholds: [
        { label: "OK", rule: (vals) => vals.cumChangeBps < 100 },
        { label: "WARN", rule: (vals) => vals.cumChangeBps >= 100 && vals.cumChangeBps < 300 },
        { label: "DANGER", rule: (vals) => vals.cumChangeBps >= 300 },
      ],
      actions: {
        OK: "Normal positioning; review quarterly.",
        WARN: "Tilt to cash (strong FX), short-duration bills, begin gold accumulation.",
        DANGER: "Defensive stance: cash + T-bills, gold core position, reduce high-debt equities."
      },
      notes: "",
      history: [] // [{t: ISO, v: number}]
    },
    {
      id: "yieldCurve",
      name: "Yield Curve (UK 10Y-2Y)",
      description: "Inversion indicates recession risk / credit squeeze.",
      fields: [
        { key: "spreadBps", label: "10Y-2Y Spread (bps)", type: "number", value: 0 }
      ],
      thresholds: [
        { label: "OK", rule: (vals) => vals.spreadBps > 0 },
        { label: "WARN", rule: (vals) => vals.spreadBps <= 0 && vals.spreadBps > -50 },
        { label: "DANGER", rule: (vals) => vals.spreadBps <= -50 },
      ],
      actions: {
        OK: "Neutral curve; maintain diversification.",
        WARN: "Reduce cyclicals; add defensives (cash, gold).",
        DANGER: "High recession risk: prioritize short-duration, consider tactical hedges."
      },
      notes: "",
      history: []
    },
    {
      id: "creditSpreads",
      name: "Credit Spreads (HY over Gov)",
      description: "Widening junk spreads signal stress & defaults.",
      fields: [
        { key: "spreadBps", label: "HY Spread (bps)", type: "number", value: 400 }
      ],
      thresholds: [
        { label: "OK", rule: (vals) => vals.spreadBps < 350 },
        { label: "WARN", rule: (vals) => vals.spreadBps >= 350 && vals.spreadBps < 500 },
        { label: "DANGER", rule: (vals) => vals.spreadBps >= 500 },
      ],
      actions: {
        OK: "Spreads calm.",
        WARN: "Avoid lower-quality credit; prepare hedges.",
        DANGER: "Default risk rising: avoid corp credit; consider inverse bond/equity hedges."
      },
      notes: "",
      history: []
    },
    {
      id: "bankStress",
      name: "Bank Stress Signals",
      description: "CDS spikes, failures, emergency backstops.",
      fields: [
        { key: "cdsSpike", label: "Bank CDS Spiking? (yes=1/no=0)", type: "number", value: 0 },
        { key: "failures", label: "Recent Bank Failures (count, 90d)", type: "number", value: 0 },
      ],
      thresholds: [
        { label: "OK", rule: (vals) => vals.cdsSpike == 0 && vals.failures == 0 },
        { label: "WARN", rule: (vals) => (vals.cdsSpike == 1 && vals.failures == 0) || (vals.cdsSpike == 0 && vals.failures >= 1) },
        { label: "DANGER", rule: (vals) => vals.cdsSpike == 1 && vals.failures >= 1 },
      ],
      actions: {
        OK: "System stable.",
        WARN: "Diversify deposits; hold cash & metals.",
        DANGER: "Credit freeze risk: increase gold/silver; ensure liquidity at strong banks."
      },
      notes: "",
      history: []
    },
    {
      id: "inflationPolicy",
      name: "Inflation vs Policy (Pivot Risk)",
      description: "Cutting rates while inflation high → fiat risk.",
      fields: [
        { key: "cpi", label: "Inflation YoY (%)", type: "number", value: 3.0 },
        { key: "policyRate", label: "Policy Rate (%)", type: "number", value: 3.0 },
        { key: "policyDirection", label: "Policy Direction (-1 cut / 0 flat / 1 hike)", type: "number", value: 0 },
      ],
      thresholds: [
        { label: "OK", rule: (vals) => !(vals.cpi >= 5 && vals.policyDirection < 0) },
        { label: "WARN", rule: (vals) => vals.cpi >= 3 && vals.policyDirection < 0 },
        { label: "DANGER", rule: (vals) => vals.cpi >= 5 && vals.policyDirection < 0 },
      ],
      actions: {
        OK: "No fiat stress signal.",
        WARN: "Watch for currency weakness; start adding hard assets.",
        DANGER: "Fiat confidence risk: prioritize precious metals, BTC, commodities, foreign hard FX."
      },
      notes: "",
      history: []
    },
    {
      id: "currency",
      name: "Currency Strength (GBP)",
      description: "Sharp GBP devaluations / controls are late-stage signals.",
      fields: [
        { key: "devalPct", label: "GBP vs USD (90d % change)", type: "number", value: 0 },
        { key: "controls", label: "Capital Controls? (yes=1/no=0)", type: "number", value: 0 },
      ],
      thresholds: [
        { label: "OK", rule: (vals) => vals.devalPct > -5 && vals.controls == 0 },
        { label: "WARN", rule: (vals) => vals.devalPct <= -5 && vals.devalPct > -15 },
        { label: "DANGER", rule: (vals) => vals.devalPct <= -15 || vals.controls == 1 },
      ],
      actions: {
        OK: "Currency stable.",
        WARN: "Hold some foreign cash; raise metals allocation.",
        DANGER: "Local fiat at risk: move to USD/CHF/SGD if available; metals & crypto."
      },
      notes: "",
      history: []
    },
    {
      id: "sovereign",
      name: "Sovereign Funding Stress (UK)",
      description: "Failed auctions, widening sovereign CDS.",
      fields: [
        { key: "cdsBps", label: "UK 5Y CDS (bps)", type: "number", value: 50 },
        { key: "failedAuctions", label: "Failed/Weak Auctions (90d)", type: "number", value: 0 },
      ],
      thresholds: [
        { label: "OK", rule: (vals) => vals.cdsBps < 100 && vals.failedAuctions == 0 },
        { label: "WARN", rule: (vals) => (vals.cdsBps >= 100 && vals.cdsBps < 250) || (vals.failedAuctions >= 1) },
        { label: "DANGER", rule: (vals) => vals.cdsBps >= 250 || vals.failedAuctions >= 2 },
      ],
      actions: {
        OK: "Debt seen as safe.",
        WARN: "Avoid long bonds; prefer short duration.",
        DANGER: "Sovereign credibility risk: exit long govies; hard assets & foreign cash."
      },
      notes: "",
      history: []
    }
  ]
};

const app = {
  state: { profile: null, fredKey: '', deferredPrompt: null },
  // ---- lifecycle ----
  init() {
    // PWA install
    const installBtn = $('#installBtn');
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.state.deferredPrompt = e;
      installBtn.style.display = 'inline-block';
    });
    installBtn.addEventListener('click', async () => {
      if (this.state.deferredPrompt) {
        this.state.deferredPrompt.prompt();
        const choice = await this.state.deferredPrompt.userChoice;
        this.state.deferredPrompt = null;
        installBtn.style.display = 'none';
      }
    });

    // Wire buttons
    $('#saveProfile').addEventListener('click', () => this.saveProfile());
    $('#loadProfile').addEventListener('click', () => {
      const name = $('#profileName').value.trim() || 'UK';
      this.loadProfile(name);
      this.tryRestoreDraft();
    });
    $('#resetAll').addEventListener('click', () => { if (confirm('Reset all indicators?')) this.reset(); });
    $('#exportProfile').addEventListener('click', () => this.exportProfile());
    $('#importProfile').addEventListener('click', () => $('#importFile').click());
    $('#importFile').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) this.importProfile(file);
      e.target.value = '';
    });
    $('#saveKeys').addEventListener('click', () => {
      const key = $('#fredKey').value.trim();
      if (key) {
        localStorage.setItem('ccrt_fred_key', key);
        alert('Saved FRED API key.');
      }
    });
    $('#testFetch').addEventListener('click', () => this.updateUKData());
    $('#snapshot').addEventListener('click', () => this.snapshot());
    $('#autoSnapshot').addEventListener('change', (e) => {
      this.state.profile.settings.autoSnapshot = e.target.checked;
      this.saveDraft();
    });

    // Load keys
    this.state.fredKey = localStorage.getItem('ccrt_fred_key') || '';
    $('#fredKey').value = this.state.fredKey;

    // Load profile
    this.loadProfile('UK');
    this.tryRestoreDraft();

    // Periodic refresh (24h)
    setInterval(() => this.periodicTasks(), 24 * 60 * 60 * 1000);
  },
  periodicTasks() {
    this.updateUKData();
    if (this.state.profile.settings.autoSnapshot) this.snapshot();
  },

  // ---- profile storage ----
  loadProfile(name) {
    const key = `ccrt_profile_${name}`;
    const json = localStorage.getItem(key);
    if (json) {
      try { this.state.profile = JSON.parse(json); }
      catch { this.state.profile = deepClone(DEFAULT_PROFILE); this.state.profile.meta.name = name; }
    } else {
      this.state.profile = deepClone(DEFAULT_PROFILE);
      this.state.profile.meta.name = name;
    }
    $('#profileName').value = this.state.profile.meta.name;
    $('#autoSnapshot').checked = !!this.state.profile.settings?.autoSnapshot;
    this.render();
  },
  saveProfile() {
    const name = $('#profileName').value.trim() || 'UK';
    this.state.profile.meta.name = name;
    localStorage.setItem(`ccrt_profile_${name}`, JSON.stringify(this.state.profile));
    alert(`Saved profile "${name}".`);
  },
  exportProfile() {
    const name = this.state.profile.meta.name || 'profile';
    const blob = new Blob([JSON.stringify(this.state.profile, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${name.replace(/\s+/g,'_')}.ccrt.json`;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  },
  importProfile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const json = JSON.parse(reader.result);
        this.state.profile = json;
        $('#profileName').value = this.state.profile.meta.name || 'Imported';
        this.render();
      } catch { alert('Invalid JSON'); }
    };
    reader.readAsText(file);
  },
  reset() {
    const name = $('#profileName').value.trim() || 'UK';
    this.state.profile = deepClone(DEFAULT_PROFILE);
    this.state.profile.meta.name = name;
    this.render();
  },
  saveDraft() {
    const name = this.state.profile.meta.name || 'UK';
    localStorage.setItem(`ccrt_profile_${name}_draft`, JSON.stringify(this.state.profile));
  },
  tryRestoreDraft() {
    const name = this.state.profile?.meta?.name || 'UK';
    const json = localStorage.getItem(`ccrt_profile_${name}_draft`);
    if (json) {
      try {
        const draft = JSON.parse(json);
        if (confirm('Restore last draft?')) {
          this.state.profile = draft;
          this.render();
        }
      } catch {}
    }
  },

  // ---- data fetch (UK) ----
  async fetchBankRate() {
    // FRED series: BOEBASE (Bank of England Policy Rate)
    if (!this.state.fredKey) throw new Error('Missing FRED API key');
    const url = `https://api.stlouisfed.org/fred/series/observations?series_id=BOEBASE&api_key=${this.state.fredKey}&file_type=json`;
    const res = await fetch(url);
    const data = await res.json();
    const obs = data.observations.filter(o => o.value !== '.').map(o => ({date: o.date, value: parseFloat(o.value)}));
    const latest = obs[obs.length-1]?.value;
    // compute 24m change
    const d24 = obs[obs.length-1-24] ? obs[obs.length-1-24].value : obs[0].value;
    const changeBps = Math.round((latest - d24) * 100);
    return { latest, changeBps };
  },
  async fetchCPI() {
    // ONS CPIH all items (using CPIH as proxy; adjust if you prefer CPI)
    // Dataset cpih01 (index), we grab latest YoY change via timeseries "cpihyoy"
    // For simplicity, use CPI all items YoY from an accessible endpoint of ONS: cpih01 | time=latest
    const url = "https://api.beta.ons.gov.uk/v1/datasets/cpih01/editions/time-series/versions/1/observations?time=latest";
    const res = await fetch(url);
    const data = await res.json();
    // Find the observation value (index level). We'll approximate YoY via "observation" in % if available, else leave manual.
    // Many ONS endpoints expose "observation". Here we'll attempt to read first entry:
    const val = parseFloat((data.observations?.[0]?.observation) ?? (data.observations?.[0]?.value));
    return { yoy: val };
  },
  async updateUKData() {
    try {
      this.state.fredKey = $('#fredKey').value.trim() || this.state.fredKey;
      const [br, cpi] = await Promise.allSettled([this.fetchBankRate(), this.fetchCPI()]);
      // Update indicators
      const pol = this.findInd('policyRates');
      if (pol && br.status === 'fulfilled') {
        pol.fields.find(f=>f.key==='cumChangeBps').value = br.value.changeBps;
        this.pushHistory(pol, br.value.latest*100); // store latest policy rate in bps as history value
      }
      const inf = this.findInd('inflationPolicy');
      if (inf) {
        if (br.status === 'fulfilled') {
          inf.fields.find(f=>f.key==='policyRate').value = br.value.latest;
          // crude policyDirection: we can't infer change unless we compare last two obs; treat changeBps sign
          inf.fields.find(f=>f.key==='policyDirection').value = Math.sign(br.value.changeBps);
        }
        if (cpi.status === 'fulfilled' && !Number.isNaN(cpi.value.yoy)) {
          inf.fields.find(f=>f.key==='cpi').value = cpi.value.yoy;
          this.pushHistory(inf, cpi.value.yoy);
        }
      }
      this.render();
    } catch (e) {
      console.error('UK fetch failed', e);
      alert('Failed to fetch UK data. Add your FRED API key and try again.');
    }
  },

  // ---- indicator helpers ----
  findInd(id) { return this.state.profile.indicators.find(i => i.id === id); },
  evaluateStatus(thresholds, values) {
    try { if (thresholds[2].rule(values)) return 'DANGER'; if (thresholds[1].rule(values)) return 'WARN'; return 'OK'; }
    catch { return 'OK'; }
  },
  pushHistory(ind, value) {
    const now = new Date().toISOString();
    ind.history = ind.history || [];
    // Avoid duplicate snapshots within same day
    const last = ind.history[ind.history.length-1];
    if (!last || last.t.slice(0,10) !== now.slice(0,10)) {
      ind.history.push({ t: now, v: value });
      this.saveDraft();
    }
  },

  snapshot() {
    // Record current primary numeric value for each indicator to history
    this.state.profile.indicators.forEach(ind => {
      // choose first numeric field as representative value
      const fld = ind.fields.find(f => typeof f.value === 'number');
      if (fld) this.pushHistory(ind, Number(fld.value));
    });
    alert('Snapshot saved.');
    this.render();
  },

  // ---- rendering ----
  render() {
    const grid = $('#grid'); grid.innerHTML = '';
    const pb = $('#playbook'); pb.innerHTML = '';

    this.state.profile.indicators.forEach(ind => {
      const card = document.createElement('div'); card.className = 'card';

      const h3 = document.createElement('h3'); h3.textContent = ind.name; card.appendChild(h3);
      const desc = document.createElement('p'); desc.className = 'small'; desc.textContent = ind.description; card.appendChild(desc);

      // fields
      const wrap = document.createElement('div'); wrap.className = 'kv';
      ind.fields.forEach(f => {
        const div = document.createElement('div');
        const label = document.createElement('label'); label.textContent = f.label;
        const input = document.createElement('input'); input.type = f.type; input.value = f.value;
        input.addEventListener('input', (e) => {
          const v = input.type === 'number' ? Number(e.target.value) : e.target.value;
          f.value = isNaN(v) ? 0 : v; this.render();
        });
        div.appendChild(label); div.appendChild(input); wrap.appendChild(div);
      });
      card.appendChild(wrap);

      // status
      const values = Object.fromEntries(ind.fields.map(f => [f.key, f.value]));
      const statusKey = this.evaluateStatus(ind.thresholds, values);
      const status = document.createElement('div'); status.className = `status ${statusKey.toLowerCase()}`; status.textContent = statusKey; card.appendChild(status);

      // notes
      const notes = document.createElement('textarea');
      notes.placeholder = "Notes… (e.g., data sources, rationale, links)";
      notes.value = ind.notes || '';
      notes.addEventListener('input', (e) => { ind.notes = e.target.value; this.saveDraft(); });
      card.appendChild(notes);

      // chart
      const canvas = document.createElement('canvas'); canvas.className = 'chart'; canvas.width = 600; canvas.height = 140;
      card.appendChild(canvas);
      this.drawLineChart(canvas, ind.history || []);

      grid.appendChild(card);

      // playbook item
      const pbi = document.createElement('div');
      pbi.className = 'playbook-item';
      pbi.innerHTML = `<strong>${ind.name} → <span class="status ${statusKey.toLowerCase()}">${statusKey}</span></strong>
        <div class="small" style="margin-top:6px">${ind.actions[statusKey]}</div>`;
      pb.appendChild(pbi);
    });
  },

  drawLineChart(canvas, series) {
    const ctx = canvas.getContext('2d');
    // Clear
    ctx.clearRect(0,0,canvas.width, canvas.height);
    // Axes padding
    const pad = 10;
    const W = canvas.width - pad*2;
    const H = canvas.height - pad*2;
    const x0 = pad, y0 = pad;

    // No data
    if (!series || series.length < 2) {
      ctx.fillStyle = '#9aa3b2';
      ctx.fillText('No history yet. Click "Snapshot Now" or enable auto-snapshot.', 14, canvas.height/2);
      return;
    }

    // Compute ranges
    const xs = series.map((p, i) => i);
    const ys = series.map(p => p.v);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const yRange = (maxY - minY) || 1;

    // Scale functions
    const sx = (i) => x0 + (i / (xs.length - 1)) * W;
    const sy = (y) => y0 + (1 - (y - minY) / yRange) * H;

    // Grid
    ctx.strokeStyle = '#2b2f45';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let g=0; g<=4; g++) {
      const y = y0 + (g/4)*H;
      ctx.moveTo(x0, y); ctx.lineTo(x0+W, y);
    }
    ctx.stroke();

    // Line
    ctx.strokeStyle = '#5c7cfa';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx(0), sy(ys[0]));
    for (let i=1; i<xs.length; i++) ctx.lineTo(sx(i), sy(ys[i]));
    ctx.stroke();

    // Last point
    const lx = sx(xs.length-1), ly = sy(ys[ys.length-1]);
    ctx.fillStyle = '#e7ebf3';
    ctx.beginPath(); ctx.arc(lx, ly, 3, 0, Math.PI*2); ctx.fill();
  }
};

window.addEventListener('DOMContentLoaded', () => app.init());
