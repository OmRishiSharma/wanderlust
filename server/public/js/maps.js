// Shared map helpers. Leaflet (JS + CSS), the cluster plugin and map tiles are NOT loaded
// with the page: they're fetched the first time a map is actually opened.
(function () {
    "use strict";
    var W = (window.Wanderlust = window.Wanderlust || {});
    var cache = {};

    function css(href) {
        if (cache[href]) return cache[href];
        cache[href] = new Promise(function (resolve, reject) {
            var l = document.createElement("link");
            l.rel = "stylesheet";
            l.href = href;
            l.onload = resolve;
            l.onerror = reject;
            document.head.appendChild(l);
        });
        return cache[href];
    }
    function js(src) {
        if (cache[src]) return cache[src];
        cache[src] = new Promise(function (resolve, reject) {
            var s = document.createElement("script");
            s.src = src;
            s.async = true;
            s.onload = resolve;
            s.onerror = reject;
            document.head.appendChild(s);
        });
        return cache[src];
    }

    // W.loadLeaflet() -> Promise; W.loadLeaflet(true) also loads marker clustering.
    W.loadLeaflet = function (withCluster) {
        var base = css("/vendor/leaflet/leaflet.css?v=1.9.4").then(function () { return js("/vendor/leaflet/leaflet.js?v=1.9.4"); });
        if (!withCluster) return base;
        return base.then(function () {
            return Promise.all([
                css("/vendor/markercluster/MarkerCluster.Default.css?v=2.0.0"),
                js("/vendor/markercluster/leaflet.markercluster-global.js?v=2.0.0")
            ]);
        });
    };

    W.tileLayer = function () {
        return L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
            maxZoom: 18,
            attribution: 'Tiles &copy; <a href="https://www.esri.com/" target="_blank" rel="noopener">Esri</a> &mdash; Esri, DeLorme, NAVTEQ, TomTom, Intermap, iPC, USGS, FAO, NPS, NRCAN, GeoBase, Kadaster NL, Ordnance Survey, Esri Japan, METI, Esri China (Hong Kong), and the GIS User Community'
        });
    };

    // Branded Wanderlust marker pin
    W.pinIcon = function () {
        return L.divIcon({
            className: "wander-pin",
            html: '<div class="pin-inner"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg></div>',
            iconSize: [36, 36],
            iconAnchor: [18, 36],
            popupAnchor: [0, -36]
        });
    };
})();
