<?php
defined('BASEPATH') OR exit('No direct script access allowed');

class Setting extends CI_Controller 
{ 
	public function __construct()
	{
	 	parent::__construct();
		is_logged_in();
	}

	public function index()
    {
    	$data['title'] = 'Pengaturan';
		$data['user'] = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		$data['profile'] = $this->db->get_where('profile', ['id_profile' => 1])->row_array();
		$this->load->model('Admin_model','admin');


		$data['dtByid'] = $this->admin->GetDataById('setting', 'id_cabang', $data['user']['id_cabang']);

		date_default_timezone_set('Asia/Jakarta');
		$data['date'] = date("Y-m-d");
		
		$this->load->view('templates/header', $data);
		$this->load->view('templates/sidebar', $data);
		$this->load->view('templates/topbar', $data);
		$this->load->view('setting/index', $data);
		$this->load->view('templates/footer');
    }

    // simpan domain
    public function save_name()
    {
		$data['user'] = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		$dt_setting = $this->db->get_where('setting', ['id_cabang' => $data['user']['id_cabang']])->row_array();
		
    	$this->load->model('Admin_model','admin');

    	$data = [
			'nm' => $this->input->post('name'),
		];

    	$this->db->where('id_setting', $dt_setting['id_setting']);
		$this->db->update('setting', $data);

		$this->session->set_flashdata('message', '<div class="alert alert-success" role="alert">Perubahan Nama berhasil disimpan!
			<button type="button" class="close" data-dismiss="alert" aria-label="Close">
		    	<span aria-hidden="true">&times;</span>
		  	</button></div>');
		redirect('setting/');

    }
    
    public function save_domain()
    {
		$data['user'] = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		$dt_setting = $this->db->get_where('setting', ['id_cabang' => $data['user']['id_cabang']])->row_array();
		
    	$this->load->model('Admin_model','admin');

    	$data = [
			'domain' => $this->input->post('domain'),
		];

    	$this->db->where('id_setting', $dt_setting['id_setting']);
		$this->db->update('setting', $data);

		$this->session->set_flashdata('message', '<div class="alert alert-success" role="alert">Perubahan domain berhasil disimpan!
			<button type="button" class="close" data-dismiss="alert" aria-label="Close">
		    	<span aria-hidden="true">&times;</span>
		  	</button></div>');
		redirect('setting/');

    }

    public function save_url_xampp()
    {
		$data['user'] = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		$dt_setting = $this->db->get_where('setting', ['id_cabang' => $data['user']['id_cabang']])->row_array();
		
    	$this->load->model('Admin_model','admin');

    	$data = [
			'url_xampp' => $this->input->post('url_xampp'),
		];

    	$this->db->where('id_setting', $dt_setting['id_setting']);
		$this->db->update('setting', $data);

		$this->session->set_flashdata('message', '<div class="alert alert-success" role="alert">Perubahan domain berhasil disimpan!
			<button type="button" class="close" data-dismiss="alert" aria-label="Close">
		    	<span aria-hidden="true">&times;</span>
		  	</button></div>');
		redirect('setting/');    	
    }
    public function save_running_text()
    {
		$data['user'] = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		$dt_setting = $this->db->get_where('setting', ['id_cabang' => $data['user']['id_cabang']])->row_array();
		
    	$this->load->model('Admin_model','admin');

    	$data = [
			'running_text' => $this->input->post('running_text'),
		];

    	$this->db->where('id_setting', $dt_setting['id_setting']);
		$this->db->update('setting', $data);

		$this->session->set_flashdata('message', '<div class="alert alert-success" role="alert">Running Text berhasil disimpan!
			<button type="button" class="close" data-dismiss="alert" aria-label="Close">
		    	<span aria-hidden="true">&times;</span>
		  	</button></div>');
		redirect('setting/');    	
    }
}