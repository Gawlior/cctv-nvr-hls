<!-- Leaflet CSS & JS -->
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>

<script type="text/javascript">
  const DEFAULT_COORDS = { lat: -6.200000, lng: 106.816666 }; // fallback Jakarta
  const DEFAULT_ZOOM = 13;
            
  let map, marker;

  function getLocation() {
    if (!navigator.geolocation) {
      geolocFail();
      return;
    }

    const location_timeout = setTimeout(geolocFail, 10000);

    navigator.geolocation.getCurrentPosition(function (position) {
      clearTimeout(location_timeout);
      
      var lat = <?= $dtById['latitude']; ?>;
      var lng = <?= $dtById['longitude']; ?>;
        
      initMap(lat, lng);
      geocodePosition(lat, lng);
    }, function (error) {
      clearTimeout(location_timeout);
      geolocFail();
    });
  }

  function geolocFail() {
    alert('failed, may not be supported');
    initMap(DEFAULT_COORDS.lat, DEFAULT_COORDS.lng);
    geocodePosition(DEFAULT_COORDS.lat, DEFAULT_COORDS.lng);
  }

  function initMap(lat, lng) {
    if (!map) {
      map = L.map('map_canvas').setView([lat, lng], DEFAULT_ZOOM);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap'
      }).addTo(map);

      marker = L.marker([lat, lng], { draggable: true }).addTo(map);

      marker.on('dragend', function (e) {
        const latlng = e.target.getLatLng();
        geocodePosition(latlng.lat, latlng.lng);
      });

      map.on('click', function (e) {
        marker.setLatLng(e.latlng);
        geocodePosition(e.latlng.lat, e.latlng.lng);
      });
    } else {
      map.setView([lat, lng], DEFAULT_ZOOM);
      marker.setLatLng([lat, lng]);
    }
  }

  function geocodePosition(lat, lng) {
    $('#latitude').val(lat);
    $('#longitude').val(lng);
    displayLocation(lat, lng);
  }

  function displayLocation(lat, lng) {
    $('#almt').val('Mencari alamat...');
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`;
    fetch(url)
      .then(resp => resp.json())
      .then(data => {
        if (data && data.display_name) {
          $('#almt').val(data.display_name);
        } else {
          failWorking("address not found");
        }
      })
      .catch(err => {
        failWorking("Geocoder failed: " + err.message);
      });
  }

  function failWorking(message) {
    alert(message);
  }

  window.onload = getLocation;
</script>

<!-- Begin Page Content -->
<div class="container-fluid">

  <!-- Page Heading -->
  <h1 class="h3 mb-4 text-gray-800"><?= $title;  ?></h1>

  <div class="row justify-content-center">
    <div class="col-lg-6">
      <div class="card border-bottom-primary shadow mb-4">
         <div class="card-header py-3">
          <div class="row">
            <div class="col-sm">
              <h6 class="m-0 font-weight-bold text-primary mt-2">Form <?= $title;  ?></h6>
            </div>
          </div>
        </div>
        <div class="card-body">

          <div class="col-lg">
            <?= form_open_multipart(''); ?>
                <div class="form-group row">
                  <label for="nama" class="col-sm-3">Nama</label>
                  <div class="col-sm-9">
                    <input type="text" class="form-control" id="nama" name="nama" placeholder="Masukkan nama" value="<?= $dtById['nm_cctv'] ?>" required="">
                  </div>
                </div>
                
                <?php if($user['id_role'] == 2) { ?>
                <input type="hidden" class="form-control" id="id_domain" name="id_domain" placeholder="Masukkan url RTSP" value="<?= $dtById['id_domain'] ?>" required="">
                <input type="hidden" class="form-control" id="url_rtsp" name="url_rtsp" placeholder="Masukkan url RTSP" value="<?= $dtById['url_rtsp'] ?>" required="">
                <input type="hidden" class="form-control" id="url_directory" name="url_directory" placeholder="Masukkan url Directory" value="<?= $dtById['url_directory'] ?>" required="">
                <?php } ?>
                
                <?php if($user['id_role'] == 1) { ?>
                <div class="form-group row">
                  <label for="id_domain" class="col-sm-3">Pilih Domain Server</label>
                  <div class="col-sm-9">
                    <select name="id_domain" id="id_domain" class="form-control bootstrap-select" title="Pilih Domain" required="">
                      <?php foreach ($dt_domain as $row) : ?>
                        <?php $selected = ($dtById['id_domain'] == $row['id_domain']) ? 'selected' : null; ?>
                        <option value="<?= $row['id_domain']; ?>" <?= $selected; ?>><?= $row['nm']; ?></option>
                      <?php endforeach; ?>
                    </select>
                  </div>
                </div>
                <?php } ?>
                <div class="form-group row">
                  <label for="id_group" class="col-sm-3">Pilih Group</label>
                  <div class="col-sm-9">
                    <select name="id_group" id="id_group" class="form-control bootstrap-select" title="Pilih Group" required="">
                      <?php foreach ($dt_group as $row) : ?>
                        <?php $selected = ($dtById['id_group'] == $row['id_group']) ? 'selected' : null; ?>
                        <option value="<?= $row['id_group']; ?>" <?= $selected; ?> ><?= $row['nm']; ?></option>
                      <?php endforeach; ?>
                    </select>
                  </div>
                </div>
                <?php if($user['id_role'] == 1) { ?>
                <div class="form-group row">
                  <label for="url_rtsp" class="col-sm-3">URL RTSP</label>
                  <div class="col-sm-9">
                    <input type="text" class="form-control" id="url_rtsp" placeholder="Masukkan url RTSP" value="<?= $dtById['url_rtsp'] ?>" required="" readonly="">
                  </div>
                </div>
                <div class="form-group row">
                  <label for="url_directory" class="col-sm-3">URL Directory</label>
                  <div class="col-sm-9">
                    <input type="text" class="form-control" id="url_directory" name="url_directory" placeholder="Masukkan url Directory" value="<?= $dtById['url_directory'] ?>" required="">
                  </div>
                </div>
                <?php } ?>
                <div class="form-group row">
                  <label for="url_directory" class="col-sm-3">Maps</label>
                  <div class="col-sm-9">

                    <div id="map_canvas" class="mb-2" style="height: 300px; width: 100%;"></div>

                    <input type="hidden" class="form-control mb-2" id="latitude" name="latitude" placeholder="Masukkan latitude" value="<?= $dtById['latitude'] ?>" readonly="" required="">
                    <input type="hidden" class="form-control mb-2" id="longitude" name="longitude" placeholder="Masukkan longitude" value="<?= $dtById['longitude'] ?>" readonly="" required="">
                    <textarea class="form-control mb-2" id="almt" name="almt" rows="3" required readonly=""><?= $dtById['almt'] ?></textarea>
                  </div>
                </div>
                <div class="form-group row">
                  <label for="stts" class="col-sm-3">Status</label>
                  <div class="col-sm-9">
                    <select name="stts" id="stts" class="form-control bootstrap-select" title="Pilih Status" required="">
                        <option value="0" <?= ($dtById['stts'] == 0) ? 'selected' : null; ?>>Tidak Aktif</option>
                        <option value="1" <?= ($dtById['stts'] == 1) ? 'selected' : null; ?>>Aktif</option>
                    </select>
                  </div>
                </div>


                <hr class="mb-3 mt-3">
                <div class="row">
                  <div class="col-sm text-right">
                      <button type="submit" class="btn btn-primary btn-sm">Simpan</button>
                  </div>
                </div>
            </form>
            </div>
          </div>

        </div>
      </div>
    </div>
    
  </div>
  
</div>
<!-- /.container-fluid -->