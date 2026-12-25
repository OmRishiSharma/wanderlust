// Listing gallery: mobile swipe carousel counter + fullscreen lightbox (native <dialog>, so
// Esc closes it and focus is trapped). Arrow keys move between photos.
(function () {
    "use strict";
    var gallery = document.querySelector("[data-gallery]");
    var dialog = document.querySelector("[data-lightbox]");
    if (!gallery) return;

    var items = Array.prototype.slice.call(gallery.querySelectorAll("[data-gallery-open]")).filter(function (el) { return el.hasAttribute("data-full"); });
    var track = gallery.querySelector(".gallery-track");
    var counter = gallery.querySelector("[data-gallery-counter]");

    // "2 / 6" counter that follows the swipe position on small screens
    if (track && counter && items.length > 1) {
        track.addEventListener("scroll", function () {
            var cell = track.querySelector(".gallery-cell");
            if (!cell) return;
            var i = Math.round(track.scrollLeft / cell.getBoundingClientRect().width);
            counter.textContent = Math.min(i + 1, items.length) + " / " + items.length;
        }, { passive: true });
    }

    if (!dialog || typeof dialog.showModal !== "function") return;
    var img = dialog.querySelector("[data-lightbox-img]");
    var count = dialog.querySelector("[data-lightbox-count]");
    var current = 0;
    var opener = null;

    function show(i) {
        current = (i + items.length) % items.length;
        var src = items[current].getAttribute("data-full");
        var alt = (items[current].querySelector("img") || {}).alt || "";
        img.removeAttribute("src");
        img.alt = alt;
        img.src = src;
        count.textContent = "Photo " + (current + 1) + " of " + items.length;
    }
    function open(i, from) {
        opener = from;
        show(i);
        if (!dialog.open) dialog.showModal();
    }

    gallery.addEventListener("click", function (e) {
        var trigger = e.target.closest("[data-gallery-open]");
        if (!trigger) return;
        e.preventDefault(); // without JS the link just opens the full-size image
        open(parseInt(trigger.getAttribute("data-gallery-open"), 10) || 0, trigger);
    });

    dialog.querySelector("[data-lightbox-prev]").addEventListener("click", function () { show(current - 1); });
    dialog.querySelector("[data-lightbox-next]").addEventListener("click", function () { show(current + 1); });
    dialog.querySelector("[data-lightbox-close]").addEventListener("click", function () { dialog.close(); });
    dialog.addEventListener("keydown", function (e) {
        if (e.key === "ArrowLeft") { e.preventDefault(); show(current - 1); }
        else if (e.key === "ArrowRight") { e.preventDefault(); show(current + 1); }
    });
    // click on the dark backdrop closes it
    dialog.addEventListener("click", function (e) { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener("close", function () { if (opener && opener.focus) opener.focus(); });

    // swipe inside the lightbox
    var x0 = null;
    dialog.addEventListener("touchstart", function (e) { x0 = e.changedTouches[0].clientX; }, { passive: true });
    dialog.addEventListener("touchend", function (e) {
        if (x0 === null) return;
        var dx = e.changedTouches[0].clientX - x0;
        if (Math.abs(dx) > 50) show(current + (dx < 0 ? 1 : -1));
        x0 = null;
    }, { passive: true });
})();
