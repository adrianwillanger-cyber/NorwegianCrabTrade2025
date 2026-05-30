(function () {
  'use strict';

  const D = window.CRAB_DATA;

  // ---------- State ----------
  const state = {
    species: 'king',      // king | snow | combined
    view: 'importer',     // importer | exporter
    sort: { key: 'volume', dir: 'desc' },
    search: ''
  };

  // ---------- Helpers ----------
  const fmt = new Intl.NumberFormat('en-US');
  const pct = (n) => (n * 100).toFixed(1) + '%';

  function currentRows() {
    // Merge combined view by name
    if (state.species === 'combined') {
      const map = new Map();
      ['king', 'snow'].forEach((sp) => {
        const rows = state.view === 'importer' ? D[sp].importers : D[sp].exporters;
        rows.forEach((r) => {
          const key = (r.name || '').trim().toUpperCase();
          if (!map.has(key)) {
            map.set(key, {
              name: r.name,
              counterpart: state.view === 'importer' ? r.primaryExporter : r.primaryImporter,
              notes: r.notes || '',
              volume: 0,
              shipments: 0,
              species: new Set()
            });
          }
          const acc = map.get(key);
          acc.volume += r.volume;
          acc.shipments += r.shipments;
          acc.species.add(sp);
          // prefer non-empty notes
          if (!acc.notes && r.notes) acc.notes = r.notes;
        });
      });
      return Array.from(map.values()).map((r, i) => ({
        ...r,
        speciesLabel: Array.from(r.species).map((s) => s === 'king' ? 'King' : 'Snow').join(' + ')
      }));
    }
    const rows = state.view === 'importer' ? D[state.species].importers : D[state.species].exporters;
    return rows.map((r) => ({
      rank: r.rank,
      name: r.name,
      counterpart: state.view === 'importer' ? r.primaryExporter : r.primaryImporter,
      notes: r.notes || '',
      volume: r.volume,
      shipments: r.shipments
    }));
  }

  function totals() {
    const rows = currentRows();
    const volume = rows.reduce((s, r) => s + r.volume, 0);
    const shipments = rows.reduce((s, r) => s + r.shipments, 0);
    return { volume, shipments, count: rows.length, rows };
  }

  // ---------- KPI updater ----------
  function renderKPIs() {
    const { volume, shipments, count, rows } = totals();
    document.getElementById('kpi-volume').textContent = fmt.format(volume);
    document.getElementById('kpi-shipments').textContent = fmt.format(shipments);
    document.getElementById('kpi-avg').textContent =
      shipments > 0 ? fmt.format(Math.round(volume / shipments)) : '—';
    document.getElementById('kpi-parties-label').textContent =
      state.view === 'importer' ? 'Active Importers' : 'Active Exporters';
    document.getElementById('kpi-parties').textContent = count;

    const sorted = [...rows].sort((a, b) => b.volume - a.volume);
    const top = sorted[0];
    if (top) {
      document.getElementById('kpi-top-share').textContent = pct(top.volume / volume);
      document.getElementById('kpi-top-name').textContent = top.name;
    }
  }

  // ---------- Charts ----------
  const PALETTE = {
    primary: '#0A4F5C',
    primaryLite: '#4D8A93',
    accent2: '#C44A2A',
    gold: '#D9A441',
    olive: '#848456',
    teal2: '#1B474D',
    mauve: '#944454',
    cyan: '#BCE2E7',
    brown: '#6E522B',
    gridText: '#6B6F66',
    grid: '#E6E0D2'
  };
  const CHART_COLORS = [
    PALETTE.primary, PALETTE.accent2, PALETTE.teal2, PALETTE.gold,
    PALETTE.mauve, PALETTE.olive, PALETTE.primaryLite, PALETTE.brown,
    PALETTE.cyan, '#A13544', '#7A39BB', '#006494'
  ];

  Chart.defaults.font.family = '"Satoshi", -apple-system, "Segoe UI", sans-serif';
  Chart.defaults.color = PALETTE.gridText;
  Chart.defaults.font.size = 12;

  let barChart, donutChart, scatterChart;

  function renderBarChart() {
    const { rows, volume } = totals();
    const top = [...rows].sort((a, b) => b.volume - a.volume).slice(0, 10).reverse();
    const labels = top.map((r) => r.name.length > 32 ? r.name.slice(0, 30) + '…' : r.name);
    const data = top.map((r) => r.volume);

    document.getElementById('bar-title').textContent =
      `Top 10 ${state.view === 'importer' ? 'U.S. Importers' : 'Norwegian Exporters'} by Volume`;
    document.getElementById('bar-subtitle').textContent =
      `${state.species === 'king' ? 'King crab' : state.species === 'snow' ? 'Snow crab' : 'Combined king + snow'} · pounds imported in 2025`;

    const cfg = {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: top.map((_, i) => i === top.length - 1 ? PALETTE.primary : PALETTE.primaryLite),
          borderRadius: 4,
          barThickness: 'flex',
          maxBarThickness: 46
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `${fmt.format(ctx.raw)} lbs · ${pct(ctx.raw / volume)} of total`
            }
          }
        },
        scales: {
          x: {
            grid: { color: PALETTE.grid, drawBorder: false },
            ticks: { callback: (v) => fmt.format(v) }
          },
          y: { grid: { display: false } }
        }
      }
    };
    if (barChart) barChart.destroy();
    barChart = new Chart(document.getElementById('bar-chart'), cfg);
  }

  function renderDonut() {
    const { rows, volume } = totals();
    const sorted = [...rows].sort((a, b) => b.volume - a.volume);
    const topN = 6;
    const top = sorted.slice(0, topN);
    const rest = sorted.slice(topN);
    const restSum = rest.reduce((s, r) => s + r.volume, 0);

    const labels = top.map((r) => r.name);
    const data = top.map((r) => r.volume);
    if (restSum > 0) {
      labels.push(`Others (${rest.length})`);
      data.push(restSum);
    }

    const cfg = {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: CHART_COLORS.slice(0, labels.length),
          borderWidth: 2,
          borderColor: '#FFFFFF'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              boxWidth: 10,
              boxHeight: 10,
              padding: 10,
              font: { size: 11 },
              generateLabels: (chart) => {
                const ds = chart.data.datasets[0];
                return chart.data.labels.map((lbl, i) => ({
                  text: `${lbl.length > 24 ? lbl.slice(0, 22) + '…' : lbl} · ${pct(ds.data[i] / volume)}`,
                  fillStyle: ds.backgroundColor[i],
                  strokeStyle: ds.backgroundColor[i],
                  index: i
                }));
              }
            }
          },
          tooltip: {
            callbacks: {
              label: (ctx) => `${fmt.format(ctx.raw)} lbs · ${pct(ctx.raw / volume)}`
            }
          }
        }
      }
    };
    if (donutChart) donutChart.destroy();
    const donutEl = document.getElementById('donut-chart');
    if (donutEl) donutChart = new Chart(donutEl, cfg);
  }

  function renderScatter() {
    const { rows } = totals();
    const points = rows.map((r) => ({
      x: r.shipments,
      y: r.volume,
      r: Math.max(5, Math.min(28, Math.sqrt(r.volume / r.shipments) / 18)),
      label: r.name
    }));

    const cfg = {
      type: 'bubble',
      data: {
        datasets: [{
          label: 'Companies',
          data: points,
          backgroundColor: 'rgba(10, 79, 92, 0.55)',
          borderColor: PALETTE.primary,
          borderWidth: 1.5
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const p = ctx.raw;
                return [
                  p.label,
                  `Shipments: ${p.x}`,
                  `Volume: ${fmt.format(p.y)} lbs`,
                  `Avg/shipment: ${fmt.format(Math.round(p.y / p.x))} lbs`
                ];
              }
            }
          }
        },
        scales: {
          x: {
            title: { display: true, text: 'Shipments (count)', color: PALETTE.gridText },
            grid: { color: PALETTE.grid, drawBorder: false },
            beginAtZero: true
          },
          y: {
            title: { display: true, text: 'Volume (pounds)', color: PALETTE.gridText },
            grid: { color: PALETTE.grid, drawBorder: false },
            beginAtZero: true,
            ticks: { callback: (v) => fmt.format(v) }
          }
        }
      }
    };
    if (scatterChart) scatterChart.destroy();
    const scatterEl = document.getElementById('scatter-chart');
    if (scatterEl) scatterChart = new Chart(scatterEl, cfg);
  }

  // ---------- Table ----------
  function renderTable() {
    const { rows, volume } = totals();
    const search = state.search.trim().toLowerCase();

    let display = rows.map((r, i) => ({
      ...r,
      share: r.volume / volume,
      rank: r.rank || (i + 1)
    }));

    if (search) {
      display = display.filter((r) =>
        (r.name && r.name.toLowerCase().includes(search)) ||
        (r.counterpart && r.counterpart.toLowerCase().includes(search)) ||
        (r.notes && r.notes.toLowerCase().includes(search))
      );
    }

    const { key, dir } = state.sort;
    display.sort((a, b) => {
      let av = a[key], bv = b[key];
      if (typeof av === 'string') av = av.toLowerCase();
      if (typeof bv === 'string') bv = bv.toLowerCase();
      if (av < bv) return dir === 'asc' ? -1 : 1;
      if (av > bv) return dir === 'asc' ? 1 : -1;
      return 0;
    });

    const tbody = document.getElementById('table-body');
    if (!tbody) return;
    const rank = (i) => `<td class="num rank-cell">${i + 1}</td>`;
    tbody.innerHTML = display.map((r, i) => `
      <tr>
        ${rank(i)}
        <td class="company">${escapeHtml(r.name)}</td>
        <td>${escapeHtml(r.counterpart || '—')}</td>
        <td class="notes">${escapeHtml(r.notes || '')}</td>
        <td class="num">${fmt.format(r.volume)}</td>
        <td class="num">${fmt.format(r.shipments)}</td>
        <td class="num">
          <span class="share-bar"><span style="width:${(r.share * 100).toFixed(1)}%"></span></span>
          ${pct(r.share)}
        </td>
      </tr>
    `).join('');

    // titles
    const tt = document.getElementById('table-title');
    if (tt) tt.textContent =
      state.view === 'importer' ? 'U.S. Importer Detail' : 'Norwegian Exporter Detail';
    const thc = document.getElementById('th-counterpart');
    if (thc) thc.textContent =
      state.view === 'importer' ? 'Primary Norwegian Exporter' : 'Primary U.S. Importer';
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // ---------- Renders all ----------
  function renderAll() {
    renderKPIs();
    renderBarChart();
    renderDonut();
    renderScatter();
    renderTable();
  }

  // ---------- Event wiring ----------
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      state.species = btn.dataset.species;
      renderAll();
    });
  });

  document.querySelectorAll('.view-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.view-btn').forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      state.view = btn.dataset.view;
      renderAll();
    });
  });

  document.querySelectorAll('th[data-sort]').forEach((th) => {
    th.addEventListener('click', () => {
      const key = th.dataset.sort;
      if (state.sort.key === key) {
        state.sort.dir = state.sort.dir === 'asc' ? 'desc' : 'asc';
      } else {
        state.sort.key = key;
        state.sort.dir = (key === 'name' || key === 'counterpart' || key === 'notes') ? 'asc' : 'desc';
      }
      renderTable();
    });
  });

  const tableSearch = document.getElementById('table-search');
  if (tableSearch) tableSearch.addEventListener('input', (e) => {
    state.search = e.target.value;
    renderTable();
  });

  renderAll();
})();
