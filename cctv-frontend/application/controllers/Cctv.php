<?php
defined('BASEPATH') OR exit('No direct script access allowed');

class Cctv extends CI_Controller 
{ 
	public function __construct()
	{
		parent::__construct();
		is_logged_in();
		$this->load->model('Admin_model','admin');
		$this->load->model('Cctv_model','cctv');
	}

	public function index()
	{
		$data['title'] = 'Daftar CCTV';
		$data['user'] = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		$data['profile'] = $this->db->get_where('profile', ['id_profile' => 1])->row_array();

        $this->db->where_in('a.id_cabang', $data['user']['id_cabang']);
		$data['dt_all'] = $this->cctv->getAllData();

		$this->db->where_in('id_cabang', $data['user']['id_cabang']);
		$data['dt_group'] = $this->admin->getAllByTable('group', 'sort', 'ASC');

		$total = count($data['dt_all']);
		$on = 0;
		foreach ($data['dt_all'] as $r) {
			if ((int) $r['stts'] === 1) {
				$on++;
			}
		}
		$data['total_cctv'] = $total;
		$data['cctv_on'] = $on;
		$data['cctv_off'] = $total - $on;

		$this->load->view('templates/header', $data);
		$this->load->view('templates/sidebar', $data);
		$this->load->view('templates/topbar', $data);
		$this->load->view('cctv/index', $data);
		$this->load->view('templates/footer');
	}

	public function live()
	{
		$data['title'] = 'Live CCTV';
		$data['user'] = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		$data['profile'] = $this->db->get_where('profile', ['id_profile' => 1])->row_array();

        $this->db->where_in('id_cabang', $data['user']['id_cabang']);
		$data['dt_group'] = $this->admin->getAllByTable('group', 'id_group', 'ASC');

		$data['dt_setting'] = $this->admin->GetDataById('setting', 'id_cabang', $data['user']['id_cabang']);
		
		$this->db->where('a.id_cabang', $data['user']['id_cabang']);
		$data['dt_allCCTVLive'] = $this->cctv->getAllDataLive();
		
		
		$this->db->where('a.id_cabang', $data['user']['id_cabang']);
		$data['dt_LiveById'] = $this->cctv->getLiveCCTV();

		$this->form_validation->set_rules('id_group','', 'required');

		if( $this->form_validation->run() == false ){
			$this->load->view('templates/header', $data);
			$this->load->view('templates/sidebar', $data);
			$this->load->view('templates/topbar', $data);
			$this->load->view('cctv/live', $data);
			$this->load->view('templates/footer');
		} else {
		    $dt_livebyid = $this->admin->GetDataById('live_cctv', 'id_cabang', $data['user']['id_cabang']);
		    
			$data = [
				'id_group' => $this->input->post('id_group'),
			];

			// ubah id_live			
	        $this->db->where('id_live', $dt_livebyid['id_live']);
			$this->db->update('live_cctv', $data);

			$this->session->set_flashdata('message', '
				<div class="alert alert-primary" role="alert">
					Data berhasil dibuka!
					<button type="button" class="close" data-dismiss="alert" aria-label="Close">
				    	<span aria-hidden="true">&times;</span>
				  	</button>
				</div>');
			redirect('cctv/live');
		}
	}

	// tambah
	public function add()
	{
		$data['title'] = 'Tambah CCTV';
		$data['user'] = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		$data['profile'] = $this->db->get_where('profile', ['id_profile' => 1])->row_array();

		$this->db->where_in('id_cabang', $data['user']['id_cabang']);
		$data['dt_group'] = $this->admin->getAllByTable('group', 'id_group', 'ASC');

		$this->db->where_in('stts', 1);
		$this->db->where_in('id_cabang', $data['user']['id_cabang']);
		$data['dt_domain'] = $this->admin->getAllByTable('domain', 'id_domain', 'ASC');

		$this->form_validation->set_rules('nama','', 'required');

		if( $this->form_validation->run() == false ){
			$this->load->view('templates/header', $data);
			$this->load->view('templates/sidebar', $data);
			$this->load->view('templates/topbar', $data);
			$this->load->view('cctv/add', $data);
			$this->load->view('templates/footer');
		} else {

			$this->cctv->insert();
			$this->session->set_flashdata('message', '
				<div class="alert alert-success" role="alert">
					Data berhasil disimpan!
					<button type="button" class="close" data-dismiss="alert" aria-label="Close">
				    	<span aria-hidden="true">&times;</span>
				  	</button>
				</div>');
			redirect('cctv');
		}
	}

	// ubah
	public function edit($id_cctv)
	{
		$data['title'] = 'Ubah CCTV';
		$data['user'] = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		$data['profile'] = $this->db->get_where('profile', ['id_profile' => 1])->row_array();

		$data['dtById'] = $this->cctv->getDataById($id_cctv);
		
		$this->db->where_in('id_cabang', $data['user']['id_cabang']);
		$data['dt_group'] = $this->admin->getAllByTable('group', 'id_group', 'ASC');

		$this->db->where_in('stts', 1);
		$this->db->where_in('id_cabang', $data['user']['id_cabang']);
		$data['dt_domain'] = $this->admin->getAllByTable('domain', 'id_domain', 'ASC');

		$this->form_validation->set_rules('nama','', 'required');

		if( $this->form_validation->run() == false ){
			$this->load->view('templates/header', $data);
			$this->load->view('templates/sidebar', $data);
			$this->load->view('templates/topbar', $data);
			$this->load->view('cctv/edit', $data);
			$this->load->view('templates/footer');
		} else {

			$this->cctv->update($id_cctv);
			$this->session->set_flashdata('message', '
				<div class="alert alert-primary" role="alert">
					Data berhasil diubah!
					<button type="button" class="close" data-dismiss="alert" aria-label="Close">
				    	<span aria-hidden="true">&times;</span>
				  	</button>
				</div>');
			redirect('cctv');
		}		
	}

	// ubah status ON/OFF
	public function toggle_status($id_cctv, $stts = null)
	{
		$user = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		$row = $this->cctv->getDataById((int) $id_cctv);

		if (empty($row) || ((int) $user['id_role'] !== 1 && (int) $row['id_cabang'] !== (int) $user['id_cabang'])) {
			$this->session->set_flashdata('message', '
				<div class="alert alert-danger" role="alert">
					Data CCTV tidak ditemukan atau tidak memiliki akses!
					<button type="button" class="close" data-dismiss="alert" aria-label="Close">
						<span aria-hidden="true">&times;</span>
					</button>
				</div>');
			redirect('cctv');
			return;
		}

		if ($stts === '0' || $stts === '1') {
			$newStatus = (int) $stts;
		} else {
			$newStatus = ((int) $row['stts'] === 1) ? 0 : 1;
		}

		$this->cctv->updateStatus($row['id_cctv'], $newStatus);

		$nama = htmlspecialchars($row['nm_cctv'], ENT_QUOTES, 'UTF-8');
		if ($newStatus === 1) {
			$alertClass = 'alert-success';
			$msg = 'Status CCTV <strong>' . $nama . '</strong> berhasil diubah menjadi <strong>ON (Aktif)</strong>.';
		} else {
			$alertClass = 'alert-warning';
			$msg = 'Status CCTV <strong>' . $nama . '</strong> berhasil diubah menjadi <strong>OFF (Non-Aktif)</strong>.';
		}

		$this->session->set_flashdata('message', '
			<div class="alert ' . $alertClass . '" role="alert">
				' . $msg . '
				<button type="button" class="close" data-dismiss="alert" aria-label="Close">
					<span aria-hidden="true">&times;</span>
				</button>
			</div>');
		redirect('cctv');
	}

	// hapus
	public function delete($id_cctv) 
	{
		$this->cctv->delete($id_cctv);
		$this->session->set_flashdata('message', '
			<div class="alert alert-danger" role="alert">
				Data berhasil dihapus!
				<button type="button" class="close" data-dismiss="alert" aria-label="Close">
			    	<span aria-hidden="true">&times;</span>
			  	</button>
			</div>');
		redirect('cctv');		
	}

	// script terminal cctv
	public function terminal()
	{
		$data['title'] = 'Script Terminal CCTV';
		$data['user'] = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		$data['profile'] = $this->db->get_where('profile', ['id_profile' => 1])->row_array();

		$dt_group = $this->admin->getAllByTable('group', 'id_group', 'ASC');

		$result = array();
		foreach($dt_group as $row) {
			$result[] = array(
					'nm_group' => $row['nm'],
					'res' => $this->createScript($row['id_group']),
				);
		}

		$data['script'] = $result;

		$this->load->view('templates/header', $data);
		$this->load->view('templates/sidebar', $data);
		$this->load->view('templates/topbar', $data);
		$this->load->view('cctv/terminal', $data);
		$this->load->view('templates/footer');
	}

	public function createScript($id_group)
	{
		$dt_setting = $this->admin->GetDataById('setting', 'id_setting', 1);

		$brs_1 = "start cmd /k ffmpeg -v verbose -i ";
		$brs_2 = " -vcodec libx264 -r 25 -b:v 500000 -crf 20 -acodec aac -sc_threshold 0 -f hls -hls_time 1 -segment_time 1 -hls_list_size 5 -hls_flags delete_segments -hls_delete_threshold 60 ";

		$this->db->where_in('a.id_group', $id_group);
		$dt_allcctv = $this->cctv->getAllData();

		$res = array();
		foreach($dt_allcctv as $row) {
			$url_ = str_replace("/", "\\", $row['url_directory']);

			$res[] = $brs_1.'"'.$row['url_rtsp'].'"'.$brs_2.$dt_setting['url_xampp'].$url_;
		}
		return $res;
	}
}