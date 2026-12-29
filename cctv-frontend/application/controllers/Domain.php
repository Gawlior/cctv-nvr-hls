<?php
defined('BASEPATH') OR exit('No direct script access allowed');

class Domain extends CI_Controller 
{ 
	public function __construct()
	{
		parent::__construct();
		is_logged_in();
		$this->load->model('Admin_model','admin');
	}

	public function index()
	{
		$data['title'] = 'Daftar Domain';
		$data['user'] = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		$data['profile'] = $this->db->get_where('profile', ['id_profile' => 1])->row_array();

        $this->db->where_in('id_cabang', $data['user']['id_cabang']);
		$data['dt_all'] = $this->admin->getAllByTable('domain', 'id_domain', 'asc');

		$this->load->view('templates/header', $data);
		$this->load->view('templates/sidebar', $data);
		$this->load->view('templates/topbar', $data);
		$this->load->view('setting/domain', $data);
		$this->load->view('templates/footer');
	}

	public function add()
	{
		$data['user'] = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		$data = [
	        "nm" => $this->input->post('nm', true),
	        "id_cabang" => $data['user']['id_cabang'],
	        "stts" => $this->input->post('stts', true),
		];

		$this->admin->addDatabyTable('domain', $data);
		$this->session->set_flashdata('message','<div class="alert alert-success" role="alert">domain berhasil ditambahkan! 
			<button type="button" class="close" data-dismiss="alert" aria-label="Close">
		    	<span aria-hidden="true">&times;</span>
		  	</button></div>');
			redirect('domain');
	}

	public function update()
	{
		$id_domain = $this->input->post('id_domain', true);

		$data = [
	        "nm" => $this->input->post('nm', true),
	        "stts" => $this->input->post('stts', true),
		];

		$this->admin->updateDatabyTable('domain', 'id_domain', $id_domain, $data);
		$this->session->set_flashdata('message','<div class="alert alert-primary" role="alert">domain berhasil diubah! 
			<button type="button" class="close" data-dismiss="alert" aria-label="Close">
		    	<span aria-hidden="true">&times;</span>
		  	</button></div>');
			redirect('domain');
	}

	public function delete($id)
	{
		$this->admin->deleteDataById('domain', 'id_domain', $id);
		$this->session->set_flashdata('message','<div class="alert alert-danger" role="alert">domain berhasil dihapus! 
			<button type="button" class="close" data-dismiss="alert" aria-label="Close">
		    	<span aria-hidden="true">&times;</span>
		  	</button></div>');
			redirect('domain');
	}


}