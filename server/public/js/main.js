// Site-wide progressive enhancements. Every feature works without this file
// (forms post normally, links navigate); JS only makes things nicer.
(function () {
    "use strict";
    var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
    var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };
    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    /* ---- Theme toggle ---------------------------------------------------- */
    var themeBtn = $("[data-theme-toggle]");
    if (themeBtn) {
        themeBtn.addEventListener("click", function () {
            var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
            document.documentElement.setAttribute("data-theme", next);
            try { localStorage.setItem("theme", next); } catch (e) { /* ignore */ }
        });
    }

    /* ---- Navbar: mobile menu ---------------------------------------------- */
    var toggle = $("[data-nav-toggle]");
    var menu = $("#nav-menu");
    if (toggle && menu) {
        var setOpen = function (open) {
            menu.classList.toggle("is-open", open);
            toggle.setAttribute("aria-expanded", String(open));
            toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
        };
        toggle.addEventListener("click", function () { setOpen(!menu.classList.contains("is-open")); });
        document.addEventListener("keydown", function (e) { if (e.key === "Escape") setOpen(false); });
        menu.addEventListener("click", function (e) { if (e.target.closest("a")) setOpen(false); });
    }
    // close the account dropdown when clicking elsewhere
    document.addEventListener("click", function (e) {
        $$("details.user-menu[open]").forEach(function (d) { if (!d.contains(e.target)) d.removeAttribute("open"); });
    });

    /* ---- Password fields: an eye button to see what was typed -------------- */
    $$('input[type="password"]').forEach(function (input) {
        var box = document.createElement("div");
        var eye = document.createElement("button");
        var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        box.className = "pw";
        eye.type = "button";
        eye.className = "pw-eye";
        svg.setAttribute("class", "icon");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("aria-hidden", "true");
        svg.appendChild(path);
        eye.appendChild(svg);
        function show(visible) {
            input.type = visible ? "text" : "password";
            eye.setAttribute("aria-label", visible ? "Hide password" : "Show password");
            eye.title = eye.getAttribute("aria-label");
            path.setAttribute("d", visible ? "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 4l16 16" : "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z");
        }
        show(false);
        eye.addEventListener("click", function () { show(input.type === "password"); });
        var focused = document.activeElement === input;
        input.parentNode.insertBefore(box, input);
        box.appendChild(input);
        box.appendChild(eye);
        if (focused) input.focus();
    });

    /* ---- Toasts ------------------------------------------------------------- */
    function dismiss(toast) {
        if (!toast || toast.classList.contains("is-leaving")) return;
        toast.classList.add("is-leaving");
        setTimeout(function () { toast.remove(); }, 280);
    }
    $$(".toast").forEach(function (t) {
        setTimeout(function () { dismiss(t); }, t.classList.contains("toast-error") ? 7000 : 4500);
    });
    document.addEventListener("click", function (e) {
        var close = e.target.closest(".toast-close");
        if (close) dismiss(close.closest(".toast"));
    });
    window.showToast = function (message, type) {
        var box = $(".toasts");
        if (!box) return;
        var el = document.createElement("div");
        el.className = "toast toast-" + (type || "success");
        el.setAttribute("role", type === "error" ? "alert" : "status");
        var span = document.createElement("span");
        span.textContent = message;
        el.appendChild(span);
        box.appendChild(el);
        setTimeout(function () { dismiss(el); }, 4500);
    };

    /* ---- Broken images fall back to a placeholder (replaces inline onerror, which the CSP forbids) ---- */
    var FALLBACK = "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=800&q=60";
    function useFallback(img) {
        if (img.dataset.failed) return;
        img.dataset.failed = "1";
        img.removeAttribute("srcset");
        img.src = FALLBACK;
    }
    document.addEventListener("error", function (e) {
        if (e.target && e.target.tagName === "IMG" && e.target.hasAttribute("data-fallback")) useFallback(e.target);
    }, true);
    $$("img[data-fallback]").forEach(function (img) { if (img.complete && img.naturalWidth === 0) useFallback(img); });

    /* ---- Images: shimmer until loaded, graceful fallback on error ------------ */
    function markImage(img) {
        var holder = img.closest(".skeleton");
        if (!holder) return;
        var done = function () { holder.classList.add("is-loaded"); };
        var fail = function () { holder.classList.add("is-failed"); };
        if (img.complete) { img.naturalWidth > 0 ? done() : fail(); return; }
        img.addEventListener("load", done, { once: true });
        img.addEventListener("error", fail, { once: true });
    }
    $$(".skeleton img").forEach(markImage);

    /* ---- Scroll-reveal -------------------------------------------------------- */
    var revealEls = $$(".reveal");
    if (revealEls.length && "IntersectionObserver" in window && !reduceMotion) {
        // No layout reads in a loop (that forced a reflow per element). The observer's first callback tells us,
        // in one batch, which blocks are already on screen (left alone: never hidden) and which are below the
        // fold (marked pending, then animated in when they scroll into view).
        var io = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                var el = entry.target;
                if (entry.isIntersecting) {
                    if (el.classList.contains("is-pending")) {
                        el.classList.remove("is-pending");
                        el.classList.add("is-visible");
                    }
                    io.unobserve(el);
                } else if (!el.classList.contains("is-pending")) {
                    el.classList.add("is-pending");
                }
            });
        }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
        revealEls.forEach(function (el) { io.observe(el); });
    }

    /* ---- Count-up numbers ---------------------------------------------------- */
    $$("[data-count]").forEach(function (el) {
        var target = parseInt(el.getAttribute("data-count"), 10);
        if (!target || reduceMotion) return;
        var start = null;
        var duration = 1100;
        function step(ts) {
            if (start === null) start = ts;
            var p = Math.min((ts - start) / duration, 1);
            el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))).toLocaleString();
            if (p < 1) requestAnimationFrame(step);
        }
        el.textContent = "0";
        requestAnimationFrame(step);
    });

    /* ---- Forms: validation, loading state, image preview ----------------------- */
    $$("form[data-validate]").forEach(function (form) {
        form.addEventListener("submit", function (e) {
            if (!form.checkValidity()) {
                e.preventDefault();
                form.classList.add("was-validated");
                var bad = form.querySelector(":invalid");
                if (bad) bad.focus({ preventScroll: false });
            }
        });
    });
    document.addEventListener("submit", function (e) {
        if (e.defaultPrevented) return;
        var btn = e.target.querySelector("button[data-loading-text]");
        if (!btn) return;
        // let the browser start the submission first, then show the spinner
        setTimeout(function () {
            btn.classList.add("is-loading");
            btn.dataset.label = btn.textContent;
            btn.textContent = btn.dataset.loadingText;
        }, 0);
    });
    // back/forward cache: restore buttons
    window.addEventListener("pageshow", function (e) {
        if (!e.persisted) return;
        $$("button.is-loading").forEach(function (b) { b.classList.remove("is-loading"); if (b.dataset.label) b.textContent = b.dataset.label; });
    });

    // Multi-photo picker with thumbnails and size/count/type checks (the server re-checks everything).
    $$("[data-upload]").forEach(function (box) {
        var input = $("[data-upload-input]", box);
        var preview = $("[data-upload-preview]", box);
        var nameEl = $("[data-upload-name]", box);
        var max = parseInt(box.getAttribute("data-max"), 10) || 10;
        var existing = parseInt(box.getAttribute("data-existing"), 10) || 0;
        if (!input) return;
        input.addEventListener("change", function () {
            var files = Array.prototype.slice.call(input.files || []);
            var problem = "";
            if (existing + files.length > max) problem = "You can have at most " + max + " photos in total.";
            files.forEach(function (f) {
                if (!problem && f.size > 5 * 1024 * 1024) problem = f.name + " is larger than 5 MB.";
                if (!problem && !/^image\/(jpeg|png|webp|gif)$/.test(f.type)) problem = f.name + " is not a JPG, PNG, WebP or GIF image.";
            });
            preview.textContent = "";
            if (problem) {
                input.value = "";
                if (nameEl) nameEl.textContent = problem;
                return;
            }
            files.forEach(function (f) {
                var img = document.createElement("img");
                img.alt = "Selected photo: " + f.name;
                img.src = URL.createObjectURL(f);
                img.width = 120;
                img.height = 90;
                preview.appendChild(img);
            });
            if (nameEl) nameEl.textContent = files.length ? files.length + " new photo" + (files.length > 1 ? "s" : "") + " selected" : "JPG, PNG, WebP or GIF, up to 5 MB each.";
        });
    });

    $$("[data-avatar-input]").forEach(function (input) {
        input.addEventListener("change", function () {
            var f = input.files && input.files[0];
            var label = $("[data-avatar-name]");
            if (!f) return;
            if (f.size > 5 * 1024 * 1024) { input.value = ""; if (label) label.textContent = "That file is larger than 5 MB."; return; }
            if (label) label.textContent = f.name;
        });
    });

    /* ---- Date ranges + price ranges (search forms) ---------------------------------------------- */
    $$("[data-range-form]").forEach(function (form) {
        var inEl = $("[data-checkin]", form);
        var outEl = $("[data-checkout]", form);
        if (inEl && outEl) {
            var addDay = function (iso) { var d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
            var sync = function () {
                if (inEl.value) { outEl.min = addDay(inEl.value); if (outEl.value && outEl.value <= inEl.value) outEl.value = ""; }
            };
            inEl.addEventListener("change", sync);
            sync();
            form.addEventListener("submit", function () {
                // dates only work as a pair: leave a lonely one out so the URL stays clean
                var pair = inEl.value && outEl.value;
                inEl.disabled = !pair;
                outEl.disabled = !pair;
            });
        }
        var minEl = $("[data-min-price]", form);
        var maxEl = $("[data-max-price]", form);
        var err = $("[data-price-error]", form);
        if (minEl && maxEl) {
            form.addEventListener("submit", function (e) {
                var lo = minEl.value === "" ? null : Number(minEl.value);
                var hi = maxEl.value === "" ? null : Number(maxEl.value);
                var showErr = function (m) { if (err) { err.textContent = m; err.style.display = "block"; } };
                if ((lo !== null && (!isFinite(lo) || lo < 0)) || (hi !== null && (!isFinite(hi) || hi < 0))) {
                    e.preventDefault();
                    showErr("Prices must be zero or more.");
                    (lo !== null && lo < 0 ? minEl : maxEl).focus();
                    return;
                }
                if (lo !== null && hi !== null && lo > hi) { // swap instead of returning an empty page
                    minEl.value = String(hi);
                    maxEl.value = String(lo);
                    showErr("We swapped your minimum and maximum price.");
                }
            });
        }
    });

    /* ---- Confirm dialog for destructive forms ----------------------------------- */
    var dialog = $("#confirm-dialog");
    document.addEventListener("submit", function (e) {
        var form = e.target;
        var message = form.getAttribute && form.getAttribute("data-confirm");
        if (!message || form.dataset.confirmed) return;
        if (!dialog || typeof dialog.showModal !== "function") {
            if (!window.confirm(message)) e.preventDefault();
            return;
        }
        e.preventDefault();
        $("#confirm-text").textContent = message;
        dialog.returnValue = "";
        dialog.showModal();
        dialog.addEventListener("close", function onClose() {
            if (dialog.returnValue === "ok") { form.dataset.confirmed = "1"; form.submit(); }
        }, { once: true });
    }, true);

    /* ---- Favourites (AJAX, falls back to normal form post) ------------------------- */
    document.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-fav]");
        if (!btn) return;
        var form = btn.closest("form");
        if (!form || !window.fetch) return;
        e.preventDefault();
        var meta = $('meta[name="csrf-token"]');
        btn.disabled = true;
        fetch(form.action, {
            method: "POST",
            headers: { Accept: "application/json", "X-CSRF-Token": meta ? meta.content : "" },
            credentials: "same-origin"
        }).then(function (res) {
            // not logged in: the server redirected to the login page, so follow it instead of treating it as an error
            if (res.redirected && new URL(res.url).pathname === "/login") { window.location.href = res.url; return null; }
            if (!res.ok) throw new Error("failed");
            return res.json();
        }).then(function (data) {
            if (!data) return;
            btn.classList.toggle("is-on", data.saved);
            btn.setAttribute("aria-pressed", String(data.saved));
            btn.classList.remove("is-pop"); void btn.offsetWidth; btn.classList.add("is-pop");
            var label = $("[data-fav-label]", btn);
            if (label) label.textContent = data.saved ? "Saved" : "Save";
            else btn.setAttribute("aria-label", data.saved ? "Remove from favourites" : "Save to favourites");
            window.showToast(data.saved ? "Saved to your favourites" : "Removed from favourites");
        }).catch(function () {
            form.submit(); // fall back to a full page request
        }).then(function () { btn.disabled = false; });
    });
})();
