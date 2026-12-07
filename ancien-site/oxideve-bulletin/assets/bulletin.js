/* Bulletin d'inscription OXIDEVE : sessions de la formation choisie,
   ajout d'apprenants et contrôle avant envoi. */
(function () {
  var SESSIONS = window.OXBI_SESSIONS || [];
  var MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

  function parts(iso) {
    var p = iso.split("-");
    return { y: +p[0], m: +p[1], d: +p[2] };
  }

  function day(d) {
    return d === 1 ? "1er" : String(d);
  }

  /* Même rendu que oxideve_bulletin_date_range() côté PHP. */
  function dateRange(start, end) {
    var s = parts(start), e = parts(end);
    if (start === end) return day(s.d) + " " + MONTHS[s.m - 1] + " " + s.y;
    if (s.y === e.y && s.m === e.m) return "Du " + day(s.d) + " au " + day(e.d) + " " + MONTHS[e.m - 1] + " " + e.y;
    if (s.y === e.y) return "Du " + day(s.d) + " " + MONTHS[s.m - 1] + " au " + day(e.d) + " " + MONTHS[e.m - 1] + " " + e.y;
    return "Du " + day(s.d) + " " + MONTHS[s.m - 1] + " " + s.y + " au " + day(e.d) + " " + MONTHS[e.m - 1] + " " + e.y;
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function initSessions(form) {
    var select = form.querySelector(".oxbi-formation");
    var box = form.querySelector(".oxbi-sessions");
    var list = box.querySelector(".oxbi-session-list");
    var hint = box.querySelector(".oxbi-sessions-hint");
    var other = box.querySelector(".oxbi-session-other");
    var otherRadio = other.querySelector("input");
    var wish = form.querySelector(".oxbi-wish");

    function syncWish() {
      wish.hidden = !(otherRadio.checked || (select.value && other.hidden));
    }

    function render() {
      var slug = select.value;
      var sessions = SESSIONS.filter(function (s) {
        return s.formationSlug === slug;
      });

      // On vide la liste sans perdre la carte « Aucune de ces dates », réinsérée plus bas.
      box.appendChild(other);
      list.innerHTML = "";
      otherRadio.checked = false;

      if (!slug) {
        hint.textContent = "Choisissez d'abord une formation pour voir les dates disponibles.";
        hint.hidden = false;
        other.hidden = true;
      } else if (!sessions.length) {
        hint.textContent = "Pas encore de date programmée pour cette formation : nous vous recontacterons avec les prochaines sessions.";
        hint.hidden = false;
        other.hidden = true;
      } else {
        hint.hidden = true;
        other.hidden = false;
        sessions.forEach(function (s) {
          var label = el("label", "oxbi-session");
          var radio = el("input");
          radio.type = "radio";
          radio.name = "session";
          radio.value = s.id;
          radio.required = true;
          var card = el("span", "oxbi-session-card");
          card.appendChild(el("strong", "", s.city));
          card.appendChild(el("span", "oxbi-session-date", dateRange(s.startDate, s.endDate)));
          if (s.mode && s.mode !== "Présentiel") card.appendChild(el("small", "", s.mode));
          label.appendChild(radio);
          label.appendChild(card);
          list.appendChild(label);
        });
        list.appendChild(other);
        if (sessions.length === 1) list.querySelector("input").checked = true;
      }

      // Un champ masqué ne doit pas bloquer l'envoi.
      otherRadio.disabled = other.hidden;
      box.classList.remove("oxbi-invalid");
      syncWish();
    }

    select.addEventListener("change", render);
    box.addEventListener("change", syncWish);
    render();
  }

  function renumber(container) {
    var blocks = container.querySelectorAll(".oxbi-learner");
    blocks.forEach(function (block, index) {
      block.querySelector(".oxbi-learner-title").textContent =
        blocks.length > 1 ? "Apprenant " + (index + 1) : "Apprenant";
      block.querySelectorAll("[name^='learners[']").forEach(function (field) {
        field.name = field.name.replace(/^learners\[\d+\]/, "learners[" + index + "]");
      });
      block.querySelector(".oxbi-remove").hidden = blocks.length === 1;
    });
    return blocks.length;
  }

  function initLearners(form) {
    var container = form.querySelector(".oxbi-learners");
    var addButton = form.querySelector(".oxbi-add");
    var max = parseInt(container.getAttribute("data-max"), 10) || 5;
    var template = container.querySelector(".oxbi-learner").cloneNode(true);

    function refresh() {
      addButton.hidden = renumber(container) >= max;
    }

    addButton.addEventListener("click", function () {
      var block = template.cloneNode(true);
      block.querySelectorAll("input, textarea").forEach(function (field) {
        field.value = "";
        field.classList.remove("oxbi-invalid");
      });
      container.appendChild(block);
      refresh();
      block.querySelector("input").focus();
    });

    container.addEventListener("click", function (event) {
      if (event.target.classList.contains("oxbi-remove")) {
        event.target.closest(".oxbi-learner").remove();
        refresh();
      }
    });

    refresh();
  }

  function initValidation(form) {
    var errorBox = form.querySelector(".oxbi-error");

    form.addEventListener("input", function (event) {
      if (event.target.checkValidity && event.target.checkValidity()) {
        event.target.classList.remove("oxbi-invalid");
        var group = event.target.closest(".oxbi-sessions");
        if (group) group.classList.remove("oxbi-invalid");
      }
    });

    form.addEventListener("submit", function (event) {
      var invalid = Array.prototype.filter.call(form.querySelectorAll("input, select, textarea"), function (field) {
        field.classList.remove("oxbi-invalid");
        return field.willValidate && !field.checkValidity();
      });
      form.querySelector(".oxbi-sessions").classList.remove("oxbi-invalid");

      if (invalid.length) {
        event.preventDefault();
        invalid.forEach(function (field) {
          if (field.type === "radio") field.closest(".oxbi-sessions").classList.add("oxbi-invalid");
          else field.classList.add("oxbi-invalid");
        });
        errorBox.textContent = "Merci de compléter les champs obligatoires signalés en rouge.";
        errorBox.hidden = false;
        invalid[0].focus();
        return;
      }
      errorBox.hidden = true;
      var submit = form.querySelector(".oxbi-submit");
      submit.disabled = true;
      submit.textContent = "Envoi en cours...";
    });
  }

  function boot() {
    document.querySelectorAll("form.oxbi").forEach(function (form) {
      initSessions(form);
      initLearners(form);
      initValidation(form);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
