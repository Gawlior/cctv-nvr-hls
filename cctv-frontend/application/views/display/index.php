<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no">
    <meta name="description" content="CCTV SARANGANVISION MAGETAN - Layanan Internet dan TV Digital">
    <meta name="keywords" content="CCTV Magetan, Live CCTV Magetan, CCTV Online Magetan">
    <meta name="robots" content="index, follow">
    <meta name="author" content="">
    <!-- Icon -->
    <link rel="icon" type="image/png" sizes="16x16"  href="<?= base_url('assets/img/icon/'); ?>favicon-16x16.png">
    <meta name="msapplication-TileColor" content="#ffffff">
    <meta name="theme-color" content="#ffffff">
    <title>
        <?= $title; ?>
    </title>

    <!-- Custom fonts for this template-->
    <link href="<?= base_url('assets/'); ?>vendor/fontawesome-free/css/all.min.css" rel="stylesheet" type="text/css">
    <link href="https://fonts.googleapis.com/css?family=Nunito:200,200i,300,300i,400,400i,600,600i,700,700i,800,800i,900,900i" rel="stylesheet">

    <!-- Custom styles for this template-->
    <link href="<?= base_url('assets/'); ?>css/sb-admin-2.min.css" rel="stylesheet">
    <link href="<?= base_url('assets/'); ?>css/css-display.css" rel="stylesheet">

	<script src="https://cdn.jsdelivr.net/npm/hls.js@latest"></script>
    <script src="https://maps.googleapis.com/maps/api/js?key=AIzaSyA1MgLuZuyqR_OGY3ob3M52N46TDBRI_9k&callback=initialize" async defer></script>
	<script type="text/javascript">
	    var map;
	    var infoWindow;
	    var markers = [];
	    var markers1 = [];
	    var currentHls = null;

	    function initMap() {
	        var center = new google.maps.LatLng(-7.6561073,111.3256078);
	        var mapOptions = {
	            zoom: 16,
	            center: center,
	            mapTypeId: google.maps.MapTypeId.ROADMAP
	        };
	        map = new google.maps.Map(document.getElementById("map_canvas"), mapOptions);
	        infoWindow = new google.maps.InfoWindow({ disableAutoPan: false });

	        // Load CCTV locations
	        loadCCTVLocations(<?= $dt_AllCCTVInit; ?>);
	        loadWifiLocations(<?= $dt_AllWifiInit; ?>);
	    }
	    
	    function loadCCTVLocations(locations) {
	        var icon_ = {
                url: "<?= base_url('assets/img/icon/icon-marker-cctv-blue.png') ?>", // URL gambar ikon marker
                //   scaledSize: new google.maps.Size(35, 32), // ukuran ikon
            };
            
	        locations.forEach(function(location, i) {
	            var marker = new google.maps.Marker({
	                position: new google.maps.LatLng(location[0], location[1]),
	                map: map,
	                icon:icon_,
	                title: location[2]
	            });

	            marker.addListener('click', function() {
	                showCCTV(location, i);
	            });

	            markers.push(marker);
	        });
	    }
	    function loadWifiLocations(locations) {
	        var icon_ = {
                url: "<?= base_url('assets/img/icon/icon_marker_free_wifi.png') ?>", // URL gambar ikon marker
                //   scaledSize: new google.maps.Size(35, 32), // ukuran ikon
            };
            
	        locations.forEach(function(location, i) {
	            var marker = new google.maps.Marker({
	                position: new google.maps.LatLng(location[0], location[1]),
	                map: map,
	                icon:icon_,
	                title: location[2]
	            });

	            marker.addListener('click', function() {
	                showWifi(location, i);
	            });

	            markers1.push(marker);
	        });
	    }
	    
	    function showWifi(location, index)
	    {
		    var contentString = `
		        <div style="width: 20vh; height: 20vh; ">
                    <span style="position: absolute; top: 10px; left: 0; width: 100%; z-index: -5; text-align: center; margin: 0; padding: 5px; background-color: white; font-weight: bold; font-size: 16px;">${location[2]}</span>
                    <p>SSID : ${location[3]} <br> Password : ${location[4]} </p>
		        </div>
		    `;

		    infoWindow.setContent(contentString);
		    infoWindow.open(map, markers1[index]);
	    }

	    
	    function showCCTV(location, index) {
	        
	        if (currentHls) {
                currentHls.destroy();
                currentHls = null;
            }
    
		    var videoId = 'video_' + index;
		    var contentString = `
		        <div style="width: 100%; height: 100%; border: 3px solid #4e73df; text-align: center;">
                    <span style="position: absolute; top: 10px; left: 0; width: 100%; z-index: -5; text-align: center; margin: 0; padding: 5px; background-color: white; font-weight: bold; font-size: 16px;">${location[2]}</span>
		            <video id="${videoId}" autoplay="true" controls="controls" muted style="width: 100%; height: 100%; object-fit: cover;" type='application/x-mpegURL'></video>
		        </div>
		    `;

		    infoWindow.setContent(contentString);
		    infoWindow.open(map, markers[index]);

		    google.maps.event.addListenerOnce(infoWindow, 'domready', function() {
		        var closeButton = document.querySelector('.gm-ui-hover-effect');
		        if (closeButton) {
		            closeButton.style.transform = 'scale(0.7)';
		        }

		        
		        if (Hls.isSupported()) {
                    var videoElement = document.getElementById(videoId);
                    currentHls = new Hls();
                
                    // Tambahkan event listener untuk memulai streaming setelah media terpasang
                    currentHls.on(Hls.Events.MEDIA_ATTACHED, function () {
                        // Menggunakan location[3] sebagai URL stream
                        currentHls.loadSource(location[3]); // pastikan URL di sini adalah URL M3U8 yang valid
                
                        // Mengatur agar stream tidak disimpan dalam cache
                        currentHls.on(Hls.Events.FRAG_LOADED, function(event, data) {
                            // Mengatur agar setiap fragmen tidak disimpan di cache
                            currentHls.config.fragLoadingTimeOut = 10000; // Waktu tunggu lebih singkat
                            currentHls.config.fragLoadingMaxRetry = 0; // Menghindari percakapan fragmen yang gagal
                        });
                    });
                
                    currentHls.attachMedia(videoElement);
                } else {
                    console.error('HLS.js is not supported in this browser.');
                }

		    });

		    // Get the target position (marker position)
		    var targetPosition = markers[index].getPosition();

		    // Calculate new center to offset the map
		    var latOffset = 0.0040; // Adjust this value to move the map center downwards
		    var newCenter = new google.maps.LatLng(
		        targetPosition.lat() + latOffset,
		        targetPosition.lng()
		    );

// 		    console.log('Target Position:', targetPosition.toString());
// 			console.log('New Center with Offset:', newCenter.toString());

		    // Pan the map to the new center with the offset
		    smoothPanTo(newCenter, 16); // 18 is the desired zoom level

		    google.maps.event.addListener(infoWindow, 'closeclick', function() {
		        if (currentHls) {
		            currentHls.destroy();
		            currentHls = null;
		        }
		    });
		}

		function smoothPanTo(targetPosition, zoomLevel) {
		    var currentPosition = map.getCenter();
		    var steps = 10; // Number of steps for the animation
		    var stepLat = (targetPosition.lat() - currentPosition.lat()) / steps;
		    var stepLng = (targetPosition.lng() - currentPosition.lng()) / steps;
		    var stepZoom = (zoomLevel - map.getZoom()) / steps;
		    var currentStep = 0;

		    function animate() {
		        if (currentStep < steps) {
		            currentStep++;
		            map.setCenter({
		                lat: currentPosition.lat() + stepLat * currentStep,
		                lng: currentPosition.lng() + stepLng * currentStep
		            });
		            map.setZoom(map.getZoom() + stepZoom);
		            requestAnimationFrame(animate); // Request next frame for smooth animation
		        }
		    }
		    animate();
		}

	    // Event listener for CCTV list
	    function setupCCTVLinks() {

		    document.querySelectorAll('.cctv-link').forEach(function(link) {
		        link.addEventListener('click', function(event) {

		            // event.preventDefault(); // Prevent the default anchor click behavior
		            var latitude = this.getAttribute('data-latitude');
		            var longitude = this.getAttribute('data-longitude');
		            var name = this.getAttribute('data-name');
		            var url = this.getAttribute('data-url');

		          //  console.log(latitude+','+longitude);

		            // // Call the function to update the map
		            // Find the correct marker index based on the latitude and longitude
		            var markerIndex = markers.findIndex(marker => 
		                marker.getPosition().lat() === parseFloat(latitude) && 
		                marker.getPosition().lng() === parseFloat(longitude)
		            );

		            if (markerIndex !== -1) {
		                showCCTV([latitude, longitude, name, url], markerIndex);
		            } else {
		                console.error('Marker not found for the provided location');
		            }
		        });
		    });
	    }

	    window.onload = function() {
	        initMap();
	        setupCCTVLinks(); // Setup event listeners for dynamic CCTV links
	    };
	</script>

</head>
<body class="bg-gradient-white">

	<!-- Content Wrapper -->
	<div id="content-wrapper">

	    <!-- Main Content -->
	    <div id="content">
            
            
			<style>
                /* Masukkan CSS di sini atau dalam file eksternal */
                .map_canvas {
                    width: 100%;
                    /* Default untuk desktop */
                    height: 80vh; /* atau nilai yang Anda inginkan */
                }
                /* Default - Desktop */
                .tanggal_hari_ini {
                    width: 16.66%; /* 2 dari 12 kolom */
                    height: 6vh;
                }
                .berita {
                    width: 83.33%; /* 10 dari 12 kolom */
                    height: 6vh;
                }
                
                
                #search-icon {
                    justify-content: center;
                    align-items: center;
                    width: 200px; /* Lebar persegi panjang */
                    height: 50px; /* Tinggi persegi panjang */
                    border-radius: 25px; /* Sudut melengkung, tidak terlalu besar */
                    background-color: #4e73df; /* Warna latar belakang */
                    color: white; /* Warna teks/icon */
                    font-size: 1.2rem; /* Ukuran teks */
                    font-weight: bold; /* Membuat teks lebih tegas */
                    box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1); /* Bayangan */
                    cursor: pointer; /* Efek klik */
                    transition: all 0.3s ease; /* Animasi saat hover */
                    text-transform: uppercase; /* Membuat teks jadi kapital */
                    padding: 0 15px; /* Jarak antara teks dan tepi tombol */
                }
                
                #search-icon:hover {
                    background-color: #0056b3; /* Warna saat dihover */
                    box-shadow: 0 6px 8px rgba(0, 0, 0, 0.2); /* Menambah efek bayangan */
                    transform: scale(1.05); /* Sedikit memperbesar saat hover */
                }
                
                #search-icon i {
                    margin-right: 10px; /* Jarak antara ikon dan teks */
                }
                
        
                /* Tablet */
                @media (max-width: 992px) {
                    .map_canvas {
                        height: 80vh; /* atau nilai yang sesuai */
                    }
                    .tanggal_hari_ini {
                        width: 25%; /* 3 dari 12 kolom */
                        height: 6vh;
                    }
                    .berita {
                        width: 75%; /* 9 dari 12 kolom */
                        height: 6vh;
                    }
                    
                    
                    #search-icon {
                        justify-content: center;
                        align-items: center;
                        width: 150px; /* Lebar persegi panjang */
                        height: 40px; /* Tinggi persegi panjang */
                        border-radius: 25px; /* Sudut melengkung, tidak terlalu besar */
                        background-color: #4e73df; /* Warna latar belakang */
                        color: white; /* Warna teks/icon */
                        font-size: 0.8rem; /* Ukuran teks */
                        font-weight: bold; /* Membuat teks lebih tegas */
                        box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1); /* Bayangan */
                        cursor: pointer; /* Efek klik */
                        transition: all 0.3s ease; /* Animasi saat hover */
                        text-transform: uppercase; /* Membuat teks jadi kapital */
                        padding: 0 15px; /* Jarak antara teks dan tepi tombol */
                    }
                    
                    #search-icon:hover {
                        background-color: #0056b3; /* Warna saat dihover */
                        box-shadow: 0 6px 8px rgba(0, 0, 0, 0.2); /* Menambah efek bayangan */
                        transform: scale(1.05); /* Sedikit memperbesar saat hover */
                    }
                    
                    #search-icon i {
                        margin-right: 6px; /* Jarak antara ikon dan teks */
                    }
            
                }
        
                /* Mobile */
                @media (max-width: 768px) {
                    .map_canvas {
                        height: 80vh; /* atau nilai yang lebih kecil */
                    }
                    .tanggal_hari_ini {
                        width: 33.33%; /* 4 dari 12 kolom */
                        height: 5vh;
                    }
                    .berita {
                        width: 66.66%; /* 8 dari 12 kolom */
                        height: 5vh;
                    }
                    
                    
                    #search-icon {
                        justify-content: center;
                        align-items: center;
                        width: 150px; /* Lebar persegi panjang */
                        height: 40px; /* Tinggi persegi panjang */
                        border-radius: 25px; /* Sudut melengkung, tidak terlalu besar */
                        background-color: #4e73df; /* Warna latar belakang */
                        color: white; /* Warna teks/icon */
                        font-size: 0.8rem; /* Ukuran teks */
                        font-weight: bold; /* Membuat teks lebih tegas */
                        box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1); /* Bayangan */
                        cursor: pointer; /* Efek klik */
                        transition: all 0.3s ease; /* Animasi saat hover */
                        text-transform: uppercase; /* Membuat teks jadi kapital */
                        padding: 0 15px; /* Jarak antara teks dan tepi tombol */
                    }
                    
                    #search-icon:hover {
                        background-color: #0056b3; /* Warna saat dihover */
                        box-shadow: 0 6px 8px rgba(0, 0, 0, 0.2); /* Menambah efek bayangan */
                        transform: scale(1.05); /* Sedikit memperbesar saat hover */
                    }
                    
                    #search-icon i {
                        margin-right: 6px; /* Jarak antara ikon dan teks */
                    }
                    
                }
        
                /* Mobile */
                @media (max-width: 450px) {
                    .map_canvas {
                        height: 61vh; /* atau nilai yang lebih kecil */
                    }
                    .tanggal_hari_ini {
                        width: 33.33%; /* 4 dari 12 kolom */
                        height: 4vh;
                    }
                    .berita {
                        width: 66.66%; /* 8 dari 12 kolom */
                        height: 4vh;
                    }
                    
                }
                
                

            </style>
            
	    	<!-- Search Icon -->
			<div id="search-icon">
                <i class="fas fa-search" style="margin-right: 5px; margin-top:14px;"></i>
                <span >Daftar CCTV</span>
			</div>

	        <!-- Search Box and List Container -->
			<div class="pencarian" style="border: 2px solid #4e73df; ">
				<button class="close-btn" aria-label="Close">&times;</button>

			    <div style="display: flex; flex-direction: column; align-items: left;">
			        <!-- Logo -->

			        <div style="display: flex; align-items: center; margin-bottom: 2vh;">
					    <!-- Logo -->
					    <!-- <img src="<?= base_url('assets/img/profile_perusahaan/') . $profile['logo']; ?>" style="width: auto; height: 5vh; margin-right: 2vh;" alt="logo-sarangan-vision"> -->

					    <!-- Text Container -->
					    <div style="display: flex; flex-direction: column;">
					        <h5 class="font-weight-bold text-primary text-left nm-perusahaan">SARANGAN VISION</h5>
					        <!-- <p class="text-left ket-perusahaan">Layanan Internet dan TV Digital</p> -->
					    </div>
					</div>
					
					<!--<a href="https://saranganvision.my.id:842" target="_BLANK" class="btn btn-sm btn-primary mb-2">Area 1</a>-->
					<!--<a href="https://saranganvision.my.id:845" target="_BLANK" class="btn btn-sm btn-primary mb-2">Area 2</a>-->
					<!--<a href="<?= base_url('term'); ?>" target="_BLANK" class="btn btn-sm btn-primary mb-2">Syarat & Ketentuan</a>-->
			        <!-- Title -->
			        <h5 class="font-weight-bold text-primary text-left jml-cctv">(<?= $jml_cctv_online; ?> CCTV Aktif)</h5>
			    </div>

			    <!-- Search Box and Button -->
			    <!-- <h5 class="font-weight-bold text-primary text-center mb-3" style="margin-top: 5vh;">10 CCTV Online</h5> -->
			    <div class="input-group">
			        <input type="text" class="form-control" placeholder="Pencarian CCTV..." id="search-box" style="font-size: 2vh; padding: 1vh;">
			        <!-- div class="input-group-append">
			            <button class="btn btn-primary" type="button" id="search-button" style="font-size: 2vh;">Cari</button>
			        </div> -->
			    </div>
			    <small class="text-primary">*berdasarkan nama cctv</small>

			    <!-- CCTV List -->
			    <div style="max-height: 26vh; overflow-y: auto;">
			        <ul id="cctv-list" class="mt-2 list-group">
			            <?php foreach($dt_allCCTV as $row) { 
			                if($row['stts'] == 1) {
			            ?>
			                <a href="#" class="cctv-link" style="text-decoration: none;"
			                   data-latitude="<?= $row['latitude']; ?>"
			                   data-longitude="<?= $row['longitude']; ?>"
			                   data-name="<?= $row['nm_cctv']; ?>"
			                   data-url="<?= $row['nm_domain'].$row['url_directory'] ?>">
			                    <li class="list-group-item">
			                        <img src="<?= base_url('assets/img/icon/icon-marker-cctv-blue.png') ?>" alt="CCTV Icon" style="width: 20px; margin-right: 10px; float: left;">
			                        <span style="display: block; overflow: hidden;">
    			                        <?= $row['nm_cctv']; ?>
    			                    </span>
			                    </li>
			                </a>
			            <?php } } ?>
			            <li class="no-results">CCTV tidak ditemukan</li>
			        </ul>
			    </div>
			</div>
			
        
	        <div class="row" style="height: auto; position: relative;">
	        	<div id="map_canvas" class="map_canvas" style="width: 100%; "></div>
	        </div>

	        
	        <div style="height: auto; position: relative;" class="row shadow bg-white justify-content-center">
			    <div class="bg-secondary text-center tanggal_hari_ini">
			        <span class="h5 mb-0 font-weight-bold text-white tgl-hari-ini"><?= $now; ?></span>
			    </div>
			    <div class="bg-white text-center berita">
			        <marquee class="h5 mb-0 font-weight-bold text-gray-800 mt-0 text-berjalan"><?= $dt_setting['running_text']; ?></marquee>
			    </div>
			</div>

	        <!-- Footer -->
			<div class="row bg-primary text-white pt-1">
                <div class="container-fluid">
                    <div class="row mb-1">
                        <!-- Kolom 1: Nama Perusahaan -->
                        <div class="col-sm-4 text-center mb-1">
                            <span class="font-weight-bold nm-perusahaan-footer" style="font-size: 18px;">PT. SARANGAN SUKSES PERKASA</span>
                            <br>
                            <span class="badge badge-success">( <?= $online_users.' Pengunjung '; ?> Sedang Aktif )</span>
                        </div>
            
                        <!-- Kolom 2: Support by -->
                        <div class="col-sm-4 text-center mb-1">
                            <span class="font-weight-bold mb-1" style="font-size: 18px;">Didukung Oleh:</span>
                            <div class="mt-2">
                                <a href="#" class="text-white mx-2">
                                    <img src="<?= base_url('assets/img/kominfo-mgt.png'); ?>" alt="Logo Diskominfo Magetan" style="height: 35px;">
                                </a>
                                <a href="#" class="text-white mx-2">
                                    <img src="<?= base_url('assets/img/dishub-mgt.png'); ?>" alt="Logo Dishub Magetan" style="height: 35px;">
                                </a>
                                <a href="#" class="text-white mx-2">
                                    <img src="<?= base_url('assets/img/pupr-mgt.png'); ?>" alt="Logo PUPR Magetan" style="height: 35px;">
                                </a>
                                <a href="#" class="text-white mx-2">
                                    <img src="<?= base_url('assets/img/pariwisata-mgt.png'); ?>" alt="Logo Dinas Kebudayaan dan Pariwisata Magetan" style="height: 35px;">
                                </a>
                                <a href="#" class="text-white mx-2">
                                    <img src="<?= base_url('assets/img/kab-mgt.png'); ?>" alt="Logo Kabupaten Magetan" style="height: 35px;">
                                </a>
                                    <img src="<?= base_url('assets/img/polres-mgt.png'); ?>" alt="Logo Polres Magetan" style="height: 35px;">
                                </a>
                                <a href="#" class="text-white mx-2">
                                    <img src="<?= base_url('assets/img/logo-ssp.png'); ?>" alt="Logo SSP" style="height: 35px;">
                                </a>
                            </div>
                        </div>
            
                        <!-- Kolom 3: Sosial Media -->
                        <div class="col-sm-4 text-center mb-1" style="text-decoration:none;">
                            <span class="font-weight-bold mb-1" style="font-size: 18px;">Media Sosial</span>
                            <div class="mt-2">
                                <a href="https://www.instagram.com/saranganwifi?igsh=MWk2bTRzOWN4ZDZyNA==" class="text-white mx-2" target="_BLANK">
                                    <img src="<?= base_url('assets/img/icon/ig.png'); ?>" alt="TikTok" style="height: 30px;">
                                </a>
                                <a href="https://www.facebook.com/profile.php?id=61563152632798&mibextid=ZbWKwL" class="text-white mx-2" target="_BLANK">
                                    <img src="<?= base_url('assets/img/icon/fb.png'); ?>" alt="TikTok" style="height: 30px;">
                                </a>
                                <a href="https://www.tiktok.com/@saranganwifi?_t=8qX1XkgdpaS&_r=1" class="text-white mx-2" target="_BLANK">
                                    <img src="<?= base_url('assets/img/icon/tiktok.png'); ?>" alt="TikTok" style="height: 30px;">
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            </div>



		</div>
		<!-- End of Main Content -->

    </div>
    <!-- End of Content Wrapper -->

    </div>
    <!-- End of Page Wrapper -->





	<!-- Bootstrap core JavaScript-->
	<script src="<?= base_url('assets/'); ?>vendor/jquery/jquery.min.js"></script>
	<script src="<?= base_url('assets/'); ?>vendor/bootstrap/js/bootstrap.bundle.min.js"></script>

	<!-- Core plugin JavaScript-->
	<script src="<?= base_url('assets/'); ?>vendor/jquery-easing/jquery.easing.min.js"></script>

	<!-- Custom scripts for all pages-->
	<script src="<?= base_url('assets/'); ?>js/sb-admin-2.min.js"></script>

	<!-- Load jQuery -->
	<script src="https://code.jquery.com/jquery-3.6.0.min.js"></script>
	<!-- Load API YouTube Iframe Player -->
	<script src="https://www.youtube.com/iframe_api"></script>

	<!-- Skrip JavaScript -->
	<script>

		document.addEventListener('DOMContentLoaded', function() {
		    var closeBtn = document.querySelector('.close-btn');
		    var pencarianDiv = document.querySelector('.pencarian');
		    var searchIcon = document.getElementById('search-icon');

		    // Show the search box and hide the search icon
		    searchIcon.addEventListener('click', function() {
		        pencarianDiv.style.display = 'block';
		        searchIcon.style.display = 'none'; // Hide the search icon
		    });

		    // Hide the search box and show the search icon
		    closeBtn.addEventListener('click', function() {
		        pencarianDiv.style.display = 'none';
		        searchIcon.style.display = 'block'; // Show the search icon
		    });
		});

		document.getElementById('search-box').addEventListener('input', function() {
		    const searchBox = document.getElementById('search-box');
            const filter = searchBox.value.toLowerCase();
            const listItems = document.querySelectorAll('#cctv-list .list-group-item');
            let found = false;

            listItems.forEach(function(item) {
                if (item.textContent.toLowerCase().indexOf(filter) > -1) {
                    item.style.display = '';
                    found = true;
                } else if (!item.classList.contains('no-results')) {
                    item.style.display = 'none';
                }
            });

            // Tampilkan atau sembunyikan pesan tidak ditemukan
            document.querySelector('.no-results').style.display = found ? 'none' : 'block';
		});
		
		
        document.querySelectorAll('.cctv-link').forEach(function(link) {
            
		    var pencarianDiv = document.querySelector('.pencarian');
		    var searchIcon = document.getElementById('search-icon');
		    
            link.addEventListener('click', function(event) {
                // Sembunyikan kotak pencarian
		        pencarianDiv.style.display = 'none';
		        searchIcon.style.display = 'block'; // Show the search icon
            });
        });

	</script>



</body>
</html>