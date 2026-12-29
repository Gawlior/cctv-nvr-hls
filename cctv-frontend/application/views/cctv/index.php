<?php
  $totalCctv = isset($total_cctv) ? (int) $total_cctv : count($dt_all);
  $cctvOn = isset($cctv_on) ? (int) $cctv_on : 0;
  $cctvOff = isset($cctv_off) ? (int) $cctv_off : 0;
?>
<!-- Begin Page Content -->
<div class="container-fluid">

  <!-- Page Header -->
  <div class="page-head">
    <div>
      <h1 class="page-head-title"><?= htmlspecialchars($title, ENT_QUOTES, 'UTF-8'); ?></h1>
      <p class="page-head-sub">Kelola titik kamera, status ON/OFF, tautan stream, dan preview langsung.</p>
    </div>
    <div class="page-head-actions">
      <a href="<?= base_url('cctv/live'); ?>" class="btn-adm btn-adm-outline">
        <i class="fas fa-eye"></i>
        <span>Live CCTV</span>
      </a>
      <a href="<?= base_url('cctv/add'); ?>" class="btn-adm btn-adm-primary">
        <i class="fas fa-plus"></i>
        <span>Tambah CCTV</span>
      </a>
    </div>
  </div>

  <!-- Flash Message -->
  <div class="row">
    <div class="col-12">
      <?= $this->session->flashdata('message'); ?>
    </div>
  </div>

  <!-- Summary KPI Mini (3 Cards) -->
  <div class="kpi-grid cols-3">
    <div class="kpi-card">
      <div class="kpi-meta">
        <div class="kpi-label">Total CCTV</div>
        <div class="kpi-value"><?= number_format($totalCctv); ?></div>
      </div>
      <div class="kpi-icon"><i class="fas fa-video"></i></div>
    </div>

    <div class="kpi-card is-success">
      <div class="kpi-meta">
        <div class="kpi-label">Status ON (Aktif)</div>
        <div class="kpi-value"><?= number_format($cctvOn); ?></div>
      </div>
      <div class="kpi-icon"><i class="fas fa-circle-check"></i></div>
    </div>

    <div class="kpi-card is-danger">
      <div class="kpi-meta">
        <div class="kpi-label">Status OFF</div>
        <div class="kpi-value"><?= number_format($cctvOff); ?></div>
      </div>
      <div class="kpi-icon"><i class="fas fa-video-slash"></i></div>
    </div>
  </div>

  <!-- Main Table Card -->
  <div class="card mb-4">
    <div class="card-header d-flex align-items-center justify-content-between flex-wrap" style="gap:8px;">
      <h6 class="card-title"><i class="fas fa-list mr-2 text-primary"></i>Daftar Titik CCTV</h6>
      <span style="font-size:12.5px; font-weight:600; color:#475569;" id="visibleCountLabel">Menampilkan <?= $totalCctv; ?> data</span>
    </div>

    <!-- Filter Toolbar -->
    <div class="filter-toolbar">
      <div class="filter-toolbar-group">
        <div class="adm-segmented" role="group" aria-label="Filter status CCTV">
          <button type="button" class="adm-seg-btn is-active" data-status-filter="all">
            <span>Semua</span>
            <span class="adm-seg-count"><?= $totalCctv; ?></span>
          </button>
          <button type="button" class="adm-seg-btn is-on" data-status-filter="1">
            <span>● ON</span>
            <span class="adm-seg-count"><?= $cctvOn; ?></span>
          </button>
          <button type="button" class="adm-seg-btn is-off" data-status-filter="0">
            <span>● OFF</span>
            <span class="adm-seg-count"><?= $cctvOff; ?></span>
          </button>
        </div>

        <select id="groupFilter" class="filter-select" aria-label="Filter berdasarkan group">
          <option value="">Semua Group Wilayah</option>
          <?php if (!empty($dt_group)) : foreach ($dt_group as $g) : ?>
            <option value="<?= htmlspecialchars($g['nm'], ENT_QUOTES, 'UTF-8'); ?>"><?= htmlspecialchars($g['nm'], ENT_QUOTES, 'UTF-8'); ?></option>
          <?php endforeach; endif; ?>
        </select>
      </div>

      <div class="filter-search-wrap">
        <i class="fas fa-search" aria-hidden="true"></i>
        <input type="text" id="cctvSearchInput" class="form-control" placeholder="Cari nama CCTV, group, atau URL...">
      </div>
    </div>

    <div class="card-body p-0">
      <div class="table-responsive">
        <table class="table table-hover" id="tabel-cctv" data-custom-dt="1">
          <thead>
            <tr>
              <th width="46" class="text-center">#</th>
              <th width="136" class="text-center">Status</th>
              <th>Nama CCTV &amp; Lokasi</th>
              <th>Group Wilayah</th>
              <th>Stream Server</th>
              <th width="140" class="text-center">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <?php $i = 1; foreach ($dt_all as $data) :
              $isOn = ((int) $data['stts'] === 1);
              $domainClean = trim((string) ($data['nm_domain'] ?? ''));
              $dirClean = trim((string) ($data['url_directory'] ?? ''));
              $m3u8Url = $domainClean . $dirClean;
              $rtspUrl = trim((string) ($data['url_rtsp'] ?? ''));
              $groupNm = (string) ($data['nm'] ?? '-');
              $cctvNm = (string) ($data['nm_cctv'] ?? '');
              $domainHost = preg_replace('#^https?://#i', '', $domainClean);
            ?>
            <tr data-status="<?= $isOn ? '1' : '0'; ?>" data-group="<?= htmlspecialchars($groupNm, ENT_QUOTES, 'UTF-8'); ?>">
              <td class="text-center font-weight-bold"><?= $i++; ?></td>
              <td class="text-center text-nowrap">
                <div class="status-toggle" role="group" aria-label="Ubah status <?= htmlspecialchars($cctvNm, ENT_QUOTES, 'UTF-8'); ?>">
                  <a href="<?= base_url('cctv/toggle_status/' . (int) $data['id_cctv'] . '/1'); ?>"
                     class="status-opt opt-on <?= $isOn ? 'is-selected' : ''; ?>"
                     title="Aktifkan CCTV (ON)"
                     aria-pressed="<?= $isOn ? 'true' : 'false'; ?>">
                    <span class="s-dot" aria-hidden="true"></span>ON
                  </a>
                  <a href="<?= base_url('cctv/toggle_status/' . (int) $data['id_cctv'] . '/0'); ?>"
                     class="status-opt opt-off <?= !$isOn ? 'is-selected' : ''; ?>"
                     title="Nonaktifkan CCTV (OFF)"
                     aria-pressed="<?= !$isOn ? 'true' : 'false'; ?>">
                    <span class="s-dot" aria-hidden="true"></span>OFF
                  </a>
                </div>
              </td>
              <td style="min-width:210px;">
                <div class="cell-title"><?= htmlspecialchars($cctvNm, ENT_QUOTES, 'UTF-8'); ?></div>
                <div class="cell-sub">
                  <i class="fas fa-location-dot mr-1"></i><?= htmlspecialchars($data['latitude'], ENT_QUOTES, 'UTF-8'); ?>, <?= htmlspecialchars($data['longitude'], ENT_QUOTES, 'UTF-8'); ?>
                  <?php if (!empty($data['date_created']) && is_numeric($data['date_created'])) : ?>
                    · <?= date('d M Y', (int) $data['date_created']); ?>
                  <?php endif; ?>
                </div>
              </td>
              <td>
                <span class="group-badge"><?= htmlspecialchars($groupNm, ENT_QUOTES, 'UTF-8'); ?></span>
              </td>
              <td style="min-width:200px;">
                <div class="cell-url"><?= htmlspecialchars($domainHost . $dirClean, ENT_QUOTES, 'UTF-8'); ?></div>
                <div class="stream-chip-row">
                  <button type="button" class="copy-chip js-copy-stream" data-copy="<?= htmlspecialchars($m3u8Url, ENT_QUOTES, 'UTF-8'); ?>" data-label="M3U8" title="Salin URL HLS M3U8">
                    <i class="far fa-copy"></i><span>Copy M3U8</span>
                  </button>
                  <?php if ($rtspUrl !== '' && strtolower($rtspUrl) !== 'rtsp') : ?>
                  <button type="button" class="copy-chip js-copy-stream" data-copy="<?= htmlspecialchars($rtspUrl, ENT_QUOTES, 'UTF-8'); ?>" data-label="RTSP" title="Salin URL RTSP">
                    <i class="far fa-copy"></i><span>Copy RTSP</span>
                  </button>
                  <?php endif; ?>
                </div>
              </td>
              <td class="text-center text-nowrap">
                <div class="row-actions">
                  <button type="button"
                          class="act-btn act-preview js-preview-cctv"
                          title="Preview Live CCTV"
                          aria-label="Preview <?= htmlspecialchars($cctvNm, ENT_QUOTES, 'UTF-8'); ?>"
                          data-name="<?= htmlspecialchars($cctvNm, ENT_QUOTES, 'UTF-8'); ?>"
                          data-group="<?= htmlspecialchars($groupNm, ENT_QUOTES, 'UTF-8'); ?>"
                          data-url="<?= htmlspecialchars($m3u8Url, ENT_QUOTES, 'UTF-8'); ?>">
                    <i class="fas fa-play"></i>
                  </button>
                  <a href="<?= base_url('cctv/edit/' . (int) $data['id_cctv']); ?>"
                     class="act-btn act-edit"
                     title="Edit CCTV"
                     aria-label="Edit <?= htmlspecialchars($cctvNm, ENT_QUOTES, 'UTF-8'); ?>">
                    <i class="fas fa-pen"></i>
                  </a>
                  <a href="<?= base_url('cctv/delete/' . (int) $data['id_cctv']); ?>"
                     class="act-btn act-delete"
                     title="Hapus CCTV"
                     aria-label="Hapus <?= htmlspecialchars($cctvNm, ENT_QUOTES, 'UTF-8'); ?>"
                     onclick="return confirm('Yakin ingin menghapus CCTV <?= htmlspecialchars(addslashes($cctvNm), ENT_QUOTES, 'UTF-8'); ?>?');">
                    <i class="fas fa-trash"></i>
                  </a>
                </div>
              </td>
            </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    </div>
  </div>

</div>
<!-- /.container-fluid -->

</div>
<!-- End of Main Content -->

<!-- Centered Persistent Preview Video Modal (ONLY closes via X button) -->
<div class="adm-video-layer" id="admVideoLayer" aria-hidden="true">
  <div class="adm-video-card" role="dialog" aria-modal="true" aria-labelledby="admVideoTitle">
    <div class="adm-video-head">
      <div style="min-width:0; flex:1;">
        <h2 class="adm-video-title" id="admVideoTitle">Preview CCTV</h2>
        <p class="adm-video-sub" id="admVideoGroup">-</p>
      </div>
      <button type="button" class="adm-video-close" id="admVideoCloseBtn" aria-label="Tutup preview" title="Tutup">
        <i class="fas fa-times"></i>
      </button>
    </div>
    <div class="adm-video-stage">
      <video id="admPreviewVideo" autoplay muted playsinline controls></video>
      <div class="adm-video-overlay" id="admVideoOverlay">
        <i class="fas fa-circle-notch fa-spin fa-2x" id="admVideoSpinner"></i>
        <div id="admVideoOverlayText" style="font-size:13.5px; font-weight:600;">Menghubungkan ke stream CCTV...</div>
        <button type="button" class="btn-adm btn-adm-primary btn-adm-sm" id="admVideoRetryBtn" style="display:none;">
          <i class="fas fa-rotate-right"></i> Coba Lagi
        </button>
      </div>
    </div>
    <div class="adm-video-foot">
      <div class="cell-url" id="admVideoUrl" style="flex:1; min-width:180px;">-</div>
      <div style="display:flex; gap:8px;">
        <button type="button" class="btn-adm btn-adm-outline btn-adm-sm" id="admVideoReloadBtn">
          <i class="fas fa-rotate-right"></i> Muat Ulang
        </button>
        <button type="button" class="btn-adm btn-adm-primary btn-adm-sm" id="admVideoCopyBtn">
          <i class="far fa-copy"></i> Salin URL
        </button>
      </div>
    </div>
  </div>
</div>

<script src="https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js"></script>
<script>
$(document).ready(function () {
    'use strict';

    let activeStatus = 'all';
    let activeGroup = '';
    let previewHls = null;
    let previewUrl = '';
    let previewTimeout = null;

    // Initialize DataTable with clean Indonesian labels
    const table = $('#tabel-cctv').DataTable({
        pageLength: 25,
        order: [[0, 'asc']],
        dom: '<"p-3 d-none"f>t<"px-3 py-3 d-flex align-items-center justify-content-between flex-wrap"ip>',
        columnDefs: [
            { orderable: false, targets: [1, 4, 5] }
        ],
        language: {
            info: 'Menampilkan _START_–_END_ dari _TOTAL_ CCTV',
            infoEmpty: 'Tidak ada data CCTV',
            infoFiltered: '(disaring dari _MAX_ total)',
            zeroRecords: 'Tidak ada CCTV yang cocok dengan filter',
            paginate: { next: '›', previous: '‹' }
        }
    });

    // Custom filter plugin for status & group
    $.fn.dataTable.ext.search.push(function (settings, _data, dataIndex) {
        if (settings.nTable.id !== 'tabel-cctv') return true;
        const rowNode = table.row(dataIndex).node();
        if (!rowNode) return true;
        const rowStatus = String(rowNode.getAttribute('data-status'));
        const rowGroup = String(rowNode.getAttribute('data-group'));
        if (activeStatus !== 'all' && rowStatus !== activeStatus) return false;
        if (activeGroup !== '' && rowGroup !== activeGroup) return false;
        return true;
    });

    function refreshCount() {
        const info = table.page.info();
        $('#visibleCountLabel').text('Menampilkan ' + info.recordsDisplay + ' dari ' + info.recordsTotal + ' CCTV');
    }

    // Filter Buttons
    $('.adm-seg-btn[data-status-filter]').on('click', function () {
        $('.adm-seg-btn[data-status-filter]').removeClass('is-active');
        $(this).addClass('is-active');
        activeStatus = String($(this).data('status-filter'));
        table.draw();
        refreshCount();
    });

    $('#groupFilter').on('change', function () {
        activeGroup = $(this).val();
        table.draw();
        refreshCount();
    });

    $('#cctvSearchInput').on('input', function () {
        table.search(this.value).draw();
        refreshCount();
    });

    refreshCount();

    // Copy helper
    function copyValue(text, msg, $btn) {
        function done() {
            if (window.showAdmToast) window.showAdmToast(msg);
            if ($btn && $btn.length) {
                const orig = $btn.html();
                $btn.addClass('is-copied').html('<i class="fas fa-check"></i><span>Tersalin</span>');
                setTimeout(function () { $btn.removeClass('is-copied').html(orig); }, 1500);
            }
        }
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(done).catch(fallback);
        } else {
            fallback();
        }
        function fallback() {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand('copy'); done(); } catch (e) {}
            document.body.removeChild(ta);
        }
    }

    $(document).on('click', '.js-copy-stream', function () {
        const $btn = $(this);
        const url = $btn.data('copy');
        const label = $btn.data('label') || 'URL';
        copyValue(String(url), label + ' berhasil disalin!', $btn);
    });

    // Centered Persistent Preview Video Modal (ONLY closes via X button)
    const videoEl = document.getElementById('admPreviewVideo');
    const overlay = $('#admVideoOverlay');
    const spinner = $('#admVideoSpinner');
    const overlayText = $('#admVideoOverlayText');
    const retryBtn = $('#admVideoRetryBtn');

    function destroyPreview() {
        clearTimeout(previewTimeout);
        if (previewHls) {
            try { previewHls.destroy(); } catch (e) {}
            previewHls = null;
        }
        try {
            videoEl.pause();
            videoEl.removeAttribute('src');
            videoEl.load();
        } catch (e) {}
    }

    function startPreview(url) {
        destroyPreview();
        previewUrl = url;
        spinner.show();
        retryBtn.hide();
        overlayText.text('Menghubungkan ke stream CCTV...');
        overlay.addClass('is-visible');

        previewTimeout = setTimeout(function () {
            if (!videoEl.readyState || videoEl.readyState < 2) {
                spinner.hide();
                retryBtn.show();
                overlayText.text('Stream lambat atau sedang offline. Coba muat ulang.');
            }
        }, 14000);

        if (window.Hls && Hls.isSupported()) {
            previewHls = new Hls({ fragLoadingTimeOut: 10000, fragLoadingMaxRetry: 1 });
            previewHls.loadSource(url);
            previewHls.attachMedia(videoEl);
            previewHls.on(Hls.Events.MANIFEST_PARSED, function () {
                videoEl.play().catch(function () {});
            });
            previewHls.on(Hls.Events.FRAG_LOADED, function () {
                clearTimeout(previewTimeout);
                overlay.removeClass('is-visible');
            });
            previewHls.on(Hls.Events.ERROR, function (_e, data) {
                if (data && data.fatal) {
                    clearTimeout(previewTimeout);
                    spinner.hide();
                    retryBtn.show();
                    overlayText.text('Stream gagal dimuat atau sedang offline.');
                }
            });
        } else if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
            videoEl.src = url;
            videoEl.play().catch(function () {});
        } else {
            clearTimeout(previewTimeout);
            spinner.hide();
            overlayText.text('Browser tidak mendukung pemutaran HLS.');
        }
    }

    $(document).on('click', '.js-preview-cctv', function () {
        const $btn = $(this);
        $('#admVideoTitle').text($btn.data('name'));
        $('#admVideoGroup').text('Wilayah: ' + $btn.data('group'));
        $('#admVideoUrl').text($btn.data('url'));
        $('#admVideoLayer').addClass('is-open').attr('aria-hidden', 'false');
        startPreview(String($btn.data('url')));
    });

    // Close ONLY via X button (clicking backdrop or pressing ESC does NOT close)
    $('#admVideoCloseBtn').on('click', function () {
        destroyPreview();
        $('#admVideoLayer').removeClass('is-open').attr('aria-hidden', 'true');
    });
    $('#admVideoReloadBtn, #admVideoRetryBtn').on('click', function () {
        if (previewUrl) startPreview(previewUrl);
    });
    $('#admVideoCopyBtn').on('click', function () {
        if (previewUrl) copyValue(previewUrl, 'URL M3U8 berhasil disalin!');
    });
    videoEl.addEventListener('playing', function () {
        clearTimeout(previewTimeout);
        overlay.removeClass('is-visible');
    });
});
</script>
