(async function () {
  const user = await AppLayout.init('dashboard');
  if (!user) return;

  let lineChartInstance = null;
  let barChartInstance = null;
  let cachedSummary = null;

  function shortenLabel(text, maxLen = 22) {
    if (!text) return '';
    return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
  }

  function renderTop10BarChart(top10) {
    const ctx = document.getElementById('topVideosChart');
    if (!ctx || typeof Chart === 'undefined') return;

    if (barChartInstance) barChartInstance.destroy();
    barChartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: top10.map((v) => shortenLabel(v.title, 20)),
        datasets: [
          {
            label: 'Lượt xem',
            data: top10.map((v) => v.views),
            backgroundColor: '#2563eb',
            hoverBackgroundColor: '#1d4ed8',
            borderRadius: 6,
            maxBarThickness: 28
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: (items) => {
                const idx = items[0].dataIndex;
                return top10[idx]?.title || '';
              },
              label: (item) => ` ${AppApi.formatNumber(item.raw)} lượt xem`
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#64748b', font: { size: 11 } }
          },
          y: {
            beginAtZero: true,
            grid: { color: '#f1f5f9' },
            ticks: {
              color: '#64748b',
              callback: (val) => AppApi.formatNumber(val)
            }
          }
        }
      }
    });
  }

  function renderViewsLineChart(mode) {
    const ctx = document.getElementById('viewsLineChart');
    if (!ctx || typeof Chart === 'undefined' || !cachedSummary) return;

    const dataset = mode === 'month' ? cachedSummary.viewsByMonth : cachedSummary.viewsByDay;
    const subtitle = document.getElementById('line-chart-subtitle');
    if (subtitle) {
      subtitle.textContent =
        mode === 'month'
          ? 'Tổng hợp lượt xem theo từng tháng'
          : 'Lượt xem theo ngày (14 ngày gần nhất)';
    }

    if (lineChartInstance) lineChartInstance.destroy();
    lineChartInstance = new Chart(ctx, {
      type: 'line',
      data: {
        labels: dataset.map((d) => d.label),
        datasets: [
          {
            label: 'Lượt xem',
            data: dataset.map((d) => d.views),
            borderColor: '#0ea5e9',
            backgroundColor: 'rgba(14, 165, 233, 0.12)',
            fill: true,
            tension: 0.35,
            pointRadius: 4,
            pointHoverRadius: 6,
            pointBackgroundColor: '#0ea5e9'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (item) => ` ${AppApi.formatNumber(item.raw)} lượt xem`
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#64748b', font: { size: 11 } }
          },
          y: {
            beginAtZero: true,
            grid: { color: '#f1f5f9' },
            ticks: {
              color: '#64748b',
              callback: (val) => AppApi.formatNumber(val)
            }
          }
        }
      }
    });
  }

  try {
    cachedSummary = await AppApi.request('/api/dashboard/summary');
    document.getElementById('kpi-videos').textContent = AppApi.formatNumber(cachedSummary.totalVideos);
    document.getElementById('kpi-views').textContent = AppApi.formatNumber(cachedSummary.totalViews);
    document.getElementById('kpi-storage').textContent = AppApi.formatStorage(cachedSummary.totalStorageMb);

    renderTop10BarChart(cachedSummary.top10Videos);
    renderViewsLineChart('day');

    const btnDay = document.getElementById('btn-mode-day');
    const btnMonth = document.getElementById('btn-mode-month');
    btnDay.addEventListener('click', () => {
      btnDay.classList.add('active');
      btnMonth.classList.remove('active');
      renderViewsLineChart('day');
    });
    btnMonth.addEventListener('click', () => {
      btnMonth.classList.add('active');
      btnDay.classList.remove('active');
      renderViewsLineChart('month');
    });
  } catch (err) {
    AppApi.showToast(err.message, 'error');
  }
})();
