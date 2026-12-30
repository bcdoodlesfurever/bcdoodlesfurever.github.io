(function () {
  var PHONE_TEL = "+16049285845";
  var PHONE_DISPLAY = "604-928-5845";
  var EMAIL = "krista0509@hotmail.com";
  // FormSubmit endpoint ID from the Dec 29, 2026 activation email, so the
  // form posts to the hashed endpoint instead of exposing the raw address.
  var FORMSUBMIT_ID = "e04ccdbc3d104c5a1692c70c1fbbfaf7";

  document.querySelectorAll("[data-year]").forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });

  var toggle = document.querySelector(".nav-toggle");
  var nav = document.querySelector(".site-nav");
  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  function val(form, name) {
    var el = form.elements[name];
    return el ? String(el.value || "").trim() : "";
  }

  function buildMessage(form) {
    var lines = [
      "New inquiry from the BC Doodles Fur-Ever website",
      "",
      "Name: " + val(form, "name"),
      "Email: " + val(form, "email"),
      "Phone: " + (val(form, "phone") || "Not provided"),
      "Preferred contact: " + (val(form, "preferred_contact") || "No preference"),
      "Inquiry type: " + (val(form, "inquiry_type") || "Puppy waitlist"),
      "Preferred breed: " + (val(form, "breed") || "Not specified"),
      "Timeline: " + (val(form, "timeline") || "Not specified"),
      "City: " + (val(form, "city") || "Not specified"),
      "",
      "Notes:",
      val(form, "notes") || "None"
    ];
    return lines.join("\n");
  }

  function mailtoUrl(form) {
    var subject = encodeURIComponent("Puppy inquiry from " + val(form, "name"));
    var body = encodeURIComponent(buildMessage(form));
    return "mailto:" + EMAIL + "?subject=" + subject + "&body=" + body;
  }

  function setStatus(form, kind, text) {
    var status = form.querySelector(".form-status");
    if (!status) return;
    status.dataset.kind = kind;
    status.textContent = text;
  }

  function showFallback(form) {
    var box = form.querySelector(".form-fallback");
    if (box) box.hidden = false;
    var mail = form.querySelector("[data-mailto]");
    if (mail) mail.setAttribute("href", mailtoUrl(form));
  }

  document.querySelectorAll("form[data-inquiry]").forEach(function (form) {
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (val(form, "company")) {
        setStatus(form, "ok", "Thank you. We received your note.");
        return;
      }
      if (!form.reportValidity()) return;

      var submitBtn = form.querySelector("[type=submit]");
      if (submitBtn) submitBtn.disabled = true;
      setStatus(form, "", "Sending your inquiry...");

      var payload = {
        name: val(form, "name"),
        email: val(form, "email"),
        phone: val(form, "phone"),
        preferred_contact: val(form, "preferred_contact") || "No preference",
        inquiry_type: val(form, "inquiry_type"),
        breed: val(form, "breed"),
        timeline: val(form, "timeline"),
        city: val(form, "city"),
        notes: val(form, "notes"),
        _subject: "BC Doodles Fur-Ever website inquiry",
        _template: "table",
        _captcha: "false"
      };

      fetch("https://formsubmit.co/ajax/" + FORMSUBMIT_ID, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify(payload)
      })
        .then(function (res) {
          if (!res.ok) throw new Error("send failed");
          return res.json();
        })
        .then(function (data) {
          // FormSubmit answers refusals (e.g. needs activation) with HTTP 200
          // and {"success":"false"} — only a true success counts as sent.
          if (!data || (data.success !== true && data.success !== "true")) {
            throw new Error("send refused");
          }
          form.reset();
          setStatus(
            form,
            "ok",
            "Thank you — your inquiry was sent. Krista reads every inquiry and will reply by email, text, or phone. If you do not hear back, please call or text " +
              PHONE_DISPLAY +
              "."
          );
        })
        .catch(function () {
          setStatus(
            form,
            "err",
            "The form could not send just now. Your details are still filled in — please tap Email, Call, or Text below so your inquiry is not lost."
          );
          showFallback(form);
        })
        .finally(function () {
          if (submitBtn) submitBtn.disabled = false;
        });
    });
  });
})();
