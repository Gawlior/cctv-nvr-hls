<?php
defined('BASEPATH') OR exit('No direct script access allowed');

class Dashboard extends CI_Controller 
{
	public function __construct()
	{
	 	parent::__construct();
		is_logged_in();
		$this->load->model('Admin_model', 'admin');
		$this->load->model('Cctv_model', 'cctv');
	}

	public function index()
	{
		date_default_timezone_set('Asia/Jakarta');

		$data['title'] = 'Dashboard Monitoring';
		$data['user'] = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		$data['profile'] = $this->db->get_where('profile', ['id_profile' => 1])->row_array();

		$id_cabang = (int) ($data['user']['id_cabang'] ?? 1);
		$dt_cabang = $this->db->get_where('cabang', ['id_cabang' => $id_cabang])->row_array();
		$cabang_url = (string) ($dt_cabang['url'] ?? '');

		// Range filter (7, 30, 90 hari)
		$range = (int) $this->input->get('range');
		if (!in_array($range, [7, 30, 90], true)) {
			$range = 30;
		}
		$tgl_akhir = date('Y-m-d');
		$tgl_awal = date('Y-m-d', strtotime('-' . ($range - 1) . ' days', strtotime($tgl_akhir)));

		// Stats & Distributions
		$stats = $this->cctv->getDashboardStats($id_cabang);
		$visits = ($cabang_url !== '') ? $this->cctv->get_daily_visits($tgl_awal, $tgl_akhir, $cabang_url) : [];
		$visits_today = ($cabang_url !== '') ? $this->cctv->getVisitsCountByDate($tgl_akhir, $cabang_url) : 0;

		$visits_total = 0;
		foreach ($visits as $v) {
			$visits_total += (int) $v['total_visits'];
		}
		$visits_avg = count($visits) > 0 ? (int) round($visits_total / count($visits)) : 0;

		$data['range'] = $range;
		$data['tgl_awal'] = $tgl_awal;
		$data['tgl_akhir'] = $tgl_akhir;
		$data['cabang_name'] = (string) ($dt_cabang['nm'] ?? 'Cabang ' . $id_cabang);
		$data['stats'] = $stats;
		$data['jumlahuser'] = $stats['total_user'];
		$data['visits'] = $visits;
		$data['visits_today'] = $visits_today;
		$data['visits_total'] = $visits_total;
		$data['visits_avg'] = $visits_avg;
		$data['group_stats'] = $this->cctv->getGroupDistribution($id_cabang);
		$data['offline_list'] = $this->cctv->getOfflineCctv($id_cabang);

		$this->load->view('templates/header', $data);
		$this->load->view('templates/sidebar', $data);
		$this->load->view('templates/topbar', $data);
		$this->load->view('dashboard', $data);
		$this->load->view('templates/footer');
	}
}
