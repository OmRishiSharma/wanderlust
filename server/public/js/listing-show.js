// Listing detail page: lazily-loaded location map + live availability / price in the booking card.
(function () {
    "use strict";

    /* ---- Map (Leaflet is only downloaded the first time the panel is opened) ------------------ */
    var mapEl = document.getElementById("map");
    var mapDetails = document.querySelector("[data-map-details]");
    var mapStarted = false;

    function startMap() {
        if (mapStarted || !mapEl) return;
        var lat = parseFloat(mapEl.dataset.lat);
        var lng = parseFloat(mapEl.dataset.lng);
        if (!isFinite(lat) || !isFinite(lng)) return;
        mapStarted = true;
        Wanderlust.loadLeaflet().then(function () {
            var map = L.map(mapEl, { scrollWheelZoom: false }).setView([lat, lng], 13);
            Wanderlust.tileLayer().addTo(map);

            var marker = L.marker([lat, lng], { icon: Wanderlust.pinIcon(), title: mapEl.dataset.title, alt: mapEl.dataset.title }).addTo(map);
            var pop = document.createElement("div");
            pop.className = "map-show-pop";
            var strong = document.createElement("strong");
            strong.textContent = mapEl.dataset.title || "Exact location";
            var span = document.createElement("span");
            span.textContent = "Provided after booking";
            pop.appendChild(strong);
            pop.appendChild(span);
            marker.bindPopup(pop);

            // Neighbourhood area circle for visual context (the exact address is not shown)
            L.circle([lat, lng], { color: "#fe424d", fillColor: "#fe424d", fillOpacity: 0.12, weight: 1.5, radius: 800 }).addTo(map);
            setTimeout(function () { map.invalidateSize(); map.setView([lat, lng], 13); }, 60);
        }).catch(function () {
            mapStarted = false;
            mapEl.textContent = "The map couldn't be loaded. The location is described in the text above.";
        });
    }
    if (mapDetails) {
        mapDetails.addEventListener("toggle", function () { if (mapDetails.open) startMap(); });
        if (mapDetails.open) startMap();
    }

    /* ---- Booking widget ------------------------------------------------------------------------- */
    var card = document.querySelector("[data-booking]");
    var dataEl = document.getElementById("booked-data");
    if (!card) return;
    var checkIn = card.querySelector("[data-checkin]");
    var checkOut = card.querySelector("[data-checkout]");
    if (!checkIn || !checkOut) return; // anonymous visitor or the host

    var price = Number(card.dataset.price) || 0; // already converted to the visitor's currency
    var MAX_NIGHTS = 30;
    var booked = [];
    try { booked = JSON.parse(dataEl.textContent); } catch (e) { /* ignore */ }

    var msg = card.querySelector("[data-booking-msg]");
    var totalBox = card.querySelector("[data-booking-total]");
    var submit = card.querySelector("[data-booking-submit]");
    var fmtCurrency = function (n) {
        try {
            return new Intl.NumberFormat(card.dataset.locale || "en-IN", { style: "currency", currency: card.dataset.currency || "INR", maximumFractionDigits: 0 }).format(n);
        } catch (e) {
            return String(Math.round(n));
        }
    };

    var toUTC = function (iso) {
        var p = iso.split("-");
        return Date.UTC(+p[0], +p[1] - 1, +p[2]);
    };
    var addDay = function (iso) {
        var d = new Date(toUTC(iso) + 86400000);
        return d.toISOString().slice(0, 10);
    };

    // Same half-open overlap rule as the server (utils/booking.js):
    // two stays clash iff each starts before the other ends.
    function conflicts(inIso, outIso) {
        return booked.some(function (b) { return inIso < b.checkOut && outIso > b.checkIn; });
    }

    function update() {
        var a = checkIn.value, b = checkOut.value;
        if (a) checkOut.min = addDay(a);
        if (a && b && b <= a) { checkOut.value = ""; b = ""; }

        msg.textContent = "";
        totalBox.hidden = true;
        submit.disabled = false;
        if (!a || !b) return;

        var nights = Math.round((toUTC(b) - toUTC(a)) / 86400000);
        if (nights > MAX_NIGHTS) { msg.textContent = "Stays are limited to " + MAX_NIGHTS + " nights."; submit.disabled = true; return; }
        if (conflicts(a, b)) { msg.textContent = "Those dates are already booked. Try different dates."; submit.disabled = true; return; }

        card.querySelector("[data-nights]").textContent = fmtCurrency(price) + " × " + nights + " night" + (nights > 1 ? "s" : "");
        card.querySelector("[data-subtotal]").textContent = fmtCurrency(price * nights);
        card.querySelector("[data-total]").textContent = fmtCurrency(price * nights);
        totalBox.hidden = false;
    }

    checkIn.addEventListener("change", update);
    checkOut.addEventListener("change", update);
    update(); // dates carried over from the search page are already filled in

    /* ---- Manual guest input & stepper ----------------------------------------------------------- */
    var guestInput = card.querySelector("[data-guest-input]");
    var decBtn = card.querySelector("[data-guest-dec]");
    var incBtn = card.querySelector("[data-guest-inc]");
    var maxGuests = parseInt(card.dataset.maxGuests, 10) || 10;

    if (guestInput && decBtn && incBtn) {
        var syncGuests = function () {
            var val = parseInt(guestInput.value, 10);
            if (isNaN(val) || val < 1) val = 1;
            if (val > maxGuests) val = maxGuests;
            guestInput.value = val;
            decBtn.disabled = val <= 1;
            incBtn.disabled = val >= maxGuests;
        };

        decBtn.addEventListener("click", function () {
            var current = parseInt(guestInput.value, 10) || 1;
            if (current > 1) { guestInput.value = current - 1; syncGuests(); }
        });
        incBtn.addEventListener("click", function () {
            var current = parseInt(guestInput.value, 10) || 1;
            if (current < maxGuests) { guestInput.value = current + 1; syncGuests(); }
        });
        guestInput.addEventListener("input", function () {
            var val = parseInt(guestInput.value, 10);
            if (!isNaN(val)) {
                if (val > maxGuests) guestInput.value = maxGuests;
                decBtn.disabled = val <= 1;
                incBtn.disabled = val >= maxGuests;
            }
        });
        guestInput.addEventListener("blur", syncGuests);
        syncGuests();
    }

    card.querySelector("form").addEventListener("submit", function (e) {
        if (!checkIn.value || !checkOut.value) {
            e.preventDefault();
            msg.textContent = "Please choose your check-in and check-out dates.";
            (checkIn.value ? checkOut : checkIn).focus();
        }
    });
})();
