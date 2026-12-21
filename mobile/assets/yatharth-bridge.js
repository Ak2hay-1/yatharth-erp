/*
 * Yatharth ERP app bridge.
 *
 * The Flutter app injects this script into pages of the live ERP only
 * (https://erp.yatharthafoods.in). It fills the gaps a phone web view has
 * compared with a desktop browser:
 *   - window.print() opens the phone's print dialog (invoices, challans, labels).
 *   - File links under /api/ (reports, documents, attachments, RCA packs)
 *     are saved to the phone and opened in the share sheet, so they can be
 *     kept in Downloads/Files or sent on WhatsApp or mail.
 *   - Links that would open a new tab stay inside the app.
 * Sign-in stays with the ERP's own login page and cookies; this script never
 * reads or stores passwords.
 */
(function () {
  "use strict";

  var ERP_HOST = "erp.yatharthafoods.in";
  if (window.__yatharthBridge) return;
  if (location.protocol !== "https:" || location.host !== ERP_HOST) return;
  window.__yatharthBridge = true;

  function send(message) {
    try {
      if (window.YatharthNative && typeof window.YatharthNative.postMessage === "function") {
        window.YatharthNative.postMessage(JSON.stringify(message));
        return true;
      }
    } catch (e) {
      /* fall through */
    }
    return false;
  }

  function markApp() {
    var root = document.documentElement;
    if (root && root.classList) root.classList.add("yatharth-app");
  }
  markApp();
  document.addEventListener("DOMContentLoaded", markApp);

  // ---- Print -------------------------------------------------------------
  var browserPrint = window.print ? window.print.bind(window) : null;
  window.print = function () {
    if (!send({ type: "print", title: document.title || "Yatharth ERP" }) && browserPrint) {
      browserPrint();
    }
  };

  // ---- Toast for download progress --------------------------------------
  var toastEl = null;
  var toastTimer = null;
  function toast(text, keep) {
    if (!document.body) return;
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.setAttribute("role", "status");
      toastEl.style.cssText =
        "position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom));" +
        "transform:translateX(-50%);z-index:2147483647;max-width:86vw;" +
        "background:#23262c;color:#fff;font:500 14px/1.35 system-ui,-apple-system,sans-serif;" +
        "padding:12px 18px;border-radius:999px;box-shadow:0 8px 24px rgba(0,0,0,.18);" +
        "transition:opacity .2s;pointer-events:none;text-align:center";
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = text;
    toastEl.style.opacity = "1";
    clearTimeout(toastTimer);
    if (!keep) {
      toastTimer = setTimeout(function () {
        if (toastEl) toastEl.style.opacity = "0";
      }, 2600);
    }
  }

  // ---- Downloads ---------------------------------------------------------
  function fileNameFrom(response, url, anchor) {
    var cd = response.headers.get("Content-Disposition") || "";
    var star = /filename\*=(?:UTF-8'')?([^;]+)/i.exec(cd);
    if (star) {
      try {
        return decodeURIComponent(star[1].replace(/["']/g, "").trim());
      } catch (e) {
        /* ignore */
      }
    }
    var plain = /filename="?([^";]+)"?/i.exec(cd);
    if (plain) return plain[1].trim();
    var attr = anchor && anchor.getAttribute("download");
    if (attr) return attr;
    var last = url.pathname.split("/").filter(Boolean).pop() || "file";
    return last;
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var s = String(reader.result || "");
        resolve(s.slice(s.indexOf(",") + 1));
      };
      reader.onerror = function () {
        reject(reader.error);
      };
      reader.readAsDataURL(blob);
    });
  }

  var busy = false;
  function download(url, anchor) {
    if (busy) return;
    busy = true;
    toast("Preparing file…", true);
    fetch(url.href, { credentials: "include", redirect: "follow" })
      .then(function (response) {
        var type = (response.headers.get("Content-Type") || "").toLowerCase();
        if (response.redirected && type.indexOf("text/html") === 0) {
          // Signed out: let the ERP show its login page.
          location.assign(response.url);
          return null;
        }
        if (!response.ok) throw new Error("The ERP answered " + response.status);
        var name = fileNameFrom(response, url, anchor);
        return response.blob().then(function (blob) {
          return blobToBase64(blob).then(function (data) {
            var mime = blob.type || type.split(";")[0] || "application/octet-stream";
            if (!send({ type: "saveFile", name: name, mime: mime, data: data })) {
              location.assign(url.href);
              return;
            }
            toast("Saved " + name);
          });
        });
      })
      .catch(function (err) {
        toast("Could not get the file. " + (err && err.message ? err.message : "Check your connection."));
      })
      .then(function () {
        busy = false;
      });
  }

  function isFileLink(anchor, url) {
    if (url.host !== ERP_HOST) return false;
    if (anchor.hasAttribute("download")) return true;
    return url.pathname.indexOf("/api/") === 0 && url.pathname.indexOf("/api/auth") !== 0;
  }

  document.addEventListener(
    "click",
    function (event) {
      if (event.defaultPrevented || event.button !== 0) return;
      var el = event.target;
      while (el && el.nodeName !== "A") el = el.parentElement;
      if (!el || !el.href) return;
      var url;
      try {
        url = new URL(el.href, location.href);
      } catch (e) {
        return;
      }
      if (url.protocol === "blob:" || url.protocol === "data:") {
        if (el.hasAttribute("download")) {
          event.preventDefault();
          download(url, el);
        }
        return;
      }
      if (isFileLink(el, url)) {
        event.preventDefault();
        event.stopPropagation();
        download(url, el);
        return;
      }
      var target = (el.getAttribute("target") || "").toLowerCase();
      if (target === "_blank" || target === "_new") {
        event.preventDefault();
        if (url.host === ERP_HOST) {
          location.assign(url.href);
        } else {
          send({ type: "openExternal", url: url.href }) || location.assign(url.href);
        }
      }
    },
    true,
  );

  // window.open: keep ERP pages inside the app, send others to the browser.
  var browserOpen = window.open ? window.open.bind(window) : null;
  window.open = function (href) {
    if (!href) return browserOpen ? browserOpen.apply(window, arguments) : null;
    try {
      var url = new URL(String(href), location.href);
      if (url.host === ERP_HOST) {
        if (url.pathname.indexOf("/api/") === 0 && url.pathname.indexOf("/api/auth") !== 0) {
          download(url, null);
        } else {
          location.assign(url.href);
        }
        return null;
      }
      if (send({ type: "openExternal", url: url.href })) return null;
    } catch (e) {
      /* ignore */
    }
    return browserOpen ? browserOpen.apply(window, arguments) : null;
  };
})();
