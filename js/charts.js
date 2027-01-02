// ============================================================================
// LevelUP - Data Visualization Charts (Chart.js)
// - Grafik 1: Tren perolehan EXP / durasi selama 7 hari terakhir (Bar Chart)
// - Grafik 2: Perbandingan persentase Fisik vs IQ (Doughnut Chart)
// Otomatis beradaptasi dengan tema Dark/Light Mode.
// ============================================================================

import { getCurrentLocale, t } from './i18n.js';

let trendChart = null;
let ratioChart = null;

/** Membaca warna tema aktif langsung dari CSS variables */
function readThemeColors() {
  const styles = getComputedStyle(document.documentElement);
  return {
    text: styles.getPropertyValue('--chart-text').trim() || '#94A3B8',
    grid: styles.getPropertyValue('--chart-grid').trim() || 'rgba(148,163,184,0.14)',
    fisik: styles.getPropertyValue('--color-fisik').trim() || '#38BDF8',
    iq: styles.getPropertyValue('--color-iq').trim() || '#818CF8',
    surface: styles.getPropertyValue('--bg-surface').trim() || '#1E293B',
  };
}

/** Menghasilkan array 7 hari terakhir (label singkat + kunci YYYY-MM-DD lokal) */
function getLast7Days() {
  const days = [];
  const labelFmt = new Intl.DateTimeFormat(getCurrentLocale(), { weekday: 'short', day: 'numeric' });
  const now = new Date();

  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    days.push({
      key,
      label: labelFmt.format(d),
      exp: 0,
      minutes: 0,
    });
  }
  return days;
}

/** Merender / memperbarui kedua grafik statistik pada tab Level */
export function renderCharts(sessions = []) {
  const ChartLib = window.Chart;
  if (!ChartLib) return;

  const colors = readThemeColors();
  const safeSessions = Array.isArray(sessions) ? sessions : [];

  // ---- Agregasi 7 hari terakhir ----
  const days = getLast7Days();
  const dayMap = new Map(days.map((item) => [item.key, item]));

  let fisikSec = 0;
  let iqSec = 0;

  for (const s of safeSessions) {
    const dur = Math.max(0, Number(s.duration_seconds) || 0);
    const exp = Math.max(0, Number(s.exp_earned) || 0);
    if (s.category === 'Fisik') fisikSec += dur;
    else if (s.category === 'IQ') iqSec += dur;

    if (s.completed_at) {
      const dt = new Date(s.completed_at);
      if (!Number.isNaN(dt.getTime())) {
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
          dt.getDate()
        ).padStart(2, '0')}`;
        const bucket = dayMap.get(key);
        if (bucket) {
          bucket.exp += exp;
          bucket.minutes += Math.round(dur / 60);
        }
      }
    }
  }

  const has7DayData = days.some((d) => d.exp > 0 || d.minutes > 0);
  const totalSec = fisikSec + iqSec;
  const fisikPct = totalSec > 0 ? Math.round((fisikSec / totalSec) * 100) : 0;
  const iqPct = totalSec > 0 ? 100 - fisikPct : 0;

  // Update legend persentase
  const legendFisik = document.getElementById('legendFisikPct');
  const legendIq = document.getElementById('legendIqPct');
  if (legendFisik) legendFisik.textContent = `${fisikPct}%`;
  if (legendIq) legendIq.textContent = `${iqPct}%`;

  // Toggle empty overlay
  const trendEmpty = document.getElementById('trendChartEmpty');
  const ratioEmpty = document.getElementById('ratioChartEmpty');
  trendEmpty?.classList.toggle('hidden', has7DayData);
  ratioEmpty?.classList.toggle('hidden', totalSec > 0);

  // ---- Grafik 1: Bar Chart Tren 7 Hari ----
  const trendCanvas = document.getElementById('trendChart');
  if (trendCanvas) {
    const labels = days.map((d) => d.label);
    const dataExp = days.map((d) => d.exp);

    if (trendChart) {
      trendChart.data.labels = labels;
      trendChart.data.datasets[0].label = t('level.dailyExpLabel');
      trendChart.data.datasets[0].data = dataExp;
      trendChart.data.datasets[0].backgroundColor = colors.fisik;
      trendChart.options.scales.x.ticks.color = colors.text;
      trendChart.options.scales.y.ticks.color = colors.text;
      trendChart.options.scales.y.grid.color = colors.grid;
      trendChart.update();
    } else {
      trendChart = new ChartLib(trendCanvas, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            {
              label: t('level.dailyExpLabel'),
              data: dataExp,
              backgroundColor: colors.fisik,
              borderRadius: 8,
              maxBarThickness: 28,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label(ctx) {
                  const idx = ctx.dataIndex;
                  const min = days[idx]?.minutes || 0;
                  return `${ctx.parsed.y} EXP (${min} menit)`;
                },
              },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: {
                color: colors.text,
                font: { size: 11, weight: '600' },
              },
            },
            y: {
              beginAtZero: true,
              grid: { color: colors.grid },
              ticks: {
                color: colors.text,
                font: { size: 11 },
                precision: 0,
              },
            },
          },
        },
      });
    }
  }

  // ---- Grafik 2: Doughnut Chart Fisik vs IQ ----
  const ratioCanvas = document.getElementById('ratioChart');
  if (ratioCanvas) {
    const datasetValues = totalSec > 0 ? [fisikSec, iqSec] : [1, 1];
    const ratioLabels = [t('cat.fisik'), t('cat.iq')];
    if (ratioChart) {
      ratioChart.data.labels = ratioLabels;
      ratioChart.data.datasets[0].data = datasetValues;
      ratioChart.data.datasets[0].backgroundColor =
        totalSec > 0 ? [colors.fisik, colors.iq] : [colors.grid, colors.grid];
      ratioChart.data.datasets[0].borderColor = colors.surface;
      ratioChart.update();
    } else {
      ratioChart = new ChartLib(ratioCanvas, {
        type: 'doughnut',
        data: {
          labels: ratioLabels,
          datasets: [
            {
              data: datasetValues,
              backgroundColor:
                totalSec > 0 ? [colors.fisik, colors.iq] : [colors.grid, colors.grid],
              borderColor: colors.surface,
              borderWidth: 4,
              hoverOffset: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '66%',
          plugins: {
            legend: { display: false },
            tooltip: {
              enabled: totalSec > 0,
              callbacks: {
                label(ctx) {
                  const val = ctx.parsed || 0;
                  const pct = totalSec > 0 ? Math.round((val / totalSec) * 100) : 0;
                  const mins = Math.round(val / 60);
                  return `${ctx.label}: ${pct}% (${mins} menit)`;
                },
              },
            },
          },
        },
      });
    }
  }
}

/** Sinkronisasi ulang warna grafik saat user mengganti Dark/Light Mode */
export function updateChartsTheme(sessions = []) {
  renderCharts(sessions);
}
