<?php
defined('BASEPATH') OR exit('No direct script access allowed');

class Display extends CI_Controller 
{ 
	public function __construct()
	{
		parent::__construct();
		$this->load->model('Admin_model','admin');
		$this->load->model('Cctv_model','cctv');
		$this->load->model('Wifi_model','wifi');
	}
	
	public function indexnoaccess()
	{
	    $this->load->view('display/no_access');
	}

	public function index()
	{
		$data['title'] = 'Sarangan Vision — CCTV Magetan';
		$data['user'] = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		$data['profile'] = $this->db->get_where('profile', ['id_profile' => 1])->row_array();

        // Set atau perbarui session dengan waktu kunjungan terakhir
        $this->session->set_userdata('last_activity', time());

        // Hitung jumlah session aktif dengan cara membaca file session
        $data['online_users'] = $this->get_online_users_count();
        
        
		// tanggal hari ini
		date_default_timezone_set('Asia/Jakarta');
		$data['now'] = date("d/m/Y");

		// daftar cctv			
		$id_cabang = 1;
		$this->db->where_in('a.id_cabang', $id_cabang);
		$data['dt_allCCTV'] = $this->cctv->getAllData();
		$data['dt_setting'] = $this->admin->GetDataById('setting', 'id_cabang', $id_cabang);


		$result = array();
		$cctvStructured = array();
		$groupCounts = array();
		$i = 0;
		foreach($data['dt_allCCTV'] as $row){
		    if($row['stts'] == 1){
		    	$domain = trim((string) ($row['nm_domain'] ?? ''));
		    	$dir = trim((string) ($row['url_directory'] ?? ''));
		    	$url = $this->resolve_stream_url($domain, $dir);
		    	if ($url === '') { continue; }
    			$result[] = array($row['latitude'], $row['longitude'], $row['nm_cctv'], $url);
    			$groupId = (int) $row['id_group'];
    			$groupName = (string) ($row['nm'] ?? '');
    			$cctvStructured[] = array(
    				'id' => (int) $row['id_cctv'],
    				'name' => (string) $row['nm_cctv'],
    				'groupId' => $groupId,
    				'group' => $groupName,
    				'address' => (string) ($row['almt'] ?? ''),
    				'lat' => (float) $row['latitude'],
    				'lng' => (float) $row['longitude'],
    				'url' => $url
    			);
    			if (!isset($groupCounts[$groupId])) {
    				$groupCounts[$groupId] = array(
    					'id' => $groupId,
    					'name' => $groupName !== '' ? $groupName : 'Lainnya',
    					'count' => 0
    				);
    			}
    			$groupCounts[$groupId]['count']++;
    			$i++;
		    }
		}

        // menampilkan daftar wifi
		$result1 = array();
		$wifiStructured = array();
		$data['dt_allWifi'] = $this->wifi->getAllData();
		foreach($data['dt_allWifi'] as $row) {
		    if($row['stts'] == 1){
    			$result1[] = array($row['latitude'], $row['longitude'], $row['nm_wifi'], $row['ssid'], $row['password']);
    			$wifiStructured[] = array(
    				'id' => (int) $row['id_wifi'],
    				'name' => (string) $row['nm_wifi'],
    				'ssid' => (string) ($row['ssid'] ?? ''),
    				'password' => (string) ($row['password'] ?? ''),
    				'address' => (string) ($row['almt'] ?? ''),
    				'lat' => (float) $row['latitude'],
    				'lng' => (float) $row['longitude']
    			);
		    }
		}
		
        $data['jml_cctv_online'] = $i;
        $data['wifi_count'] = count($wifiStructured);
		$data['dt_AllCCTVInit'] = json_encode($result);
		$data['dt_AllWifiInit'] = json_encode($result1);
		$data['dt_cctv_json'] = json_encode($cctvStructured, JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_HEX_AMP);
		$data['dt_wifi_json'] = json_encode($wifiStructured, JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_HEX_AMP);
		$data['dt_groups_json'] = json_encode(array_values($groupCounts), JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_HEX_AMP);
		
		
		
        // Ambil informasi kunjungan
        $dt_pengunjung = array(
            'ip_address' => (string) ($this->input->ip_address() ?? ''), // IP address pengunjung
            'user_agent' => (string) ($this->input->user_agent() ?? ''), // Browser yang digunakan
            'visited_url' => current_url(), // URL yang dikunjungi
            'visit_time'  => date('Y-m-d H:i:s') // Waktu kunjungan
        );
        
        $this->cctv->save_visit($dt_pengunjung);
        // echo $user_agent;
        

		$this->load->view('display/index_live_v2', $data);
	}
	
	
	public function cctvmagetankabgoid()
	{
		$data['title'] = 'DISKOMINFO KAB. MAGETAN';
        // cctv endekabgoid
		$data['user'] = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		$data['profile'] = $this->db->get_where('profile', ['id_profile' => 1])->row_array();

        // Set atau perbarui session dengan waktu kunjungan terakhir
        $this->session->set_userdata('last_activity', time());

        // Hitung jumlah session aktif dengan cara membaca file session
        $data['online_users'] = $this->get_online_users_count();
        
        
		// tanggal hari ini
		date_default_timezone_set('Asia/Jakarta');
		$data['now'] = date("d/m/Y");

		// daftar cctv		
		$id_cabang = 2;
		$this->db->where_in('a.id_cabang', $id_cabang);
		$data['dt_allCCTV'] = $this->cctv->getAllData();
		$data['dt_setting'] = $this->admin->GetDataById('setting', 'id_cabang', $id_cabang);


		$result = array();
		$i = 0;
		foreach($data['dt_allCCTV'] as $row){
		    if($row['stts'] == 1){
    			$url = $this->resolve_stream_url($row['nm_domain'] ?? '', $row['url_directory'] ?? '');
    			if ($url === '') { continue; }
    			$result[] = array($row['latitude'], $row['longitude'], $row['nm_cctv'], $url);
    			$i++;
		    }
		}

        // menampilkan daftar wifi
		$result1 = array();
		
        $data['jml_cctv_online'] = $i;
		$data['dt_AllCCTVInit'] = json_encode($result);
		$data['dt_AllWifiInit'] = json_encode($result1);
		
		
		
        // Ambil informasi kunjungan
        $dt_pengunjung = array(
            'ip_address' => $this->input->ip_address(), // IP address pengunjung
            'user_agent' => $this->input->user_agent(), // Browser yang digunakan
            'visited_url' => current_url(), // URL yang dikunjungi
            'visit_time'  => date('Y-m-d H:i:s') // Waktu kunjungan
        );
        
        $this->cctv->save_visit($dt_pengunjung);
        // echo $user_agent;
        

		$this->load->view('display/index_sub', $data);
	}
	
	public function cctvendekabgoid()
	{
		$data['title'] = 'DISKOMINFO NTT';
        // cctv endekabgoid
		$data['user'] = $this->db->get_where('user', ['email' => $this->session->userdata('email')])->row_array();
		$data['profile'] = $this->db->get_where('profile', ['id_profile' => 1])->row_array();

        // Set atau perbarui session dengan waktu kunjungan terakhir
        $this->session->set_userdata('last_activity', time());

        // Hitung jumlah session aktif dengan cara membaca file session
        $data['online_users'] = $this->get_online_users_count();
        
        
		// tanggal hari ini
		date_default_timezone_set('Asia/Jakarta');
		$data['now'] = date("d/m/Y");

		// daftar cctv		
		$id_cabang = 2;
		$this->db->where_in('a.id_cabang', $id_cabang);
		$data['dt_allCCTV'] = $this->cctv->getAllData();
		$data['dt_setting'] = $this->admin->GetDataById('setting', 'id_cabang', $id_cabang);


		$result = array();
		$i = 0;
		foreach($data['dt_allCCTV'] as $row){
		    if($row['stts'] == 1){
    			$url = $this->resolve_stream_url($row['nm_domain'] ?? '', $row['url_directory'] ?? '');
    			if ($url === '') { continue; }
    			$result[] = array($row['latitude'], $row['longitude'], $row['nm_cctv'], $url);
    			$i++;
		    }
		}

        // menampilkan daftar wifi
		$result1 = array();
		
        $data['jml_cctv_online'] = $i;
		$data['dt_AllCCTVInit'] = json_encode($result);
		$data['dt_AllWifiInit'] = json_encode($result1);
		
		
		
        // Ambil informasi kunjungan
        $dt_pengunjung = array(
            'ip_address' => $this->input->ip_address(), // IP address pengunjung
            'user_agent' => $this->input->user_agent(), // Browser yang digunakan
            'visited_url' => current_url(), // URL yang dikunjungi
            'visit_time'  => date('Y-m-d H:i:s') // Waktu kunjungan
        );
        
        $this->cctv->save_visit($dt_pengunjung);
        // echo $user_agent;
        

		$this->load->view('display/index_cctvende', $data);
	}
	
	
// 	public function term()
// 	{
// 		$this->load->view('display/term');
// 	}
	
	// Fungsi untuk menghitung jumlah pengguna online
    /**
     * Bentuk URL stream yang valid (http/https saja).
     * - url_directory boleh URL absolut (http/https) -> dipakai langsung.
     * - selain itu digabung nm_domain + url_directory.
     * - nilai file:///, path lokal Windows, atau hasil tidak valid -> string kosong.
     */
    private function resolve_stream_url($domain, $dir)
    {
        $domain = trim((string) $domain);
        $dir = trim((string) $dir);
        $dir = str_replace('\\', '/', $dir); // data DB lama bisa berisi backslash (mis. \stream19\file.m3u8)

        if (preg_match('~^https?://~i', $dir)) {
            $url = $dir;
        } elseif ($domain !== '' && $dir !== '') {
            $url = rtrim($domain, '/') . '/' . ltrim($dir, '/');
        } elseif (preg_match('~^https?://~i', $domain)) {
            $url = $domain;
        } else {
            $url = '';
        }

        return preg_match('~^https?://~i', $url) ? $url : '';
    }

    private function get_online_users_count() {
        $session_path = ini_get('session.save_path'); // Lokasi penyimpanan file session
        $session_files = glob($session_path . '/ci_session*'); // Ambil semua file session

        $online_count = 0;
        $timeout = 300; // 5 menit dianggap sebagai pengguna aktif

        foreach ($session_files as $file) {
            if (filemtime($file) + $timeout > time()) {
                $online_count++; // Hitung session yang masih dalam rentang waktu
            }
        }

        return $online_count;
    }
}