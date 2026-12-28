// --- Real Verified Tobruk, Libya Coordinates ---
    const LANDMARKS = {
      center: { name: 'وسط مدينة طبرق', lat: 32.0836, lng: 23.9764 },
      medical: { name: 'مركز طبرق الطبي', lat: 32.07474, lng: 23.93102 },
      university: { name: 'جامعة طبرق', lat: 32.07667, lng: 23.94368 },
      port: { name: 'ميناء طبرق', lat: 32.0780, lng: 23.9830 }
    };

    // --- App State ---
    const state = {
      currentUser: null,
      accounts: [],
      ratePerKm: 1.25,
      eidMode: 'none', // 'none' | 'fitr' | 'adha'
      gpsPos: { lat: LANDMARKS.center.lat, lng: LANDMARKS.center.lng },
      gpsCountdown: 10,
      gpsTimer: null,
      pickup: { name: 'وسط مدينة طبرق (موقع GPS)', lat: LANDMARKS.center.lat, lng: LANDMARKS.center.lng },
      dest: { name: LANDMARKS.medical.name, lat: LANDMARKS.medical.lat, lng: LANDMARKS.medical.lng },
      mapPickMode: null, // 'pickup' | 'dest' | null
      activeRequest: null,
      driverOffers: [],
      activeTrip: null,
      tripAnimTimer: null,
      tripProgress: 0,
      driverOnline: true,
      driverTripsToday: 4,
      driverEarningsToday: 42,
      driverDocsCount: 0,
      pendingCounterTarget: null,
      modalRatingValue: 5,
      manualRatingValue: 5,
      drivers: [
        { id: 'd1', name: 'سالم الفيتوري', car: 'تويوتا كورولا 2018', color: 'أبيض', rating: 4.8, trips: 142, lat: 32.0815, lng: 23.9710, phone: '0925551234' },
        { id: 'd2', name: 'عبدالسلام المنفي', car: 'هيونداي إلنترا 2020', color: 'فضي', rating: 4.9, trips: 210, lat: 32.0790, lng: 23.9560, phone: '0915557890' },
        { id: 'd3', name: 'طارق بوخطوة', car: 'كيا سيراتو 2017', color: 'أسود', rating: 4.7, trips: 88, lat: 32.0852, lng: 23.9795, phone: '0945554321' }
      ],
      reviews: [
        { id: 'r1', driverId: 'd1', driverName: 'سالم الفيتوري', author: 'أحمد الطبرقي', rating: 5, comment: 'سيارة نظيفة ووصلني في الوقت لمركز طبرق الطبي. بارك الله فيه.', date: 'اليوم' },
        { id: 'r2', driverId: 'd2', driverName: 'عبدالسلام المنفي', author: 'مريم سالم', rating: 5, comment: 'تعامل راقي جداً والسعر ممتاز كاش بدون لف ودوران.', date: 'أمس' },
        { id: 'r3', driverId: 'd3', driverName: 'طارق بوخطوة', author: 'محمد علي', rating: 4, comment: 'سواقة هادية بس تأخر دقيقتين عند الإشارة.', date: 'قبل يومين' }
      ],
      incomingRequests: [
        { id: 'req_101', passenger: 'محمود العبيدي', from: 'جامعة طبرق', to: 'وسط مدينة طبرق', distanceKm: 4.1, offer: 6, note: 'جنب البوابة الرئيسية', status: 'pending' },
        { id: 'req_102', passenger: 'فاطمة الشريف', from: 'ميناء طبرق', to: 'مركز طبرق الطبي', distanceKm: 6.4, offer: 8, note: 'معاي شنطة صغيرة', status: 'pending' }
      ]
    };

    // Safe localStorage load
    try {
      const saved = localStorage.getItem('taxisty_state_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.reviews && Array.isArray(parsed.reviews)) state.reviews = parsed.reviews;
        if (parsed.currentUser) state.currentUser = parsed.currentUser;
        if (parsed.accounts && Array.isArray(parsed.accounts)) state.accounts = parsed.accounts;
      }
    } catch (e) {}

    function saveState() {
      try {
        localStorage.setItem('taxisty_state_v1', JSON.stringify({
          reviews: state.reviews,
          currentUser: state.currentUser,
          accounts: state.accounts
        }));
      } catch (e) {}
    }

    // --- Toast Helper ---
    function showToast(msg, type = 'info') {
      const container = document.getElementById('toast-container');
      const colors = {
        info: 'bg-slate-900 text-white border-slate-700',
        success: 'bg-emerald-600 text-white border-emerald-500',
        warn: 'bg-amber-400 text-slate-950 border-amber-500',
        error: 'bg-rose-600 text-white border-rose-500'
      };
      const el = document.createElement('div');
      el.className = `toast-enter pointer-events-auto border rounded-xl px-4 py-3 text-sm font-bold shadow-xl flex items-center justify-between gap-2 ${colors[type] || colors.info}`;
      el.innerHTML = `<span>${msg}</span>`;
      container.appendChild(el);
      setTimeout(() => {
        el.style.opacity = '0';
        el.style.transition = 'opacity 0.25s';
        setTimeout(() => el.remove(), 260);
      }, 3200);
    }

    // --- Map Initialization (Leaflet + ArcGIS Keyless Tiles) ---
    let map, streetLayer, satLayer, pickupMarker, destMarker, routeLine, driverMovingMarker;
    const driverMapMarkers = [];

    function initMap() {
      map = L.map('map', { zoomControl: true }).setView([LANDMARKS.center.lat, LANDMARKS.center.lng], 14);

      streetLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Esri ArcGIS',
        maxZoom: 18
      }).addTo(map);

      satLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Esri Satellite',
        maxZoom: 18
      });

      // Landmark Markers
      Object.entries(LANDMARKS).forEach(([key, lm]) => {
        const marker = L.circleMarker([lm.lat, lm.lng], {
          radius: 7,
          color: '#059669',
          fillColor: '#10b981',
          fillOpacity: 0.9,
          weight: 2
        }).addTo(map);
        marker.bindPopup(`<div style="text-align:right;font-family:Cairo,sans-serif"><strong>${lm.name}</strong><br><button onclick="setDestFromLandmark('${key}')" style="margin-top:4px;background:#f59e0b;color:#0f172a;border:none;padding:3px 8px;border-radius:6px;font-weight:bold;cursor:pointer">تحديد كوجهة</button></div>`);
      });

      // Nearby Driver Markers
      state.drivers.forEach((drv) => {
        const icon = L.divIcon({
          className: '',
          html: `<div style="background:#0f172a;color:#f59e0b;border:2px solid #f59e0b;border-radius:999px;padding:3px 6px;font-size:11px;font-weight:800;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.3)">🚕 ${drv.rating}</div>`,
          iconSize: [52, 26],
          iconAnchor: [26, 13]
        });
        const m = L.marker([drv.lat, drv.lng], { icon }).addTo(map)
          .bindPopup(`<div style="text-align:right;font-family:Cairo,sans-serif"><strong>${drv.name}</strong><br>${drv.car} (${drv.color})<br>تقييم: ${drv.rating} ★</div>`);
        driverMapMarkers.push(m);
      });

      // Pickup GPS Marker
      const gpsIcon = L.divIcon({ className: '', html: '<div class="pulse-dot"></div>', iconSize: [18, 18], iconAnchor: [9, 9] });
      pickupMarker = L.marker([state.pickup.lat, state.pickup.lng], { icon: gpsIcon }).addTo(map)
        .bindPopup('موقعك الحالي (GPS)');

      // Destination Marker
      const destIcon = L.divIcon({
        className: '',
        html: `<div style="width:18px;height:18px;background:#f59e0b;border:3px solid #0f172a;border-radius:999px;box-shadow:0 2px 8px rgba(0,0,0,0.35)"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9]
      });
      destMarker = L.marker([state.dest.lat, state.dest.lng], { icon: destIcon }).addTo(map)
        .bindPopup(state.dest.name);

      routeLine = L.polyline([[state.pickup.lat, state.pickup.lng], [state.dest.lat, state.dest.lng]], {
        color: '#f59e0b',
        weight: 4,
        dashArray: '8, 8'
      }).addTo(map);

      map.on('click', (e) => {
        if (state.mapPickMode === 'pickup') {
          state.pickup = { name: `موقع محدد (${e.latlng.lat.toFixed(4)}, ${e.latlng.lng.toFixed(4)})`, lat: e.latlng.lat, lng: e.latlng.lng };
          document.getElementById('pickup-input').value = state.pickup.name;
          state.mapPickMode = null;
          updateMapModeUI();
          updateRouteAndEstimate();
          showToast('تم تحديث نقطة الانطلاق', 'success');
        } else {
          state.dest = { name: `وجهة محددة (${e.latlng.lat.toFixed(4)}, ${e.latlng.lng.toFixed(4)})`, lat: e.latlng.lat, lng: e.latlng.lng };
          document.getElementById('dest-input').value = state.dest.name;
          state.mapPickMode = null;
          updateMapModeUI();
          updateRouteAndEstimate();
          showToast('تم تحديد الوجهة من الخريطة', 'info');
        }
      });

      document.getElementById('dest-input').value = state.dest.name;
      updateRouteAndEstimate();
    }

    window.setDestFromLandmark = function (key) {
      const lm = LANDMARKS[key];
      if (!lm) return;
      state.dest = { name: lm.name, lat: lm.lat, lng: lm.lng };
      document.getElementById('dest-input').value = lm.name;
      map.closePopup();
      updateRouteAndEstimate();
      showToast(`تم اختيار الوجهة: ${lm.name}`, 'info');
    };

    function updateMapModeUI() {
      const hint = document.getElementById('map-mode-hint');
      const txt = document.getElementById('map-mode-text');
      if (state.mapPickMode === 'pickup') {
        hint.classList.remove('hidden');
        txt.textContent = 'انقر على الخريطة لتحديد نقطة الانطلاق';
      } else if (state.mapPickMode === 'dest') {
        hint.classList.remove('hidden');
        txt.textContent = 'انقر على الخريطة لتحديد الوجهة (التركينة)';
      } else {
        hint.classList.add('hidden');
      }
    }

    // --- Distance & Pricing Math ---
    function haversineKm(lat1, lon1, lat2, lon2) {
      const R = 6371;
      const dLat = (lat2 - lat1) * Math.PI / 180;
      const dLon = (lon2 - lon1) * Math.PI / 180;
      const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                Math.sin(dLon / 2) * Math.sin(dLon / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      return R * c;
    }

    function getCalculatedTrip() {
      const straight = haversineKm(state.pickup.lat, state.pickup.lng, state.dest.lat, state.dest.lng);
      const roadKm = Math.max(0.8, straight * 1.28);
      const estMins = Math.max(3, Math.round(roadKm * 2.2));
      const baseFare = roadKm * state.ratePerKm;
      const eidMult = state.eidMode === 'none' ? 1 : 1.25;
      const totalFare = Math.max(2, Math.round((baseFare * eidMult) * 2) / 2);
      return { roadKm, estMins, baseFare, totalFare, eidMult };
    }

    function updateRouteAndEstimate() {
      if (pickupMarker) pickupMarker.setLatLng([state.pickup.lat, state.pickup.lng]);
      if (destMarker) destMarker.setLatLng([state.dest.lat, state.dest.lng]).bindPopup(state.dest.name);
      if (routeLine) routeLine.setLatLngs([[state.pickup.lat, state.pickup.lng], [state.dest.lat, state.dest.lng]]);

      if (map) {
        const bounds = L.latLngBounds([[state.pickup.lat, state.pickup.lng], [state.dest.lat, state.dest.lng]]);
        map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
      }

      const gmaps = document.getElementById('btn-open-gmaps');
      if (gmaps) {
        gmaps.href = `https://www.google.com/maps/search/?api=1&query=${state.dest.lat},${state.dest.lng}`;
      }

      const calc = getCalculatedTrip();
      document.getElementById('est-distance').textContent = `${calc.roadKm.toFixed(1)} كم`;
      document.getElementById('est-time').textContent = `${calc.estMins} دقيقة`;
      document.getElementById('est-fare').textContent = `${calc.totalFare.toFixed(1)} د.ل`;
      document.getElementById('offer-price-input').value = calc.totalFare.toFixed(1);

      const eidDiffNote = document.getElementById('eid-diff-note');
      if (state.eidMode !== 'none') eidDiffNote.classList.remove('hidden');
      else eidDiffNote.classList.add('hidden');
    }

    // --- GPS Polling Every 10 Seconds ---
    function pollGPS(manual = false) {
      const applyPos = (lat, lng, sourceLabel) => {
        state.gpsPos = { lat, lng };
        document.getElementById('gps-coords-label').textContent = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
        if (pickupMarker && !state.activeTrip) {
          pickupMarker.setLatLng([lat, lng]);
        }
        // Subtle movement simulation for nearby drivers
        state.drivers.forEach((d, idx) => {
          d.lat += (Math.random() - 0.5) * 0.0012;
          d.lng += (Math.random() - 0.5) * 0.0012;
          if (driverMapMarkers[idx]) driverMapMarkers[idx].setLatLng([d.lat, d.lng]);
        });
        if (manual) {
          state.pickup = { name: sourceLabel, lat, lng };
          document.getElementById('pickup-input').value = state.pickup.name;
          updateRouteAndEstimate();
          showToast('تم تحديث موقعك عبر GPS', 'success');
        }
      };

      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => applyPos(pos.coords.latitude, pos.coords.longitude, 'موقعي الحالي (GPS مباشر)'),
          () => {
            // Graceful fallback to Tobruk center with tiny realistic drift
            const lat = state.gpsPos.lat + (manual ? 0 : (Math.random() - 0.5) * 0.0003);
            const lng = state.gpsPos.lng + (manual ? 0 : (Math.random() - 0.5) * 0.0003);
            applyPos(lat, lng, 'وسط مدينة طبرق (GPS)');
          },
          { timeout: 4000 }
        );
      } else {
        applyPos(LANDMARKS.center.lat, LANDMARKS.center.lng, 'وسط مدينة طبرق (GPS)');
      }
    }

    function startGpsInterval() {
      if (state.gpsTimer) clearInterval(state.gpsTimer);
      state.gpsCountdown = 10;
      const updateLabels = () => {
        const txt = `${state.gpsCountdown}ث`;
        document.getElementById('gps-countdown-top').textContent = txt;
        document.getElementById('gps-countdown-map').textContent = txt;
      };
      updateLabels();
      state.gpsTimer = setInterval(() => {
        state.gpsCountdown -= 1;
        if (state.gpsCountdown <= 0) {
          state.gpsCountdown = 10;
          pollGPS(false);
        }
        updateLabels();
      }, 1000);
    }

    // --- Navigation Tabs ---
    function switchView(viewName) {
      document.querySelectorAll('.view-panel').forEach(p => p.classList.add('hidden'));
      document.getElementById(`view-${viewName}`).classList.remove('hidden');

      document.querySelectorAll('.nav-btn').forEach(btn => {
        if (btn.dataset.view === viewName) {
          btn.classList.add('bg-amber-400', 'text-slate-950');
          btn.classList.remove('text-slate-200', 'hover:bg-slate-700');
        } else {
          btn.classList.remove('bg-amber-400', 'text-slate-950');
          btn.classList.add('text-slate-200', 'hover:bg-slate-700');
        }
      });

      if (viewName === 'ride' && map) {
        setTimeout(() => map.invalidateSize(), 150);
      } else if (viewName === 'driver') {
        renderDriverDashboard();
      } else if (viewName === 'reviews') {
        renderReviews();
      }
    }

    // --- Eid Surge Mode ---
    function setEidMode(mode) {
      state.eidMode = mode;
      document.getElementById('eid-select').value = mode;
      const banner = document.getElementById('eid-banner');
      const txt = document.getElementById('eid-banner-text');
      if (mode === 'fitr') {
        banner.classList.remove('hidden');
        txt.textContent = 'كل عام وأنتم بخير! تسعيرة عيد الفطر المبارك مفعّلة (+25% زيادة بسيطة على المشوار)';
      } else if (mode === 'adha') {
        banner.classList.remove('hidden');
        txt.textContent = 'كل عام وأنتم بخير! تسعيرة عيد الأضحى المبارك مفعّلة (+25% زيادة بسيطة على المشوار)';
      } else {
        banner.classList.add('hidden');
      }
      updateRouteAndEstimate();
    }

    // --- Passenger Request & Bargaining Flow ---
    function sendTaxiRequest() {
      const offer = parseFloat(document.getElementById('offer-price-input').value);
      if (isNaN(offer) || offer <= 0) {
        showToast('اكتب مبلغ صحيح للعرض متاعك', 'error');
        return;
      }
      const calc = getCalculatedTrip();
      const note = document.getElementById('ride-note-input').value.trim();

      state.activeRequest = {
        id: 'req_' + Date.now(),
        from: state.pickup.name,
        to: state.dest.name,
        distanceKm: calc.roadKm,
        offer,
        note,
        eidMode: state.eidMode
      };

      // Add this request to Driver Dashboard so user can also test answering as driver
      state.incomingRequests.unshift({
        id: state.activeRequest.id,
        passenger: state.currentUser ? state.currentUser.name : 'زبون تاكسيستي',
        from: state.activeRequest.from,
        to: state.activeRequest.to,
        distanceKm: calc.roadKm,
        offer,
        note: note || 'بدون ملاحظات',
        status: 'pending'
      });

      // Simulate realistic driver offers (one accepts offer, one counters higher)
      const counter1 = Math.round((offer + (offer < 6 ? 1.5 : 2)) * 2) / 2;
      state.driverOffers = [
        {
          id: 'off_1',
          driver: state.drivers[0],
          price: offer,
          isCounter: false,
          etaMin: 4,
          status: 'active'
        },
        {
          id: 'off_2',
          driver: state.drivers[1],
          price: counter1,
          isCounter: true,
          etaMin: 3,
          status: 'active'
        }
      ];

      document.getElementById('negotiation-panel').classList.remove('hidden');
      document.getElementById('active-trip-panel').classList.add('hidden');
      renderOffersPanel();
      showToast('تم إرسال طلبك! وصلتك عروض من السائقين القريبة', 'success');
    }

    function renderOffersPanel() {
      const req = state.activeRequest;
      if (!req) return;
      document.getElementById('current-request-summary').innerHTML = `
        <div class="flex items-center justify-between">
          <span><strong>من:</strong> ${req.from}</span>
          <span class="font-extrabold text-amber-700">عرضك: ${req.offer.toFixed(1)} د.ل</span>
        </div>
        <div class="mt-1"><strong>إلى:</strong> ${req.to} (${req.distanceKm.toFixed(1)} كم)</div>
      `;

      const list = document.getElementById('driver-offers-list');
      const activeOffers = state.driverOffers.filter(o => o.status === 'active');

      if (activeOffers.length === 0) {
        list.innerHTML = `<div class="text-center text-xs text-slate-500 py-4 bg-slate-50 rounded-xl">ما فيش عروض حالياً. تقدر ترفع سعرك أو تضغط إرسال الطلب من جديد.</div>`;
        return;
      }

      list.innerHTML = activeOffers.map(o => `
        <div class="border ${o.isCounter ? 'border-amber-300 bg-amber-50/40' : 'border-emerald-300 bg-emerald-50/40'} rounded-xl p-3 flex flex-col gap-2">
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
                ${o.driver.name}
                <span class="text-xs font-bold text-amber-500">${o.driver.rating} ★</span>
              </div>
              <div class="text-[11px] text-slate-600">${o.driver.car} • ${o.driver.color} • يوصلك في ${o.etaMin} د</div>
            </div>
            <div class="text-left">
              <div class="text-lg font-extrabold ${o.isCounter ? 'text-amber-700' : 'text-emerald-700'}">${o.price.toFixed(1)} د.ل</div>
              <div class="text-[10px] font-bold ${o.isCounter ? 'text-amber-700' : 'text-emerald-700'}">${o.isCounter ? 'عرض مضاد' : 'وافق على سعرك'}</div>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button data-accept-offer="${o.id}" class="flex-1 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-extrabold text-xs transition">قبول</button>
            <button data-counter-offer="${o.id}" class="flex-1 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-950 font-extrabold text-xs transition">عرض مضاد</button>
            <button data-reject-offer="${o.id}" class="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs transition">رفض</button>
          </div>
        </div>
      `).join('');

      list.querySelectorAll('[data-accept-offer]').forEach(btn => {
        btn.addEventListener('click', () => acceptDriverOffer(btn.dataset.acceptOffer));
      });
      list.querySelectorAll('[data-reject-offer]').forEach(btn => {
        btn.addEventListener('click', () => {
          const offer = state.driverOffers.find(x => x.id === btn.dataset.rejectOffer);
          if (offer) offer.status = 'rejected';
          renderOffersPanel();
          showToast('تم رفض عرض السائق', 'info');
        });
      });
      list.querySelectorAll('[data-counter-offer]').forEach(btn => {
        btn.addEventListener('click', () => {
          const offer = state.driverOffers.find(x => x.id === btn.dataset.counterOffer);
          if (!offer) return;
          openCounterModal('passenger', offer.id, `عرضك المضاد لـ ${offer.driver.name}`, Math.max(2, offer.price - 1));
        });
      });
    }

    function acceptDriverOffer(offerId) {
      const offer = state.driverOffers.find(o => o.id === offerId);
      if (!offer) return;

      state.activeTrip = {
        driver: offer.driver,
        fare: offer.price,
        from: state.activeRequest.from,
        to: state.activeRequest.to
      };

      document.getElementById('negotiation-panel').classList.add('hidden');
      document.getElementById('active-trip-panel').classList.remove('hidden');
      document.getElementById('trip-fare-badge').textContent = `${offer.price.toFixed(1)} د.ل كاش`;
      document.getElementById('trip-status-badge').textContent = 'السائق في طريقه إليك';
      document.getElementById('active-trip-driver').innerHTML = `
        <div>
          <div class="font-extrabold text-sm">${offer.driver.name} <span class="text-amber-400 text-xs">${offer.driver.rating} ★</span></div>
          <div class="text-xs text-slate-300">${offer.driver.car} • ${offer.driver.color}</div>
          <div class="text-xs text-emerald-300 mt-0.5">هاتف: ${offer.driver.phone}</div>
        </div>
        <div class="text-2xl">🚕</div>
      `;

      // Animate moving taxi marker from driver position to pickup then destination
      if (driverMovingMarker) map.removeLayer(driverMovingMarker);
      const carIcon = L.divIcon({
        className: '',
        html: `<div style="background:#f59e0b;color:#0f172a;border:2px solid #0f172a;border-radius:999px;padding:4px 7px;font-size:14px;box-shadow:0 3px 10px rgba(0,0,0,0.4)">🚕</div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17]
      });
      driverMovingMarker = L.marker([offer.driver.lat, offer.driver.lng], { icon: carIcon }).addTo(map);

      state.tripProgress = 10;
      document.getElementById('trip-progress-bar').style.width = '10%';
      if (state.tripAnimTimer) clearInterval(state.tripAnimTimer);

      const startLat = offer.driver.lat, startLng = offer.driver.lng;
      const pLat = state.pickup.lat, pLng = state.pickup.lng;
      const dLat = state.dest.lat, dLng = state.dest.lng;

      state.tripAnimTimer = setInterval(() => {
        state.tripProgress += 5;
        if (state.tripProgress > 100) state.tripProgress = 100;
        document.getElementById('trip-progress-bar').style.width = `${state.tripProgress}%`;

        let curLat, curLng;
        if (state.tripProgress <= 50) {
          const t = state.tripProgress / 50;
          curLat = startLat + (pLat - startLat) * t;
          curLng = startLng + (pLng - startLng) * t;
          document.getElementById('trip-status-badge').textContent = state.tripProgress >= 45 ? 'السائق وصل لنقطة الانطلاق!' : 'السائق في طريقه إليك';
        } else {
          const t = (state.tripProgress - 50) / 50;
          curLat = pLat + (dLat - pLat) * t;
          curLng = pLng + (dLng - pLng) * t;
          document.getElementById('trip-status-badge').textContent = state.tripProgress >= 100 ? 'وصلتم إلى الوجهة!' : 'في الطريق إلى الوجهة';
        }
        if (driverMovingMarker) driverMovingMarker.setLatLng([curLat, curLng]);
        if (state.tripProgress >= 100) clearInterval(state.tripAnimTimer);
      }, 650);

      showToast(`تم تأكيد الرحلة مع ${offer.driver.name}`, 'success');
    }

    function finishActiveTrip() {
      if (!state.activeTrip) return;
      if (state.tripAnimTimer) clearInterval(state.tripAnimTimer);
      if (driverMovingMarker) { map.removeLayer(driverMovingMarker); driverMovingMarker = null; }

      const finishedTrip = state.activeTrip;
      state.driverTripsToday += 1;
      state.driverEarningsToday += finishedTrip.fare;

      document.getElementById('active-trip-panel').classList.add('hidden');
      document.getElementById('rating-modal-sub').innerHTML = `المبلغ المطلوب كاش لـ <strong>${finishedTrip.driver.name}</strong>: <strong class="text-emerald-700">${finishedTrip.fare.toFixed(1)} د.ل</strong>`;
      state.modalRatingValue = 5;
      renderStarPicker('modal-rating-stars', state.modalRatingValue, (v) => { state.modalRatingValue = v; });
      document.getElementById('modal-rating-comment').value = '';
      document.getElementById('rating-modal').classList.remove('hidden');
    }

    // --- Counter Modal ---
    function openCounterModal(role, targetId, title, defaultVal) {
      state.pendingCounterTarget = { role, targetId };
      document.getElementById('counter-modal-title').textContent = title;
      document.getElementById('counter-modal-input').value = Number(defaultVal).toFixed(1);
      document.getElementById('counter-modal').classList.remove('hidden');
    }

    function confirmCounterOffer() {
      const val = parseFloat(document.getElementById('counter-modal-input').value);
      if (isNaN(val) || val <= 0) {
        showToast('أدخل مبلغ صحيح', 'error');
        return;
      }
      const target = state.pendingCounterTarget;
      document.getElementById('counter-modal').classList.add('hidden');
      if (!target) return;

      if (target.role === 'passenger') {
        const offer = state.driverOffers.find(o => o.id === target.targetId);
        if (offer) {
          offer.price = val;
          offer.isCounter = false;
          renderOffersPanel();
          showToast(`تم إرسال عرضك المضاد (${val.toFixed(1)} د.ل) ووافق السائق!`, 'success');
        }
      } else if (target.role === 'driver') {
        const req = state.incomingRequests.find(r => r.id === target.targetId);
        if (req) {
          req.status = 'countered';
          req.driverCounter = val;
          renderDriverDashboard();
          showToast(`تم إرسال عرض مضاد للزبون بمبلغ ${val.toFixed(1)} د.ل`, 'success');
        }
      }
    }

    // --- Driver Dashboard Rendering ---
    function renderDriverDashboard() {
      document.getElementById('drv-trips-count').textContent = state.driverTripsToday;
      document.getElementById('drv-earnings-sum').textContent = `${state.driverEarningsToday.toFixed(0)} د.ل`;
      document.getElementById('drv-card-rating').textContent = `${state.drivers[0].rating} ★`;

      const list = document.getElementById('driver-incoming-list');
      if (!state.driverOnline) {
        list.innerHTML = `<div class="text-center py-10 bg-slate-50 rounded-xl text-slate-500 text-sm font-bold">أنت غير متصل حالياً. اضغط على زر "متصل" لاستقبال الطلبات.</div>`;
        return;
      }

      if (state.incomingRequests.length === 0) {
        list.innerHTML = `<div class="text-center py-10 bg-slate-50 rounded-xl text-slate-500 text-sm">لا توجد طلبات جديدة حالياً.</div>`;
        return;
      }

      list.innerHTML = state.incomingRequests.map(req => {
        let badge = '';
        let actions = '';
        if (req.status === 'pending') {
          badge = `<span class="text-[11px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">طلب جديد</span>`;
          actions = `
            <div class="flex items-center gap-2 mt-2">
              <button data-drv-accept="${req.id}" class="flex-1 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-extrabold text-xs transition">قبول (${req.offer} د.ل)</button>
              <button data-drv-counter="${req.id}" class="flex-1 py-2 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 font-extrabold text-xs transition">عرض مضاد</button>
              <button data-drv-reject="${req.id}" class="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs transition">رفض</button>
            </div>`;
        } else if (req.status === 'accepted') {
          badge = `<span class="text-[11px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">تم القبول</span>`;
        } else if (req.status === 'countered') {
          badge = `<span class="text-[11px] font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">أرسلت عرض مضاد: ${req.driverCounter} د.ل</span>`;
        } else {
          badge = `<span class="text-[11px] font-bold bg-slate-200 text-slate-600 px-2 py-0.5 rounded-full">مرفوض</span>`;
        }

        return `
          <div class="border border-slate-200 rounded-2xl p-4 bg-slate-50/70">
            <div class="flex items-start justify-between gap-2 mb-1">
              <div>
                <div class="font-extrabold text-sm text-slate-900">${req.passenger}</div>
                <div class="text-xs text-slate-600 mt-0.5"><strong>من:</strong> ${req.from} ← <strong>إلى:</strong> ${req.to}</div>
                <div class="text-[11px] text-slate-500 mt-0.5">المسافة: ${req.distanceKm.toFixed(1)} كم • ملاحظة: ${req.note}</div>
              </div>
              <div class="text-left shrink-0">
                ${badge}
                <div class="text-lg font-extrabold text-emerald-700 mt-1">${Number(req.offer).toFixed(1)} د.ل</div>
              </div>
            </div>
            ${actions}
          </div>
        `;
      }).join('');

      list.querySelectorAll('[data-drv-accept]').forEach(btn => {
        btn.addEventListener('click', () => {
          const r = state.incomingRequests.find(x => x.id === btn.dataset.drvAccept);
          if (r) {
            r.status = 'accepted';
            state.driverTripsToday += 1;
            state.driverEarningsToday += Number(r.offer);
            renderDriverDashboard();
            showToast(`تم قبول طلب ${r.passenger} بمبلغ ${r.offer} د.ل كاش`, 'success');
          }
        });
      });
      list.querySelectorAll('[data-drv-reject]').forEach(btn => {
        btn.addEventListener('click', () => {
          const r = state.incomingRequests.find(x => x.id === btn.dataset.drvReject);
          if (r) { r.status = 'rejected'; renderDriverDashboard(); showToast('تم رفض الطلب', 'info'); }
        });
      });
      list.querySelectorAll('[data-drv-counter]').forEach(btn => {
        btn.addEventListener('click', () => {
          const r = state.incomingRequests.find(x => x.id === btn.dataset.drvCounter);
          if (r) openCounterModal('driver', r.id, `عرض مضاد لـ ${r.passenger}`, Number(r.offer) + 2);
        });
      });
    }

    // --- Stars & Reviews ---
    function renderStarPicker(containerId, currentVal, onChange) {
      const box = document.getElementById(containerId);
      box.innerHTML = [1, 2, 3, 4, 5].map(n => `
        <button type="button" data-star="${n}" class="star-btn text-3xl leading-none ${n <= currentVal ? 'text-amber-400' : 'text-slate-300'}">★</button>
      `).join('');
      box.querySelectorAll('[data-star]').forEach(b => {
        b.addEventListener('click', () => {
          const v = parseInt(b.dataset.star, 10);
          onChange(v);
          renderStarPicker(containerId, v, onChange);
        });
      });
    }

    function renderReviews() {
      const avg = state.reviews.length
        ? state.reviews.reduce((s, r) => s + r.rating, 0) / state.reviews.length
        : 0;
      document.getElementById('reviews-avg-num').textContent = avg.toFixed(1);
      document.getElementById('reviews-total-count').textContent = `بناءً على ${state.reviews.length} تقييمات`;
      document.getElementById('reviews-avg-stars').innerHTML = [1, 2, 3, 4, 5].map(n =>
        `<span class="text-2xl ${n <= Math.round(avg) ? 'text-amber-400' : 'text-slate-300'}">★</span>`
      ).join('');

      const sel = document.getElementById('review-driver-select');
      sel.innerHTML = state.drivers.map(d => `<option value="${d.id}">${d.name} (${d.car})</option>`).join('');

      renderStarPicker('manual-rating-stars', state.manualRatingValue, (v) => { state.manualRatingValue = v; });

      document.getElementById('reviews-list').innerHTML = state.reviews.map(r => `
        <div class="border border-slate-200 rounded-2xl p-4 bg-slate-50/60">
          <div class="flex items-center justify-between gap-2 mb-1.5">
            <div>
              <span class="font-extrabold text-sm text-slate-900">${r.author}</span>
              <span class="text-xs text-slate-400 mx-1">قيّم</span>
              <span class="font-bold text-xs text-amber-700">${r.driverName}</span>
            </div>
            <div class="text-amber-400 text-sm font-bold">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</div>
          </div>
          <p class="text-sm text-slate-700 leading-relaxed">${r.comment || 'تقييم بدون تعليق.'}</p>
          <div class="text-[11px] text-slate-400 mt-1.5">${r.date}</div>
        </div>
      `).join('');
    }

    // --- Auth & User Strip ---
    function updateUserStrip() {
      const strip = document.getElementById('user-strip');
      const navLbl = document.getElementById('nav-auth-label');
      if (!state.currentUser) {
        strip.classList.add('hidden');
        navLbl.textContent = 'تسجيل / دخول';
        return;
      }
      strip.classList.remove('hidden');
      document.getElementById('user-strip-name').textContent = state.currentUser.name;
      document.getElementById('user-strip-role').textContent = state.currentUser.role === 'driver' ? 'سائق' : 'زبون';
      document.getElementById('user-strip-sub').textContent = state.currentUser.role === 'driver'
        ? `${state.currentUser.carType} ${state.currentUser.carModel} • ${state.currentUser.carColor} • ${state.currentUser.phone}`
        : `المستخدم: ${state.currentUser.username || state.currentUser.phone}`;
      navLbl.textContent = state.currentUser.name.split(' ')[0];

      if (state.currentUser.role === 'driver') {
        document.getElementById('drv-card-name').textContent = state.currentUser.name;
        document.getElementById('drv-card-car').textContent = `${state.currentUser.carType} ${state.currentUser.carModel} • ${state.currentUser.carColor}`;
        document.getElementById('drv-card-docs').textContent = `مكتملة (${state.currentUser.docsCount || 5}/5 صور)`;
      }
    }

    // --- Event Listeners Setup ---
    document.addEventListener('DOMContentLoaded', () => {
      if (window.lucide) lucide.createIcons();
      initMap();
      startGpsInterval();
      updateUserStrip();

      // Nav tabs
      document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', () => switchView(btn.dataset.view));
      });

      // Rate buttons
      document.querySelectorAll('.rate-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          state.ratePerKm = parseFloat(btn.dataset.rate);
          document.querySelectorAll('.rate-btn').forEach(b => {
            b.classList.remove('border-amber-400', 'bg-amber-50', 'ring-1', 'ring-amber-400');
            b.classList.add('border-slate-200');
          });
          btn.classList.add('border-amber-400', 'bg-amber-50', 'ring-1', 'ring-amber-400');
          btn.classList.remove('border-slate-200');
          updateRouteAndEstimate();
        });
      });

      // Eid selector
      document.getElementById('eid-select').addEventListener('change', (e) => setEidMode(e.target.value));
      document.getElementById('btn-disable-eid').addEventListener('click', () => setEidMode('none'));

      // Landmarks
      document.querySelectorAll('.landmark-btn').forEach(btn => {
        btn.addEventListener('click', () => window.setDestFromLandmark(btn.dataset.landmark));
      });

      // GPS & map pick
      document.getElementById('btn-locate-me').addEventListener('click', () => pollGPS(true));
      document.getElementById('btn-pick-start').addEventListener('click', () => { state.mapPickMode = 'pickup'; updateMapModeUI(); });
      document.getElementById('btn-pick-dest').addEventListener('click', () => { state.mapPickMode = 'dest'; updateMapModeUI(); });
      document.getElementById('btn-cancel-map-pick').addEventListener('click', () => { state.mapPickMode = null; updateMapModeUI(); });

      // Layer switch
      document.getElementById('btn-map-streets').addEventListener('click', () => {
        if (map.hasLayer(satLayer)) map.removeLayer(satLayer);
        if (!map.hasLayer(streetLayer)) map.addLayer(streetLayer);
        document.getElementById('btn-map-streets').className = 'text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-900 text-white transition';
        document.getElementById('btn-map-sat').className = 'text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition';
      });
      document.getElementById('btn-map-sat').addEventListener('click', () => {
        if (map.hasLayer(streetLayer)) map.removeLayer(streetLayer);
        if (!map.hasLayer(satLayer)) map.addLayer(satLayer);
        document.getElementById('btn-map-sat').className = 'text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-900 text-white transition';
        document.getElementById('btn-map-streets').className = 'text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition';
      });

      // Offer +/-
      document.getElementById('btn-offer-minus').addEventListener('click', () => {
        const inp = document.getElementById('offer-price-input');
        inp.value = Math.max(1, (parseFloat(inp.value) || 2) - 0.5).toFixed(1);
      });
      document.getElementById('btn-offer-plus').addEventListener('click', () => {
        const inp = document.getElementById('offer-price-input');
        inp.value = ((parseFloat(inp.value) || 2) + 0.5).toFixed(1);
      });

      // Request Taxi & Trip Actions
      document.getElementById('btn-request-taxi').addEventListener('click', sendTaxiRequest);
      document.getElementById('btn-cancel-request').addEventListener('click', () => {
        state.activeRequest = null;
        document.getElementById('negotiation-panel').classList.add('hidden');
        showToast('تم إلغاء الطلب', 'info');
      });
      document.getElementById('btn-finish-trip').addEventListener('click', finishActiveTrip);
      document.getElementById('btn-abort-trip').addEventListener('click', () => {
        if (state.tripAnimTimer) clearInterval(state.tripAnimTimer);
        if (driverMovingMarker) { map.removeLayer(driverMovingMarker); driverMovingMarker = null; }
        state.activeTrip = null;
        document.getElementById('active-trip-panel').classList.add('hidden');
        showToast('تم إلغاء الرحلة', 'info');
      });

      // Rating Modal
      document.getElementById('btn-submit-trip-rating').addEventListener('click', () => {
        if (state.activeTrip) {
          const comment = document.getElementById('modal-rating-comment').value.trim();
          state.reviews.unshift({
            id: 'r_' + Date.now(),
            driverId: state.activeTrip.driver.id,
            driverName: state.activeTrip.driver.name,
            author: state.currentUser ? state.currentUser.name : 'زبون تاكسيستي',
            rating: state.modalRatingValue,
            comment,
            date: 'الآن'
          });
          saveState();
          state.activeTrip = null;
        }
        document.getElementById('rating-modal').classList.add('hidden');
        showToast('شكراً لتقييمك! رأيك يساعد الكل', 'success');
      });
      document.getElementById('btn-skip-trip-rating').addEventListener('click', () => {
        state.activeTrip = null;
        document.getElementById('rating-modal').classList.add('hidden');
      });

      // Counter Modal
      document.getElementById('btn-confirm-counter').addEventListener('click', confirmCounterOffer);
      document.getElementById('btn-cancel-counter').addEventListener('click', () => {
        document.getElementById('counter-modal').classList.add('hidden');
      });

      // Driver Dashboard controls
      document.getElementById('btn-driver-online').addEventListener('click', () => {
        state.driverOnline = !state.driverOnline;
        const btn = document.getElementById('btn-driver-online');
        if (state.driverOnline) {
          btn.className = 'px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-500 text-slate-950 flex items-center gap-1.5 transition';
          btn.innerHTML = '<span class="w-2 h-2 rounded-full bg-slate-950"></span>متصل (يستقبل)';
        } else {
          btn.className = 'px-3 py-1 rounded-full text-xs font-extrabold bg-slate-700 text-slate-300 flex items-center gap-1.5 transition';
          btn.innerHTML = '<span class="w-2 h-2 rounded-full bg-slate-400"></span>غير متصل';
        }
        renderDriverDashboard();
      });

      document.getElementById('btn-add-mock-req').addEventListener('click', () => {
        const samples = [
          { passenger: 'يوسف المسماري', from: 'مركز طبرق الطبي', to: 'جامعة طبرق', distanceKm: 1.9, offer: 3.5, note: 'عند باب الطوارئ' },
          { passenger: 'هناء الفرجاني', from: 'وسط مدينة طبرق', to: 'ميناء طبرق', distanceKm: 2.3, offer: 4.5, note: 'قرب الإشارة' }
        ];
        const s = samples[Math.floor(Math.random() * samples.length)];
        state.incomingRequests.unshift({ id: 'req_' + Date.now(), ...s, status: 'pending' });
        renderDriverDashboard();
        showToast('وصلك طلب جديد في طبرق!', 'info');
      });

      // Manual Review Submit
      document.getElementById('btn-submit-manual-review').addEventListener('click', () => {
        const dId = document.getElementById('review-driver-select').value;
        const drv = state.drivers.find(d => d.id === dId);
        const comment = document.getElementById('manual-review-comment').value.trim();
        if (!comment) { showToast('اكتب تعليق بسيط قبل الإرسال', 'warn'); return; }
        state.reviews.unshift({
          id: 'r_' + Date.now(),
          driverId: dId,
          driverName: drv ? drv.name : 'سائق تاكسيستي',
          author: state.currentUser ? state.currentUser.name : 'زبون تاكسيستي',
          rating: state.manualRatingValue,
          comment,
          date: 'الآن'
        });
        saveState();
        document.getElementById('manual-review-comment').value = '';
        renderReviews();
        showToast('تم إضافة تقييمك بنجاح!', 'success');
      });

      // Auth Sub-tabs
      const setAuthTab = (tab) => {
        const forms = {
          passenger: 'form-passenger-signup',
          driver: 'form-driver-signup',
          login: 'form-login'
        };
        Object.entries(forms).forEach(([k, id]) => {
          document.getElementById(id).classList.toggle('hidden', k !== tab);
          const btn = document.getElementById(`auth-tab-${k}`);
          if (k === tab) btn.className = 'px-5 py-2 rounded-lg text-sm font-extrabold bg-amber-400 text-slate-950 transition';
          else btn.className = 'px-5 py-2 rounded-lg text-sm font-extrabold text-slate-200 hover:bg-slate-700 transition';
        });
      };
      document.getElementById('auth-tab-passenger').addEventListener('click', () => setAuthTab('passenger'));
      document.getElementById('auth-tab-driver').addEventListener('click', () => setAuthTab('driver'));
      document.getElementById('auth-tab-login').addEventListener('click', () => setAuthTab('login'));

      // File preview handlers (5 driver docs + optional passenger ID)
      document.querySelectorAll('.doc-file-input').forEach(input => {
        input.addEventListener('change', (e) => {
          const file = e.target.files[0];
          if (!file) return;
          const prevId = input.dataset.preview;
          const img = document.getElementById(prevId);
          const wrap = input.closest('.upload-box');
          const reader = new FileReader();
          reader.onload = (ev) => {
            img.src = ev.target.result;
            img.classList.remove('hidden');
            wrap.classList.add('filled');
            const icon = wrap.querySelector('svg');
            if (icon) icon.classList.add('hidden');
            // Update driver docs counter
            const filledCount = Array.from(document.querySelectorAll('.driver-doc-input')).filter(el => el.files && el.files.length > 0).length;
            state.driverDocsCount = filledCount;
            document.getElementById('driver-docs-counter').textContent = `${filledCount} / 5 صور`;
          };
          reader.readAsDataURL(file);
        });
      });

      // Passenger Signup
      document.getElementById('form-passenger-signup').addEventListener('submit', (e) => {
        e.preventDefault();
        const user = {
          role: 'passenger',
          name: document.getElementById('p-name').value.trim(),
          username: document.getElementById('p-username').value.trim(),
          idNum: document.getElementById('p-id-num').value.trim(),
          phone: document.getElementById('p-phone').value.trim(),
          pin: document.getElementById('p-pin').value
        };
        state.accounts.push(user);
        state.currentUser = user;
        saveState();
        updateUserStrip();
        switchView('ride');
        showToast(`أهلاً بيك يا ${user.name}! تم إنشاء حساب الزبون بنجاح`, 'success');
      });

      // Driver Signup
      document.getElementById('form-driver-signup').addEventListener('submit', (e) => {
        e.preventDefault();
        const filledCount = Array.from(document.querySelectorAll('.driver-doc-input')).filter(el => el.files && el.files.length > 0).length;
        if (filledCount < 5) {
          showToast(`يرجى رفع كل الصور المطلوبة (${filledCount} / 5 صور مرفوعة)`, 'warn');
          return;
        }
        const drvUser = {
          role: 'driver',
          name: document.getElementById('d-name').value.trim(),
          phone: document.getElementById('d-phone').value.trim(),
          pin: document.getElementById('d-pin').value,
          carType: document.getElementById('d-car-type').value.trim(),
          carModel: document.getElementById('d-car-model').value.trim(),
          carColor: document.getElementById('d-car-color').value.trim(),
          docsCount: filledCount
        };
        state.accounts.push(drvUser);
        state.currentUser = drvUser;
        saveState();
        updateUserStrip();
        switchView('driver');
        showToast(`مرحباً كابتن ${drvUser.name}! تم تسجيل حساب السائق وأوراقك (5/5)`, 'success');
      });

      // Login
      document.getElementById('form-login').addEventListener('submit', (e) => {
        e.preventDefault();
        const id = document.getElementById('login-id').value.trim();
        const pin = document.getElementById('login-pin').value;
        const found = state.accounts.find(a => (a.phone === id || a.username === id) && a.pin === pin);
        if (found) {
          state.currentUser = found;
          saveState();
          updateUserStrip();
          switchView(found.role === 'driver' ? 'driver' : 'ride');
          showToast(`أهلاً بعودتك، ${found.name}!`, 'success');
        } else {
          showToast('البيانات غير مطابقة. تقدر تسجّل حساب جديد أو تستخدم الدخول التجريبي', 'error');
        }
      });

      // Demo Logins
      document.getElementById('btn-demo-passenger').addEventListener('click', () => {
        state.currentUser = { role: 'passenger', name: 'أحمد الطبرقي', username: 'ahmed_ly', phone: '0915550001' };
        saveState();
        updateUserStrip();
        switchView('ride');
        showToast('دخلت بحساب زبون تجريبي', 'success');
      });
      document.getElementById('btn-demo-driver').addEventListener('click', () => {
        state.currentUser = { role: 'driver', name: 'سالم الفيتوري', phone: '0925551234', carType: 'تويوتا', carModel: 'كورولا 2018', carColor: 'أبيض', docsCount: 5 };
        saveState();
        updateUserStrip();
        switchView('driver');
        showToast('دخلت بحساب سائق تجريبي', 'success');
      });

      document.getElementById('btn-logout').addEventListener('click', () => {
        state.currentUser = null;
        saveState();
        updateUserStrip();
        showToast('تم تسجيل الخروج', 'info');
      });
    });
