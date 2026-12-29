            <!-- Footer -->
            <footer class="sticky-footer bg-white mt-4">
                <div class="container my-auto">
                    <div class="copyright text-center my-auto">
                        <span>Copyright &copy; Sarangan Vision · PT. Sarangan Sukses Perkasa <?= date('Y'); ?></span>
                    </div>
                </div>
            </footer>
            <!-- End of Footer -->

            </div>
            <!-- End of Content Wrapper -->

            </div>
            <!-- End of Page Wrapper -->

            <!-- Scroll to Top Button-->
            <a class="scroll-to-top rounded" href="#page-top" aria-label="Kembali ke atas">
                <i class="fas fa-angle-up"></i>
            </a>

            <!-- Logout Modal-->
            <div class="modal fade" id="logoutModal" tabindex="-1" role="dialog" aria-labelledby="logoutModalLabel" aria-hidden="true">
                <div class="modal-dialog modal-dialog-centered" role="document">
                    <div class="modal-content" style="border-radius:16px; border:1px solid #e2e8f0;">
                        <div class="modal-header border-bottom">
                            <h5 class="modal-title" id="logoutModalLabel" style="font-weight:800; color:#0f172a;">Keluar dari Panel Admin?</h5>
                            <button class="close" type="button" data-dismiss="modal" aria-label="Close">
                                <span aria-hidden="true">&times;</span>
                            </button>
                        </div>
                        <div class="modal-body" style="color:#334155; font-size:14px;">Pilih <strong>Logout</strong> di bawah jika Anda ingin mengakhiri sesi saat ini.</div>
                        <div class="modal-footer border-top">
                            <button class="btn-adm btn-adm-outline btn-adm-sm" type="button" data-dismiss="modal">Batal</button>
                            <a class="btn-adm btn-adm-sm" style="background:#dc2626; color:#fff !important;" href="<?= base_url('auth/logout'); ?>">
                                <i class="fas fa-sign-out-alt"></i> Logout
                            </a>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Toast Notification -->
            <div class="adm-toast" id="admToast" role="status" aria-live="polite"></div>

            <!-- Bootstrap core JavaScript-->
            <script src="<?= base_url('assets/'); ?>vendor/bootstrap/js/bootstrap.bundle.min.js"></script>

            <!-- Core plugin JavaScript-->
            <script src="<?= base_url('assets/'); ?>vendor/jquery-easing/jquery.easing.min.js"></script>
            <script type="text/javascript" src="<?= base_url('assets/'); ?>vendor/datatables/jquery.dataTables.min.js"></script>
            <script type="text/javascript" src="<?= base_url('assets/'); ?>vendor/datatables/dataTables.bootstrap4.min.js"></script>
            <script type="text/javascript" src="<?= base_url('assets/'); ?>vendor/moment/moment.min.js"></script>
            <script type="text/javascript" src="<?= base_url('assets/'); ?>vendor/daterangepicker/daterangepicker.min.js"></script>

            <script src="<?= base_url('assets/'); ?>js/bootstrap-select.min.js"></script>

            <!-- Custom scripts for all pages-->
            <script src="<?= base_url('assets/'); ?>js/sb-admin-2.min.js"></script>
            <script src="<?= base_url('assets/'); ?>js/script.js"></script>
            <script>
            window.showAdmToast = function (msg) {
                var el = document.getElementById('admToast');
                if (!el) return;
                el.textContent = msg;
                el.classList.add('is-show');
                clearTimeout(window._admToastTimer);
                window._admToastTimer = setTimeout(function () {
                    el.classList.remove('is-show');
                }, 2000);
            };

            $(document).ready(function () {
                if ($.fn.datepicker && $('.date').length) {
                    $('.date').datepicker({
                        uiLibrary: 'bootstrap4',
                        format: 'yyyy-mm-dd'
                    });
                }

                // Auto-init default #tabel-data only when page didn't opt out with data-custom-dt="1"
                var $tbl = $('#tabel-data');
                if ($tbl.length && !$tbl.data('custom-dt') && !$.fn.DataTable.isDataTable($tbl)) {
                    $tbl.DataTable({
                        language: {
                            search: 'Cari:',
                            lengthMenu: 'Tampilkan _MENU_ data',
                            info: 'Menampilkan _START_–_END_ dari _TOTAL_ data',
                            infoEmpty: 'Tidak ada data',
                            infoFiltered: '(disaring dari _MAX_ total data)',
                            zeroRecords: 'Data tidak ditemukan',
                            paginate: {
                                first: 'Awal',
                                last: 'Akhir',
                                next: '›',
                                previous: '‹'
                            }
                        }
                    });
                }

                if ($.fn.selectpicker && $('.bootstrap-select').length) {
                    $('.bootstrap-select').selectpicker();
                }
            });

            $('#close').on('click', function () {
                let td = $(this).parent();
                let parent = td.parent();
                let insertForm = parent.find($('#insert-form'));
                insertForm.find($('td')).remove();
            });

            $('.form-check-input').on('click', function () {
                const menuId = $(this).data('menu');
                const roleId = $(this).data('role');
                if (menuId === undefined || roleId === undefined) return;
                $.ajax({
                    url: "<?= base_url('admin/changeaccess'); ?>",
                    type: 'post',
                    data: {
                        menuId: menuId,
                        roleId: roleId
                    },
                    success: function () {
                        document.location.href = "<?= base_url('admin/roleaccess/'); ?>" + roleId;
                    }
                });
            });
            </script>
        </body>
    </html>
