<?php
  $totalCctv = (int) ($stats['total_cctv'] ?? 0);
  $cctvOn = (int) ($stats['cctv_on'] ?? 0);
  $cctvOff = (int) ($stats['cctv_off'] ?? 0);
  $onPct = $totalCctv > 0 ? round(($cctvOn / $totalCctv) * 100) : 0;
  $offPct = $totalCctv > 0 ? round(($cctvOff / $totalCctv) * 100) : 0;
  $topGroups = array_slice(array_filter($group_stats, function ($g) {
      return (int) $g['total_cctv'] > 0;
  }), 0, 10);
?>
<!-- Begin Page Content -->
<div class="container-fluid">

  <!-- Page Header -->
  <div class="page-head">
    <div>
      <h1 class="page-head-title"><?= htmlspecialchars($title, ENT_QUOTES, 'UTF-8'); ?></h1>
      <p class="page-head-sub">Ringkasan operasional CCTV &amp; trafik pengunjung — <strong><?= htmlspecialchars($cabang_name, ENT_QUOTES, 'UTF-8'); ?></strong></p>
    </div>
    <div class="page-head-actions">
      <a href="<?= base_url(); ?>" target="_blank" rel="noopener noreferrer" class="btn-adm btn-adm-outline">
        <i class="fas fa-arrow-up-right-from-square"></i>
        <span>Peta Live</span>
      </a>
      <a href="<?= base_url('cctv/add'); ?>" class="btn-adm btn-adm-primary">
        <i class="fas fa-plus"></i>
        <span>Tambah CCTV</span>
      </a>
    </div>
  </div>

  <!-- Primary KPI Row (4 Cards) -->
  <div class="kpi-grid">
    <div class="kpi-card">
      <div class="kpi-meta">
        <div class="kpi-label">Total CCTV</div>
        <div class="kpi-value"><?= number_format($totalCctv); ?></div>
        <div class="kpi-sub"><?= (int) $stats['total_group']; ?> group wilayah</div>
      </div>
      <div class="kpi-icon"><i class="fas fa-video"></i></div>
    </div>

    <div class="kpi-card is-success">
      <div class="kpi-meta">
        <div class="kpi-label">CCTV ON (Aktif)</div>
        <div class="kpi-value"><?= number_format($cctvOn); ?></div>
        <div class="kpi-sub"><?= $onPct; ?>% dari total kamera</div>
      </div>
      <div class="kpi-icon"><i class="fas fa-circle-check"></i></div>
    </div>

    <div class="kpi-card is-danger">
      <div class="kpi-meta">
        <div class="kpi-label">CCTV OFF</div>
        <div class="kpi-value"><?= number_format($cctvOff); ?></div>
        <div class="kpi-sub"><?= $offPct; ?>% non-aktif</div>
      </div>
      <div class="kpi-icon"><i class="fas fa-video-slash"></i></div>
    </div>

    <div class="kpi-card is-info">
      <div class="kpi-meta">
        <div class="kpi-label">Kunjungan Hari Ini</div>
        <div class="kpi-value"><?= number_format((int) $visits_today); ?></div>
        <div class="kpi-sub"><?= number_format((int) $visits_total); ?> dalam <?= (int) $range; ?> hari</div>
      </div>
      <div class="kpi-icon"><i class="fas fa-chart-line"></i></div>
    </div>
  </div>

  <!-- Secondary KPI Row (4 Cards) -->
  <div class="kpi-grid">
    <div class="kpi-card is-info">
      <div class="kpi-meta">
        <div class="kpi-label">Free WiFi Aktif</div>
        <div class="kpi-value"><?= number_format((int) $stats['total_wifi']); ?></div>
        <div class="kpi-sub">Titik publik aktif</div>
      </div>
      <div class="kpi-icon"><i class="fas fa-wifi"></i></div>
    </div>

    <div class="kpi-card is-slate">
      <div class="kpi-meta">
        <div class="kpi-label">Group Wilayah</div>
        <div class="kpi-value"><?= number_format((int) $stats['total_group']); ?></div>
        <div class="kpi-sub">Kategori lokasi CCTV</div>
      </div>
      <div class="kpi-icon"><i class="fas fa-layer-group"></i></div>
    </div>

    <div class="kpi-card is-warning">
      <div class="kpi-meta">
        <div class="kpi-label">Server Stream</div>
        <div class="kpi-value"><?= number_format((int) $stats['total_domain']); ?></div>
        <div class="kpi-sub">Domain aktif</div>
      </div>
      <div class="kpi-icon"><i class="fas fa-server"></i></div>
    </div>

    <div class="kpi-card is-slate">
      <div class="kpi-meta">
        <div class="kpi-label">Total User</div>
        <div class="kpi-value"><?= number_format((int) $stats['total_user']); ?></div>
        <div class="kpi-sub">Akun pengelola sistem</div>
      </div>
      <div class="kpi-icon"><i class="fas fa-users"></i></div>
    </div>
  </div>

  <!-- Charts Row 1: Traffic & Status Doughnut -->
  <div class="row">
    <div class="col-xl-8 col-lg-7 mb-4">
      <div class="card h-100">
        <div class="card-header d-flex align-items-center justify-content-between flex-wrap" style="gap:10px;">
          <div>
            <h6 class="card-title">Traffic Pengunjung</h6>
            <div style="font-size:12px; color:#475569; font-weight:600; margin-top:2px;">
              Periode <?= htmlspecialchars($tgl_awal, ENT_QUOTES, 'UTF-8'); ?> s.d. <?= htmlspecialchars($tgl_akhir, ENT_QUOTES, 'UTF-8'); ?>
              · Rata-rata: <strong><?= number_format((int) $visits_avg); ?>/hari</strong>
            </div>
          </div>
          <div class="adm-segmented" role="group" aria-label="Rentang waktu traffic">
            <a href="<?= base_url('dashboard?range=7'); ?>" class="adm-seg-btn <?= ((int) $range === 7) ? 'is-active' : ''; ?>">7 Hari</a>
            <a href="<?= base_url('dashboard?range=30'); ?>" class="adm-seg-btn <?= ((int) $range === 30) ? 'is-active' : ''; ?>">30 Hari</a>
            <a href="<?= base_url('dashboard?range=90'); ?>" class="adm-seg-btn <?= ((int) $range === 90) ? 'is-active' : ''; ?>">90 Hari</a>
          </div>
        </div>
        <div class="card-body">
          <?php if (!empty($visits)) : ?>
            <div class="chart-box">
              <canvas id="visitsChart"></canvas>
            </div>
          <?php else : ?>
            <div class="empty-panel" style="min-height:260px;">
              <i class="fas fa-chart-area"></i>
              <strong>Belum ada data kunjungan pada periode ini</strong>
              <p>Grafik trafik pengunjung akan terisi otomatis ketika halaman Peta Live publik dikunjungi.</p>
              <a href="<?= base_url(); ?>" target="_blank" rel="noopener noreferrer" class="btn-adm btn-adm-outline btn-adm-sm mt-2">
                <i class="fas fa-arrow-up-right-from-square"></i> Buka Peta Live
              </a>
            </div>
          <?php endif; ?>
        </div>
      </div>
    </div>

    <div class="col-xl-4 col-lg-5 mb-4">
      <div class="card h-100">
        <div class="card-header">
          <h6 class="card-title">Komposisi Status CCTV</h6>
        </div>
        <div class="card-body d-flex flex-column justify-content-center">
          <?php if ($totalCctv > 0) : ?>
            <div class="chart-box is-donut">
              <canvas id="statusDonutChart"></canvas>
            </div>
            <div class="donut-legend">
              <div class="donut-legend-item">
                <span class="donut-swatch" style="background:#10b981;"></span>
                <span>ON: <?= $cctvOn; ?> (<?= $onPct; ?>%)</span>
              </div>
              <div class="donut-legend-item">
                <span class="donut-swatch" style="background:#ef4444;"></span>
                <span>OFF: <?= $cctvOff; ?> (<?= $offPct; ?>%)</span>
              </div>
            </div>
          <?php else : ?>
            <div class="empty-panel">
              <i class="fas fa-video-slash"></i>
              <strong>Belum ada data CCTV</strong>
            </div>
          <?php endif; ?>
        </div>
      </div>
    </div>
  </div>

  <!-- Charts Row 2: Group Distribution + Attention & Quick Actions -->
  <div class="row">
    <div class="col-xl-7 mb-4">
      <div class="card h-100">
        <div class="card-header d-flex align-items-center justify-content-between">
          <h6 class="card-title">Distribusi CCTV per Wilayah</h6>
          <a href="<?= base_url('group'); ?>" class="btn-adm btn-adm-outline btn-adm-sm">Kelola Group</a>
        </div>
        <div class="card-body">
          <?php if (!empty($topGroups)) : ?>
            <div class="chart-box is-bar">
              <canvas id="groupBarChart"></canvas>
            </div>
          <?php else : ?>
            <div class="empty-panel">
              <i class="fas fa-layer-group"></i>
              <strong>Belum ada CCTV yang terhubung ke group</strong>
            </div>
          <?php endif; ?>
        </div>
      </div>
    </div>

    <div class="col-xl-5 mb-4 d-flex flex-column" style="gap: 16px;">
      <!-- Offline / Attention Panel -->
      <div class="card flex-grow-1">
        <div class="card-header d-flex align-items-center justify-content-between">
          <h6 class="card-title">CCTV Perlu Perhatian</h6>
          <span class="badge <?= $cctvOff > 0 ? 'badge-danger' : 'badge-success'; ?>" style="font-size:11.5px; padding:5px 10px;">
            <?= $cctvOff > 0 ? $cctvOff . ' OFF' : 'Semua Aktif'; ?>
          </span>
        </div>
        <div class="card-body" style="max-height: 220px; overflow-y: auto;">
          <?php if (!empty($offline_list)) : ?>
            <?php foreach ($offline_list as $off) : ?>
              <div class="offline-item">
                <div style="min-width:0;">
                  <div class="cell-title"><?= htmlspecialchars($off['nm_cctv'], ENT_QUOTES, 'UTF-8'); ?></div>
                  <div class="cell-sub"><?= htmlspecialchars($off['group_nm'] ?: 'Tanpa Group', ENT_QUOTES, 'UTF-8'); ?></div>
                </div>
                <a href="<?= base_url('cctv/toggle_status/' . (int) $off['id_cctv'] . '/1'); ?>" class="btn-adm btn-adm-success btn-adm-sm">
                  <i class="fas fa-power-off"></i> ON
                </a>
              </div>
            <?php endforeach; ?>
          <?php else : ?>
            <div class="empty-panel py-3">
              <i class="fas fa-circle-check" style="color:#10b981;"></i>
              <strong>Semua CCTV berstatus ON</strong>
              <p>Tidak ada kamera yang dinonaktifkan pada cabang ini.</p>
            </div>
          <?php endif; ?>
        </div>
      </div>

      <!-- Quick Actions -->
      <div class="card">
        <div class="card-header">
          <h6 class="card-title">Aksi Cepat</h6>
        </div>
        <div class="card-body">
          <div class="quick-actions-grid">
            <a href="<?= base_url('cctv'); ?>" class="quick-action-tile">
              <i class="fas fa-list-check"></i>
              <span>Kelola CCTV</span>
            </a>
            <a href="<?= base_url('cctv/live'); ?>" class="quick-action-tile">
              <i class="fas fa-eye"></i>
              <span>Live CCTV Grid</span>
            </a>
            <?php if ((int) $user['id_cabang'] === 1) : ?>
            <a href="<?= base_url('wifi'); ?>" class="quick-action-tile">
              <i class="fas fa-wifi"></i>
              <span>Free WiFi</span>
            </a>
            <?php else : ?>
            <a href="<?= base_url('group'); ?>" class="quick-action-tile">
              <i class="fas fa-layer-group"></i>
              <span>Kelola Group</span>
            </a>
            <?php endif; ?>
            <a href="<?= base_url('setting'); ?>" class="quick-action-tile">
              <i class="fas fa-cog"></i>
              <span>Pengaturan</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Daily Visits Table (only when visits exist) -->
  <?php if (!empty($visits)) : ?>
  <div class="card mb-4">
    <div class="card-header">
      <h6 class="card-title">Rincian Trafik Harian (<?= (int) $range; ?> Hari)</h6>
    </div>
    <div class="card-body">
      <div class="table-responsive">
        <table class="table table-hover table-bordered" id="tabel-data">
          <thead>
            <tr>
              <th width="60" class="text-center">#</th>
              <th>Tanggal</th>
              <th class="text-right">Total Pengunjung</th>
            </tr>
          </thead>
          <tbody>
            <?php $i = 1; foreach ($visits as $row) : ?>
              <tr>
                <td class="text-center"><?= $i++; ?></td>
                <td class="font-weight-bold"><?= htmlspecialchars($row['visit_date'], ENT_QUOTES, 'UTF-8'); ?></td>
                <td class="text-right font-weight-bold"><?= number_format((int) $row['total_visits']); ?></td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    </div>
  </div>
  <?php endif; ?>

</div>
<!-- /.container-fluid -->

</div>
<!-- End of Main Content -->

<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.4/dist/chart.umd.min.js"></script>
<script>
(function () {
    'use strict';

    if (typeof Chart === 'undefined') return;

    Chart.defaults.font.family = "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    Chart.defaults.color = '#334155';

    // 1. Traffic Area Chart
    const visitsEl = document.getElementById('visitsChart');
    const visitData = <?= json_encode($visits); ?>;
    if (visitsEl && visitData.length > 0) {
        const ctx = visitsEl.getContext('2d');
        const gradient = ctx.createLinearGradient(0, 0, 0, 280);
        gradient.addColorStop(0, 'rgba(37, 99, 235, 0.24)');
        gradient.addColorStop(1, 'rgba(37, 99, 235, 0.01)');

        new Chart(ctx, {
            type: 'line',
            data: {
                labels: visitData.map(d => d.visit_date),
                datasets: [{
                    label: 'Pengunjung',
                    data: visitData.map(d => Number(d.total_visits)),
                    borderColor: '#2563eb',
                    backgroundColor: gradient,
                    borderWidth: 2.5,
                    fill: true,
                    tension: 0.35,
                    pointRadius: 3,
                    pointHoverRadius: 6,
                    pointBackgroundColor: '#2563eb',
                    pointBorderColor: '#ffffff',
                    pointBorderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: '#0f172a',
                        padding: 12,
                        cornerRadius: 8
                    }
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { color: '#334155', maxTicksLimit: 8 }
                    },
                    y: {
                        beginAtZero: true,
                        grid: { color: '#e2e8f0' },
                        ticks: { color: '#334155', precision: 0 }
                    }
                }
            }
        });
    }

    // 2. Status Doughnut Chart
    const donutEl = document.getElementById('statusDonutChart');
    if (donutEl) {
        new Chart(donutEl.getContext('2d'), {
            type: 'doughnut',
            data: {
                labels: ['ON (Aktif)', 'OFF (Non-Aktif)'],
                datasets: [{
                    data: [<?= $cctvOn; ?>, <?= $cctvOff; ?>],
                    backgroundColor: ['#10b981', '#ef4444'],
                    borderColor: '#ffffff',
                    borderWidth: 3,
                    hoverOffset: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '68%',
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: '#0f172a',
                        padding: 10,
                        cornerRadius: 8
                    }
                }
            }
        });
    }

    // 3. Group Distribution Horizontal Bar Chart
    const barEl = document.getElementById('groupBarChart');
    const groupData = <?= json_encode(array_values($topGroups)); ?>;
    if (barEl && groupData.length > 0) {
        new Chart(barEl.getContext('2d'), {
            type: 'bar',
            data: {
                labels: groupData.map(g => g.nm),
                datasets: [{
                    label: 'Jumlah CCTV',
                    data: groupData.map(g => Number(g.total_cctv)),
                    backgroundColor: '#2563eb',
                    borderRadius: 6,
                    barThickness: 18
                }]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: '#0f172a',
                        padding: 10,
                        cornerRadius: 8
                    }
                },
                scales: {
                    x: {
                        beginAtZero: true,
                        grid: { color: '#e2e8f0' },
                        ticks: { color: '#334155', precision: 0 }
                    },
                    y: {
                        grid: { display: false },
                        ticks: { color: '#0f172a', font: { weight: '600' } }
                    }
                }
            }
        });
    }
})();
</script>
