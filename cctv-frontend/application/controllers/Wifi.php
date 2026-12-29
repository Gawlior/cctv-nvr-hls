<?php
defined('BASEPATH') OR exit('No direct script access allowed');

class Wifi extends CI_Controller 
{ 
	public function __construct()
	{
		parent::__construct();
		is_logged_in();
		$this->load->model('Admin_model','admin');
		$this->load->model('Wifi_model','wifi');
	}

	public function index()
	{
		$data['title'] = 'Daftar Wifi';
		$data['user'] = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		$data['profile'] = $this->db->get_where('profile', ['id_profile' => 1])->row_array();

		$data['dt_all'] = $this->wifi->getAllData();

		$this->load->view('templates/header', $data);
		$this->load->view('templates/sidebar', $data);
		$this->load->view('templates/topbar', $data);
		$this->load->view('wifi/index', $data);
		$this->load->view('templates/footer');
	}
	
		// tambah
	public function add()
	{
		$data['title'] = 'Tambah CCTV';
		$data['user'] = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		$data['profile'] = $this->db->get_where('profile', ['id_profile' => 1])->row_array();

		$data['dt_group'] = $this->admin->getAllByTable('group', 'id_group', 'ASC');

		$this->form_validation->set_rules('nama','', 'required');

		if( $this->form_validation->run() == false ){
			$this->load->view('templates/header', $data);
			$this->load->view('templates/sidebar', $data);
			$this->load->view('templates/topbar', $data);
			$this->load->view('wifi/add', $data);
			$this->load->view('templates/footer');
		} else {

			$this->wifi->insert();
			$this->session->set_flashdata('message', '
				<div class="alert alert-success" role="alert">
					Data berhasil disimpan!
					<button type="button" class="close" data-dismiss="alert" aria-label="Close">
				    	<span aria-hidden="true">&times;</span>
				  	</button>
				</div>');
			redirect('wifi');
		}
	}

	// ubah
	public function edit($id)
	{
		$data['title'] = 'Tambah WIFI';
		$data['user'] = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		$data['profile'] = $this->db->get_where('profile', ['id_profile' => 1])->row_array();

		$data['dtById'] = $this->wifi->getDataById($id);

		$this->form_validation->set_rules('nama','', 'required');

		if( $this->form_validation->run() == false ){
			$this->load->view('templates/header', $data);
			$this->load->view('templates/sidebar', $data);
			$this->load->view('templates/topbar', $data);
			$this->load->view('wifi/edit', $data);
			$this->load->view('templates/footer');
		} else {

			$this->wifi->update($id);
			$this->session->set_flashdata('message', '
				<div class="alert alert-primary" role="alert">
					Data berhasil diubah!
					<button type="button" class="close" data-dismiss="alert" aria-label="Close">
				    	<span aria-hidden="true">&times;</span>
				  	</button>
				</div>');
			redirect('wifi');
		}		
	}

	// hapus
	public function delete($id) 
	{
		$this->wifi->delete($id);
		$this->session->set_flashdata('message', '
			<div class="alert alert-danger" role="alert">
				Data berhasil dihapus!
				<button type="button" class="close" data-dismiss="alert" aria-label="Close">
			    	<span aria-hidden="true">&times;</span>
			  	</button>
			</div>');
		redirect('wifi');		
	}
}