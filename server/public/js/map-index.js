// Listings index: filter drawer + a lazily-loaded, clustered map that fetches only the
// markers inside the visible area (GET /api/listings/map?bbox=…) as the user pans/zooms.
(function () {
    "use strict";

    var filterBtn = document.querySelector("[data-filter-toggle]");
    var filters = document.getElementById("filters");
    if (filterBtn && filters) {
        filterBtn.setAttribute("aria-expanded", String(!filters.hidden));
        filterBtn.addEventListener("click", function () {
            filters.hidden = !filters.hidden;
            filterBtn.setAttribute("aria-expanded", String(!filters.hidden));
            if (!filters.hidden) { var first = filters.querySelector("input,select"); if (first) first.focus(); }
        });
    }

    var mapBtn = document.querySelector("[data-map-toggle]");
    var wrap = document.querySelector("[data-map-wrap]");
    if (!mapBtn || !wrap) return;
    var statusEl = wrap.querySelector("[data-map-status]");
    var map = null, cluster = null, controller = null, timer = null, userMoved = false, loading = false;
    var baseQuery = mapBtn.getAttribute("data-map-query") || "";

    function popupFor(m) {
        var a = document.createElement("a");
        a.className = "map-pop";
        a.href = "/listings/" + encodeURIComponent(m.id);
        if (m.image) { var img = document.createElement("img"); img.src = m.image; img.alt = ""; img.width = 180; img.height = 100; a.appendChild(img); }
        var t = document.createElement("strong"); t.textContent = m.title; a.appendChild(t);
        var s = document.createElement("span");
        s.textContent = m.location + " · " + m.price + " / night" + (m.rating ? " · ★ " + m.rating.toFixed(1) : "");
        a.appendChild(s);
        return a;
    }

    function setStatus(text) { if (statusEl) statusEl.textContent = text; }

    function fetchMarkers(useBounds) {
        if (controller) controller.abort();
        controller = new AbortController();
        var params = new URLSearchParams(baseQuery);
        if (useBounds) {
            var b = map.getBounds();
            params.set("bbox", [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map(function (n) { return n.toFixed(5); }).join(","));
        }
        setStatus("Loading stays…");
        return fetch("/api/listings/map?" + params.toString(), { signal: controller.signal, headers: { Accept: "application/json" }, credentials: "same-origin" })
            .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
            .then(function (data) {
                cluster.clearLayers();
                var pts = [];
                data.markers.forEach(function (m) {
                    var ll = [m.coords[1], m.coords[0]];
                    pts.push(ll);
                    cluster.addLayer(L.marker(ll, { icon: Wanderlust.pinIcon(), title: m.title, alt: m.title }).bindPopup(popupFor(m)));
                });
                setStatus(data.markers.length + " stay" + (data.markers.length === 1 ? "" : "s") + (useBounds ? " in this area" : " on the map") + (data.truncated ? " (zoom in to see more)" : "") + ".");
                return pts;
            })
            .catch(function (e) { if (e.name !== "AbortError") setStatus("Couldn't load the map data. Please try again."); return null; });
    }

    function initMap() {
        loading = true;
        setStatus("Loading map…");
        Wanderlust.loadLeaflet(true).then(function () {
            map = L.map("map", { scrollWheelZoom: false }).setView([20, 0], 2);
            Wanderlust.tileLayer().addTo(map);
            cluster = L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 50 });
            map.addLayer(cluster);
            // Re-query the visible area after the visitor pans/zooms (ignore our own initial fitBounds).
            map.on("moveend", function () {
                if (!userMoved) return;
                clearTimeout(timer);
                timer = setTimeout(function () { fetchMarkers(true); }, 350);
            });
            return fetchMarkers(false).then(function (pts) {
                if (pts && pts.length) {
                    map.once("moveend", function () { setTimeout(function () { userMoved = true; }, 0); });
                    map.fitBounds(pts, { padding: [40, 40], maxZoom: 10 });
                    setTimeout(function () { userMoved = true; }, 1500); // in case fitBounds didn't actually move the map
                } else {
                    userMoved = true;
                }
            });
        }).catch(function () { setStatus("The map couldn't be loaded. Use the list below instead."); }).then(function () { loading = false; });
    }

    mapBtn.addEventListener("click", function () {
        var show = wrap.hidden;
        wrap.hidden = !show;
        mapBtn.setAttribute("aria-pressed", String(show));
        mapBtn.querySelector("span").textContent = show ? "Hide map" : "Map";
        if (show) {
            if (!map && !loading) initMap(); else if (map) map.invalidateSize();
            wrap.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
    });
})();
