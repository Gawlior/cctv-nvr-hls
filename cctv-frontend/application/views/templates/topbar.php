<?php
    $cabangRow = $this->db->get_where('cabang', ['id_cabang' => (int) $user['id_cabang']])->row_array();
    $cabangName = !empty($cabangRow['nm']) ? $cabangRow['nm'] : 'Cabang ' . $user['id_cabang'];
?>
<!-- Content Wrapper -->
<div id="content-wrapper" class="d-flex flex-column">

    <!-- Main Content -->
    <div id="content">

        <!-- Topbar -->
        <nav class="navbar navbar-expand navbar-light topbar admin-topbar mb-4 static-top">

            <!-- Sidebar Toggle (Topbar) -->
            <button id="sidebarToggleTop" class="btn btn-link d-md-none rounded-circle mr-2 text-dark" aria-label="Buka menu">
                <i class="fa fa-bars"></i>
            </button>

            <!-- Brand & Active Branch -->
            <div class="topbar-title-block mr-auto">
                <span class="topbar-brand-name">Sarangan Vision</span>
                <span class="topbar-branch-pill d-none d-sm-inline-flex">
                    <i class="fas fa-location-dot" aria-hidden="true"></i>
                    <?= htmlspecialchars($cabangName, ENT_QUOTES, 'UTF-8'); ?>
                </span>
            </div>

            <!-- Topbar Navbar -->
            <ul class="navbar-nav ml-auto align-items-center" style="gap: 8px;">

                <li class="nav-item">
                    <a href="<?= base_url(); ?>" target="_blank" rel="noopener noreferrer" class="topbar-live-btn" title="Buka halaman Peta Live publik">
                        <span class="adm-live-dot" aria-hidden="true"></span>
                        <span class="live-label">Peta Live</span>
                        <i class="fas fa-arrow-up-right-from-square" style="font-size:11px;" aria-hidden="true"></i>
                    </a>
                </li>

                <div class="topbar-divider d-none d-sm-block mx-1"></div>

                <!-- Nav Item - User Information -->
                <li class="nav-item dropdown no-arrow">
                    <a class="nav-link dropdown-toggle px-1" href="#" id="userDropdown" role="button" data-toggle="dropdown" aria-haspopup="true" aria-expanded="false">
                        <span class="mr-2 d-none d-lg-inline user-name-label"><?= htmlspecialchars($user['name'], ENT_QUOTES, 'UTF-8'); ?></span>
                        <img class="img-profile rounded-circle" src="<?= base_url('assets/img/profile/') . htmlspecialchars($user['image'], ENT_QUOTES, 'UTF-8'); ?>" alt="Foto profil" style="border: 2px solid #e2e8f0;">
                    </a>
                    <!-- Dropdown - User Information -->
                    <div class="dropdown-menu dropdown-menu-right animated--grow-in" aria-labelledby="userDropdown">
                        <div class="px-3 py-2 border-bottom mb-1">
                            <div style="font-size:13.5px; font-weight:800; color:#0f172a;"><?= htmlspecialchars($user['name'], ENT_QUOTES, 'UTF-8'); ?></div>
                            <div style="font-size:12px; color:#475569;"><?= htmlspecialchars($cabangName, ENT_QUOTES, 'UTF-8'); ?></div>
                        </div>
                        <a class="dropdown-item" href="<?= base_url('user'); ?>">
                            <i class="fas fa-user fa-sm fa-fw mr-2"></i>
                            My Profile
                        </a>
                        <a class="dropdown-item" href="<?= base_url('user/edit'); ?>">
                            <i class="fas fa-edit fa-sm fa-fw mr-2"></i>
                            Edit Profile
                        </a>
                        <a class="dropdown-item" href="<?= base_url('user/changepassword'); ?>">
                            <i class="fas fa-key fa-sm fa-fw mr-2"></i>
                            Change Password
                        </a>
                        <div class="dropdown-divider"></div>
                        <a class="dropdown-item" href="<?= base_url('profilecompany/'); ?>">
                            <i class="fas fa-building fa-sm fa-fw mr-2"></i>
                            Profile Perusahaan
                        </a>
                        <div class="dropdown-divider"></div>
                        <a class="dropdown-item text-danger" href="<?= base_url('auth/logout'); ?>" data-toggle="modal" data-target="#logoutModal">
                            <i class="fas fa-sign-out-alt fa-sm fa-fw mr-2 text-danger"></i>
                            Logout
                        </a>
                    </div>
                </li>

            </ul>

        </nav>
        <!-- End of Topbar -->
