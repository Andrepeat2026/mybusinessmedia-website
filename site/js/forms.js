/* MYbusinessmedia website · formulieren en chat.
   Elk formulier en de chat roepen send(item) aan; daarna toont confirmBox() de bevestiging.
   item: { type: 'chat'|'form', form, brand, titleCode, name, company, email, phone, message, fields{}, summary, page }
   Deze website heeft geen koppeling met MYbusinessmedia Core of een ander intern systeem. Zolang er geen ontvanger is
   (DEMO = true), wordt er niets verstuurd: de bevestiging zegt dat ook. Een ontvanger aansluiten gaat in deliver().
   Alleen klassieke scripts; werkt ook via file://. */
(function () {
  'use strict';
  var DEMO = true;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uid() { return 'web' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function icon(id) { return '<svg aria-hidden="true"><use href="#i-' + id + '"/></svg>'; }
  function timeNl(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }); }

  var LABEL = { adverteren: 'Offerte-aanvraag', mediakit: 'Mediakit 2027', abonnement: 'Abonnement', proefabonnement: 'Proefabonnement', event: 'Eventregistratie',
    nieuwsbrief: 'Nieuwsbriefaanmelding', contact: 'Contactformulier', vacature: 'Open sollicitatie', 'online-marketing': 'Adviesgesprek online marketing', chat: 'Websitechat' };
  function labelOf(item) { return LABEL[item.form] || LABEL[item.type] || LABEL.contact; }

  // ---------- versturen ----------
  // Hier komt later de verbinding met de ontvanger van de aanvragen (mail, formulierservice of eigen endpoint).
  function deliver(it) { return false; }
  function send(item) {
    var it = {
      id: uid(), type: item.type || 'form', form: item.form || null, brand: item.brand || null, titleCode: item.titleCode || null,
      name: item.name || '', company: item.company || '', email: item.email || '', phone: item.phone || '', message: item.message || '',
      fields: item.fields || {}, at: new Date().toISOString(), source: 'mybusinessmedia.nl', page: item.page || location.hash || '/',
    };
    if (item.transcript) it.transcript = item.transcript;
    DEMO = !deliver(it);
    toast(DEMO ? 'Testomgeving: ' + labelOf(it) + ' is nog niet verstuurd' : 'Ontvangen · ' + labelOf(it));
    return it;
  }

  // ---------- bevestiging ----------
  function confirmBox(item, opts) {
    opts = opts || {};
    var box = document.createElement('div');
    box.className = 'form-confirm';
    box.setAttribute('role', 'status');
    box.setAttribute('tabindex', '-1');
    box.innerHTML =
      '<div class="cc-top"><div class="seal">' + icon('check') + '</div><div><h4>' + esc(DEMO ? 'Bedankt, dit is een testomgeving' : 'Bedankt' + (item.name ? ', ' + item.name.split(' ')[0] : '')) + '</h4><p>' +
      esc(DEMO ? 'Er is nog niets verstuurd. Zodra de website live is, gaat je aanvraag naar het juiste team en nemen we contact met je op.' : 'We hebben je aanvraag ontvangen en nemen contact met je op.') + '</p></div></div>' +
      '<div class="cc-meta"><span>' + esc(labelOf(item)) + ' · ' + timeNl(item.at) + '</span></div>' +
      (opts.again ? '<div class="cc-actions"><button type="button" class="btn ghost-light sm" data-again>' + esc(opts.again) + '</button></div>' : '');
    return box;
  }

  // ---------- toast ----------
  var toastT = null;
  function toast(text) {
    var el = document.getElementById('toast'); var tx = document.getElementById('toastText');
    if (!el || !tx) return;
    tx.textContent = text; el.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('show'); }, 3600);
  }

  // ---------- chat ----------
  var transcript = [];
  function chatInit() {
    var fab = document.getElementById('chatFab'), panel = document.getElementById('chatPanel'), close = document.getElementById('chatClose');
    var log = document.getElementById('chatLog'), form = document.getElementById('chatForm'), input = document.getElementById('chatInput'), quick = document.getElementById('chatQuick');
    if (!fab || !panel) return;
    var started = false;
    function open(v) {
      panel.classList.toggle('open', v); panel.setAttribute('aria-hidden', String(!v)); fab.setAttribute('aria-expanded', String(v));
      if (v && !started) { started = true; bot('Hoi! Ik help je met vragen over adverteren, abonneren, nieuwsbrieven en het SAFETY Event. Waar kan ik je mee helpen?'); }
      if (v) setTimeout(function () { input.focus(); }, 200);
    }
    fab.addEventListener('click', function () { open(!panel.classList.contains('open')); });
    close.addEventListener('click', function () { open(false); fab.focus(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && panel.classList.contains('open')) { open(false); fab.focus(); } });
    var QUICK = ['Wat kost adverteren?', 'Wanneer is de deadline?', 'Proefabonnement', 'Mediakit 2027', 'SAFETY Event', 'Een collega spreken'];
    quick.innerHTML = QUICK.map(function (q) { return '<button type="button">' + esc(q) + '</button>'; }).join('');
    quick.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) ask(b.textContent); });
    form.addEventListener('submit', function (e) { e.preventDefault(); var v = input.value.trim(); if (!v) return; input.value = ''; ask(v); });
    log.addEventListener('click', function (e) { var a = e.target.closest('a[href^="#"]'); if (a) open(false); });

    function add(cls, html) { var d = document.createElement('div'); d.className = 'msg ' + cls; d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; }
    function me(text) { transcript.push({ from: 'klant', text: text }); add('me', esc(text)); }
    function bot(html, plain) { transcript.push({ from: 'bot', text: plain || html.replace(/<[^>]+>/g, '') }); var t = add('bot', '<span style="opacity:.5">...</span>'); setTimeout(function () { t.innerHTML = html; log.scrollTop = log.scrollHeight; }, 420); }
    var lastQ = '';
    function ask(q) { me(q); lastQ = q; setTimeout(function () { answer(q); }, 250); }
    function answer(q) {
      var a = window.MBMSite && MBMSite.chatAnswer ? MBMSite.chatAnswer(q) : null;
      if (a && a.handoff) { bot(a.html || 'Ik zet je vraag graag door naar een collega. Die neemt contact met je op.'); setTimeout(handoff, 520); return; }
      if (a) { bot(a.html); return; }
      bot('Daar heb ik geen kant-en-klaar antwoord op. Zal ik je vraag doorzetten naar een collega? Die neemt contact met je op.');
      setTimeout(handoff, 520);
    }
    function handoff() {
      var d = add('bot', '<form class="handoff"><label class="sr-only" for="hoName">Naam</label><input id="hoName" type="text" name="name" placeholder="Je naam" required autocomplete="name"><label class="sr-only" for="hoMail">E-mail</label><input id="hoMail" type="email" name="email" placeholder="Je e-mailadres" required autocomplete="email"><button class="btn primary sm" type="submit">Doorzetten naar een collega</button></form>');
      var f = d.querySelector('form');
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var nIn = f.querySelector('[name="name"]'), eIn = f.querySelector('[name="email"]');
        var name = nIn.value.trim(), email = eIn.value.trim();
        if (!name) { nIn.focus(); return; }
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { eIn.focus(); return; }
        var question = transcript.filter(function (m) { return m.from === 'klant'; }).map(function (m) { return m.text; }).join(' / ');
        var it = send({ type: 'chat', form: null, name: name, email: email, message: lastQ || question, transcript: transcript.slice(), fields: { transcript: transcript.slice(), question: question }, summary: 'chat · ' + (lastQ || '').slice(0, 60) });
        d.remove();
        add('sys', 'Doorgezet naar een collega · ' + timeNl(it.at));
        bot('Gelukt, ' + esc(name.split(' ')[0]) + '. Een collega mailt je naar ' + esc(email) + (DEMO ? '.<div class="form-mini"><span>Testomgeving: er is nog niets verstuurd</span></div>' : '.'), 'Doorgezet naar een collega');
      });
      setTimeout(function () { var i = f.querySelector('input'); if (i) i.focus(); }, 50);
    }
  }

  window.MBMForms = { send: send, confirmBox: confirmBox, toast: toast };

  function init() { chatInit(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
