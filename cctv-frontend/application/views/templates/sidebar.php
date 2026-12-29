<?php
  $seg1 = strtolower((string) $this->uri->segment(1));
  $seg2 = strtolower((string) $this->uri->segment(2));
  $isCctvList = ($seg1 === 'cctv' && $seg2 !== 'live' && $seg2 !== 'terminal');
  $isCctvLive = ($seg1 === 'cctv' && $seg2 === 'live');
?>
<!-- Sidebar -->
    <ul class="navbar-nav sidebar sidebar-dark admin-sidebar accordion" id="accordionSidebar">

      <!-- Sidebar - Brand -->
      <a class="sidebar-brand d-flex align-items-center justify-content-start" href="<?= base_url('dashboard'); ?>">
        <div class="sidebar-brand-icon">
          <img src="<?= base_url('assets/img/logo-ssp.png'); ?>" alt="Sarangan Vision">
        </div>
        <div class="sidebar-brand-text">
          <span class="sidebar-brand-title">Sarangan Vision</span>
          <span class="sidebar-brand-sub">Admin Panel</span>
        </div>
      </a>

      <!-- Divider -->
      <hr class="sidebar-divider my-0">

      <!-- Dashboard -->
      <li class="nav-item <?= ($seg1 === 'dashboard' || $seg1 === '') ? 'active' : ''; ?>">
        <a class="nav-link" href="<?= base_url('dashboard'); ?>">
          <i class="fas fa-fw fa-tachometer-alt"></i>
          <span>Dashboard</span>
        </a>
      </li>

      <!-- Divider -->
      <hr class="sidebar-divider">

      <!-- Heading -->
      <div class="sidebar-heading">CCTV</div>

      <li class="nav-item <?= $isCctvList ? 'active' : ''; ?>">
        <a class="nav-link" href="<?= base_url('cctv'); ?>">
          <i class="fa-solid fa-video"></i>
          <span>Daftar CCTV</span>
        </a>
      </li>

      <li class="nav-item <?= $isCctvLive ? 'active' : ''; ?>">
        <a class="nav-link" href="<?= base_url('cctv/live'); ?>">
          <i class="fas fa-fw fa-eye"></i>
          <span>Live CCTV</span>
        </a>
      </li>

      <li class="nav-item <?= ($seg1 === 'group') ? 'active' : ''; ?>">
        <a class="nav-link" href="<?= base_url('group'); ?>">
          <i class="fa-solid fa-layer-group"></i>
          <span>Group Wilayah</span>
        </a>
      </li>

     <?php if ((int) $user['id_cabang'] === 1) : ?>
      <!-- Divider -->
      <hr class="sidebar-divider">

      <!-- Heading -->
      <div class="sidebar-heading">WiFi Gratis</div>

      <li class="nav-item <?= ($seg1 === 'wifi') ? 'active' : ''; ?>">
        <a class="nav-link" href="<?= base_url('wifi'); ?>">
          <i class="fa-solid fa-wifi"></i>
          <span>Daftar WiFi Gratis</span>
        </a>
      </li>
      <?php endif; ?>

      <!-- Divider -->
      <hr class="sidebar-divider">

      <!-- Heading -->
      <div class="sidebar-heading">Pengaturan</div>

      <li class="nav-item <?= ($seg1 === 'setting') ? 'active' : ''; ?>">
        <a class="nav-link" href="<?= base_url('setting'); ?>">
          <i class="fas fa-fw fa-cog"></i>
          <span>Pengaturan</span>
        </a>
      </li>

      <li class="nav-item <?= ($seg1 === 'profilecompany') ? 'active' : ''; ?>">
        <a class="nav-link" href="<?= base_url('profilecompany/'); ?>">
          <i class="fas fa-fw fa-building"></i>
          <span>Profile Perusahaan</span>
        </a>
      </li>

      <?php if (is_admin()) : ?>
      <li class="nav-item <?= ($seg1 === 'domain') ? 'active' : ''; ?>">
        <a class="nav-link" href="<?= base_url('domain'); ?>">
          <i class="fas fa-fw fa-server"></i>
          <span>Domain Server</span>
        </a>
      </li>

      <li class="nav-item <?= ($seg1 === 'admin') ? 'active' : ''; ?>">
        <a class="nav-link" href="<?= base_url('admin'); ?>">
          <i class="fas fa-fw fa-user-plus"></i>
          <span>User Management</span>
        </a>
      </li>

      <li class="nav-item <?= ($seg1 === 'menu') ? 'active' : ''; ?>">
        <a class="nav-link" href="<?= base_url('menu'); ?>">
          <i class="fa-solid fa-bars"></i>
          <span>Menu Management</span>
        </a>
      </li>
      <?php endif; ?>

      <!-- Divider -->
      <hr class="sidebar-divider">

      <li class="nav-item nav-logout">
        <a class="nav-link" href="<?= base_url('auth/logout'); ?>" data-toggle="modal" data-target="#logoutModal">
          <i class="fas fa-fw fa-sign-out-alt"></i>
          <span>Logout</span>
        </a>
      </li>

      <!-- Divider -->
      <hr class="sidebar-divider d-none d-md-block">

      <!-- Sidebar Toggler -->
      <div class="text-center d-none d-md-inline mt-2">
        <button class="rounded-circle border-0" id="sidebarToggle" aria-label="Perkecil atau perbesar menu"></button>
      </div>

    </ul>
    <!-- End of Sidebar -->
