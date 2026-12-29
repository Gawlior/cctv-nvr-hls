<?php
defined('BASEPATH') OR exit('No direct script access allowed');

class Cctv_model extends CI_Model
{
	public function getAllData()
	{
		$this->db->select('a.*, b.id_group, b.nm, c.nm as nm_domain');
		$this->db->from('cctv a');
		$this->db->join('group b', 'a.id_group = b.id_group','left');
		$this->db->join('domain c', 'a.id_domain = c.id_domain','left');
		$this->db->order_by('b.sort', 'ASC');
		$this->db->order_by('a.sort', 'ASC');
		$query = $this->db->get()->result_array();
		return $query;
	}	

	public function getAllDataLive()
	{
		$this->db->select('a.*, b.*, c.*, d.nm as nm_domain');
		$this->db->from('live_cctv a');
		$this->db->join('group b', 'a.id_group = b.id_group','left');
		$this->db->join('cctv c', 'b.id_group = c.id_group','left');
		$this->db->join('domain d', 'c.id_domain = d.id_domain','left');
		$this->db->order_by('a.id_live', 'DESC');
		$query = $this->db->get()->result_array();
		return $query;
	}	

	public function getDataById($id)
	{
		return $this->db->get_where('cctv', ['id_cctv' => $id])->row_array();
	}

	public function insert()
	{
		$data['user'] = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		
		$data = [
			'nm_cctv' => $this->input->post('nama'),
			'id_group' => $this->input->post('id_group'),
			'id_cabang' => $data['user']['id_cabang'],
			'id_domain' => $this->input->post('id_domain'),
			'url_rtsp' => $this->input->post('url_rtsp'),
			'url_directory' => $this->input->post('url_directory'),
			'latitude' => $this->input->post('latitude'),
			'longitude' => $this->input->post('longitude'),
			'almt' => $this->input->post('almt'),
			'stts' => $this->input->post('stts'),
			'date_created' => time(),
		];

		$this->db->insert('cctv', $data);
	}

	public function update($id_cctv)
	{
		$data = [
			'nm_cctv' => $this->input->post('nama'),
			'id_group' => $this->input->post('id_group'),
			'id_domain' => $this->input->post('id_domain'),
			'url_rtsp' => $this->input->post('url_rtsp'),
			'url_directory' => $this->input->post('url_directory'),
			'latitude' => $this->input->post('latitude'),
			'longitude' => $this->input->post('longitude'),
			'almt' => $this->input->post('almt'),
			'stts' => $this->input->post('stts'),
		];

        $this->db->where('id_cctv', $id_cctv);
		$this->db->update('cctv', $data);
	}

	public function updateStatus($id_cctv, $stts)
	{
		$this->db->where('id_cctv', (int) $id_cctv);
		return $this->db->update('cctv', ['stts' => (int) $stts]);
	}

	public function delete($id_cctv)
	{
		return $this->db->delete('cctv', ['id_cctv' => $id_cctv]);
	}

	// live cctv
	public function getLiveCCTV()
	{
		$this->db->select('*');
		$this->db->from('live_cctv a');
		$this->db->join('group b', 'a.id_group = b.id_group','left');
		$query = $this->db->get()->row_array();
		return $query;
	}
	
	
    // 	catat pengunjung
    public function save_visit($data) {
        $this->db->insert('web_visit', $data);
    }
    
    public function get_daily_visits($tgl_awal, $tgl_akhir, $url) {
        $sql = "
            SELECT DATE(visit_time) as visit_date, COUNT(id) as total_visits
            FROM web_visit
            WHERE visit_time >= ? AND visit_time <= ? AND visited_url = ?
            GROUP BY DATE(visit_time)
            ORDER BY visit_date ASC
        ";
        $start_datetime = $tgl_awal . ' 00:00:00';
        $end_datetime = $tgl_akhir . ' 23:59:59';
        $query = $this->db->query($sql, array($start_datetime, $end_datetime, $url));
        return $query->result_array();
    }

    public function getVisitsCountByDate($date, $url) {
        $sql = "
            SELECT COUNT(id) as total_visits
            FROM web_visit
            WHERE visit_time >= ? AND visit_time <= ? AND visited_url = ?
        ";
        $row = $this->db->query($sql, array($date . ' 00:00:00', $date . ' 23:59:59', $url))->row_array();
        return isset($row['total_visits']) ? (int) $row['total_visits'] : 0;
    }

    public function getDashboardStats($id_cabang) {
        $id_cabang = (int) $id_cabang;
        $cctvRow = $this->db->query(
            "SELECT COUNT(*) AS total_cctv,
                    COALESCE(SUM(CASE WHEN stts = 1 THEN 1 ELSE 0 END), 0) AS cctv_on,
                    COALESCE(SUM(CASE WHEN stts != 1 THEN 1 ELSE 0 END), 0) AS cctv_off
             FROM cctv WHERE id_cabang = ?",
            array($id_cabang)
        )->row_array();

        $totalGroup = (int) $this->db->where('id_cabang', $id_cabang)->count_all_results('group');
        $totalDomain = (int) $this->db->where('id_cabang', $id_cabang)->where('stts', 1)->count_all_results('domain');
        $totalWifi = ($id_cabang === 1) ? (int) $this->db->where('stts', 1)->count_all_results('wifi') : 0;
        $totalUser = (int) $this->db->count_all('user');

        return array(
            'total_cctv' => (int) ($cctvRow['total_cctv'] ?? 0),
            'cctv_on' => (int) ($cctvRow['cctv_on'] ?? 0),
            'cctv_off' => (int) ($cctvRow['cctv_off'] ?? 0),
            'total_group' => $totalGroup,
            'total_domain' => $totalDomain,
            'total_wifi' => $totalWifi,
            'total_user' => $totalUser
        );
    }

    public function getGroupDistribution($id_cabang) {
        $id_cabang = (int) $id_cabang;
        $sql = "
            SELECT g.id_group, g.nm,
                   COUNT(c.id_cctv) AS total_cctv,
                   COALESCE(SUM(CASE WHEN c.stts = 1 THEN 1 ELSE 0 END), 0) AS on_count
            FROM `group` g
            LEFT JOIN cctv c ON g.id_group = c.id_group AND c.id_cabang = ?
            WHERE g.id_cabang = ?
            GROUP BY g.id_group, g.nm, g.sort
            ORDER BY total_cctv DESC, g.sort ASC
        ";
        return $this->db->query($sql, array($id_cabang, $id_cabang))->result_array();
    }

    public function getOfflineCctv($id_cabang) {
        $id_cabang = (int) $id_cabang;
        $this->db->select('a.id_cctv, a.nm_cctv, a.almt, b.nm AS group_nm');
        $this->db->from('cctv a');
        $this->db->join('group b', 'a.id_group = b.id_group', 'left');
        $this->db->where('a.id_cabang', $id_cabang);
        $this->db->where('a.stts !=', 1);
        $this->db->order_by('a.nm_cctv', 'ASC');
        return $this->db->get()->result_array();
    }

    
    // Fungsi untuk mendapatkan jumlah kunjungan per hari
    // public function get_daily_visits($tgl_awal, $tgl_akhir, $url) {
    //     // Query untuk mengambil jumlah kunjungan berdasarkan tanggal
    //     $query = $this->db->query("
    //         SELECT DATE(visit_time) as visit_date, COUNT(id) as total_visits
    //         FROM web_visit
    //         WHERE DATE(visit_time) >= '$tgl_awal' AND DATE(visit_time) <= '$tgl_akhir' AND visited_url = '$url'
    //         GROUP BY DATE(visit_time)
    //         ORDER BY visit_date ASC
    //     ");
    //     return $query->result_array(); // Mengembalikan hasil sebagai array
    // }
}