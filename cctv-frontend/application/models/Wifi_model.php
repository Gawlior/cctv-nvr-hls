<?php
defined('BASEPATH') OR exit('No direct script access allowed');

class Wifi_model extends CI_Model
{
	public function getAllData()
	{
		$this->db->select('*');
		$this->db->from('wifi a');
		$this->db->order_by('a.sort', 'ASC');
		$query = $this->db->get()->result_array();
		return $query;
	}	

	public function getDataById($id)
	{
		return $this->db->get_where('wifi', ['id_wifi' => $id])->row_array();
	}
	
	public function insert()
	{
		$data = [
			'nm_wifi' => $this->input->post('nama'),
			'ssid' => $this->input->post('ssid'),
			'password' => $this->input->post('password'),
			'latitude' => $this->input->post('latitude'),
			'longitude' => $this->input->post('longitude'),
			'almt' => $this->input->post('almt'),
			'stts' => $this->input->post('stts'),
			'date_created' => time(),
		];

		$this->db->insert('wifi', $data);
	}

	public function update($id)
	{
		$data = [
			'nm_wifi' => $this->input->post('nama'),
			'ssid' => $this->input->post('ssid'),
			'password' => $this->input->post('password'),
			'latitude' => $this->input->post('latitude'),
			'longitude' => $this->input->post('longitude'),
			'almt' => $this->input->post('almt'),
			'stts' => $this->input->post('stts'),
		];

        $this->db->where('id_wifi', $id);
		$this->db->update('wifi', $data);
	}

	public function delete($id)
	{
		return $this->db->delete('wifi', ['id_wifi' => $id]);
	}
}