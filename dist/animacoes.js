/* BANDA 3 EM 1 — Animações
 * Animações extras por cima do site. Não altera textos, dados nem a agenda:
 * espera o React montar a página e só acrescenta efeitos visuais. */
"use strict";
(() => {
  const html = document.documentElement;
  const calmo = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* Com <base href="../">, links "#secao" apontariam para o site principal.
   * Aqui eles rolam dentro da própria V3. */
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a[href^='#']");
    if (!a || e.defaultPrevented) return;
    const id = a.getAttribute("href").slice(1);
    const alvo = id ? document.getElementById(id) : null;
    if (!id) return;
    e.preventDefault();
    if (alvo) alvo.scrollIntoView({ behavior: calmo ? "auto" : "smooth", block: "start" });
    else window.scrollTo({ top: 0, behavior: calmo ? "auto" : "smooth" });
    history.replaceState(null, "", location.pathname + location.search + "#" + id);
  });

  /* ---------- Pré-carregamento ---------- */
  function preloader() {
    const fim = () => {
      html.classList.remove("v3-loading");
      html.classList.add("v3-ready");
    };
    let vista = false;
    try { vista = sessionStorage.getItem("v3-intro") === "1"; } catch (_) {}
    if (calmo || vista) return fim();
    try { sessionStorage.setItem("v3-intro", "1"); } catch (_) {}

    const nome = "BANDA 3 EM 1";
    const el = document.createElement("div");
    el.id = "v3-loader";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML =
      '<div class="v3-loader-in"><img src="assets/LOGO BRANCA (NOVA).png" alt="">' +
      '<div class="v3-loader-name">' +
      [...nome].map((c, i) => `<span style="animation-delay:${i * 45}ms">${c === " " ? "&nbsp;" : c}</span>`).join("") +
      '</div><div class="v3-loader-bar"><i></i></div><div class="v3-loader-count">000</div></div>';
    document.body.appendChild(el);

    const bar = $(".v3-loader-bar", el);
    const count = $(".v3-loader-count", el);
    const inicio = performance.now();
    const minimo = 1500;
    let carregou = document.readyState === "complete";
    window.addEventListener("load", () => (carregou = true), { once: true });
    setTimeout(() => (carregou = true), 4000); // nunca prende o visitante

    const passo = (t) => {
      const tempo = t - inicio;
      const alvo = carregou ? 1 : 0.9;
      const p = Math.min(alvo, tempo / minimo);
      bar.style.setProperty("--p", p.toFixed(3));
      count.textContent = String(Math.round(p * 100)).padStart(3, "0");
      if (p >= 1) {
        el.classList.add("is-done");
        setTimeout(fim, 250);
        setTimeout(() => el.remove(), 1300);
        return;
      }
      requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }

  /* ---------- Título do topo: letra por letra ---------- */
  function heroTitle() {
    const linha = $("#hero-titulo > span:first-child");
    if (!linha || linha.dataset.v3) return;
    linha.dataset.v3 = "1";
    const texto = linha.textContent;
    linha.textContent = "";
    linha.style.perspective = "600px";
    [...texto].forEach((c, i) => {
      const s = document.createElement("span");
      s.className = "v3-char";
      s.style.setProperty("--i", i);
      s.textContent = c;
      linha.appendChild(s);
    });
  }

  /* ---------- Títulos das seções: palavras sobem ---------- */
  function splitHeadings() {
    $$("h2, #experiencia-titulo, .members > h3").forEach((h) => {
      if (h.dataset.v3) return;
      h.dataset.v3 = "1";
      let i = 0;
      Array.from(h.childNodes).forEach((n) => {
        if (n.nodeType === 3) {
          const partes = n.textContent.split(/(\s+)/);
          const frag = document.createDocumentFragment();
          partes.forEach((p) => {
            if (!p) return;
            if (/^\s+$/.test(p)) return frag.appendChild(document.createTextNode(p));
            const w = document.createElement("span");
            w.className = "v3-word";
            w.setAttribute("aria-hidden", "true");
            const inner = document.createElement("span");
            inner.style.setProperty("--i", i++);
            inner.textContent = p;
            w.appendChild(inner);
            frag.appendChild(w);
          });
          if (!h.getAttribute("aria-label")) h.setAttribute("aria-label", h.textContent.trim());
          n.replaceWith(frag);
        } else if (n.nodeType === 1) {
          n.classList.add("v3-split-hl");
          n.style.setProperty("--i", i++);
        }
      });
      // Títulos fora de um bloco "reveal" ganham seu próprio gatilho
      if (!h.closest(".reveal")) observeOnce(h, () => h.classList.add("v3-in"));
    });
  }

  /* ---------- Texto que acende com a rolagem ---------- */
  const scrubs = [];
  function scrubText() {
    const alvos = $$("#sobre blockquote");
    alvos.forEach((el) => {
      if (el.dataset.v3) return;
      el.dataset.v3 = "1";
      const texto = el.textContent;
      el.setAttribute("aria-label", texto);
      el.textContent = "";
      el.classList.add("v3-scrub");
      const letras = [];
      texto.split(/(\s+)/).forEach((pal) => {
        if (/^\s+$/.test(pal)) return el.appendChild(document.createTextNode(pal));
        const w = document.createElement("span");
        w.style.whiteSpace = "nowrap";
        w.setAttribute("aria-hidden", "true");
        [...pal].forEach((c) => {
          const s = document.createElement("span");
          s.className = "v3-l";
          s.textContent = c;
          w.appendChild(s);
          letras.push(s);
        });
        el.appendChild(w);
      });
      scrubs.push({ el, letras });
    });
  }
  function updateScrubs(vh) {
    scrubs.forEach(({ el, letras }) => {
      const r = el.getBoundingClientRect();
      // começa quando o texto entra pela parte de baixo e termina perto do meio da tela
      const p = clamp((vh * 0.92 - r.top) / (vh * 0.5), 0, 1);
      const n = Math.round(p * letras.length);
      letras.forEach((s, i) => {
        s.classList.toggle("on", i < n);
        s.classList.toggle("v3-hot", i < n && i >= n - 3 && p < 1);
      });
    });
  }

  /* ---------- Linha do tempo ---------- */
  let tl = null;
  function timeline() {
    const sec = $("#experiencia");
    if (!sec || tl) return;
    const horiz = $(".timeline-runner", sec)?.parentElement;
    const vert = horiz?.nextElementSibling;
    const itens = $$("ol > li", sec);
    if (!horiz || !itens.length) return;
    const add = (linha, vertical) => {
      if (!linha) return null;
      const f = document.createElement("span");
      f.className = "v3-tl-fill" + (vertical ? " is-v" : "");
      linha.appendChild(f);
      return f;
    };
    tl = { sec, itens, h: add(horiz, false), v: add(vert, true) };
  }
  function updateTimeline(vh) {
    if (!tl) return;
    const lista = $("ol", tl.sec);
    const r = lista.getBoundingClientRect();
    const p = clamp((vh * 0.8 - r.top) / (r.height + vh * 0.25), 0, 1);
    tl.sec.style.setProperty("--v3-tl", p.toFixed(3));
    tl.itens.forEach((li, i) => li.classList.toggle("v3-on", p >= i / Math.max(1, tl.itens.length - 1) - 0.02));
  }

  /* ---------- Fotos da galeria com cortina ---------- */
  function curtains() {
    $$("#lista-galeria button, .members .member-photo").forEach((b) => {
      if (b.dataset.v3) return;
      b.dataset.v3 = "1";
      b.classList.add("v3-curtain");
      if (!b.closest(".reveal")) observeOnce(b, () => b.classList.add("v3-in"));
    });
  }

  /* ---------- Parallax e inclinação ---------- */
  const pars = [];
  function parallax() {
    const add = (el, vel) => {
      if (!el || el.dataset.v3par) return;
      el.dataset.v3par = "1";
      el.classList.add("v3-par");
      pars.push({ el, vel });
    };
    const fundo = $("#inicio > div[aria-hidden]");
    if (fundo) {
      add(fundo.children[1], 0.25);
      add(fundo.children[2], -0.15);
    }
    add($(".hero-heading"), -0.12);
    add($(".hero-photo"), 0.1);
    const sobre = $$("#sobre .frame-neon");
    add(sobre[1], -0.08);
  }
  function updateParallax() {
    pars.forEach(({ el, vel }) => {
      const r = el.getBoundingClientRect();
      const centro = r.top + r.height / 2 - innerHeight / 2;
      el.style.setProperty("--py", (centro * vel * -1).toFixed(1) + "px");
    });
  }

  // Efeitos que seguem o mouse: lê o tamanho do elemento ao entrar nele e
  // atualiza no máximo uma vez por quadro (evita recalcular a página a cada evento).
  function seguir(el, aplicarPos, sair) {
    let r = null, ex = 0, ey = 0, pend = false, dentro = false;
    const quadro = () => {
      pend = false;
      if (!dentro) return;
      if (!r) r = el.getBoundingClientRect();
      aplicarPos(ex, ey, r);
    };
    el.addEventListener("pointerenter", () => { dentro = true; r = null; });
    el.addEventListener("pointermove", (e) => {
      dentro = true;
      ex = e.clientX; ey = e.clientY;
      if (!pend) { pend = true; requestAnimationFrame(quadro); }
    }, { passive: true });
    el.addEventListener("pointerleave", () => { dentro = false; r = null; sair(); });
    addEventListener("scroll", () => { r = null; }, { passive: true });
  }

  function tilt() {
    if (!mouse) return;
    $$(".hero-photo .frame-neon, #sobre .frame-neon, .member-photo").forEach((el) => {
      if (el.dataset.v3tilt) return;
      el.dataset.v3tilt = "1";
      el.classList.add("v3-tilt");
      seguir(el, (cx, cy, r) => {
        const x = (cx - r.left) / r.width - 0.5;
        const y = (cy - r.top) / r.height - 0.5;
        el.style.setProperty("--ry", (x * 10).toFixed(2) + "deg");
        el.style.setProperty("--rx", (y * -10).toFixed(2) + "deg");
      }, () => {
        el.style.setProperty("--ry", "0deg");
        el.style.setProperty("--rx", "0deg");
      });
    });
  }

  /* ---------- Cursor, botões magnéticos e luz nos cartões ---------- */
  function cursor() {
    if (!mouse) return;
    // 20 quadros por tipo (3 s por volta). Ponto de clique de cada um, em px.
    const QUADROS = 20, PASSO = 150;
    const ponta = { normal: "7 5", link: "12 7", text: "15 15" };
    const SEL_TEXTO = "input:not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button]), textarea";
    const SEL_LINK = "a, button, [role='button'], summary, label, input[type=checkbox], input[type=radio]";
    const nitido = CSS.supports("cursor", 'image-set(url("a.png") 1x) 1 1, auto');
    const valor = (t, k) => {
      const f = "assets/cursor/" + t + "-" + String(k).padStart(2, "0");
      const img = nitido ? `image-set(url("${f}.png") 1x, url("${f}@2x.png") 2x)` : `url("${f}.png")`;
      return `${img} ${ponta[t]}, auto`;
    };
    // Carrega os quadros antes de usar, para o cursor não piscar
    const prontos = { normal: 0, link: 0, text: 0 };
    const doisX = devicePixelRatio > 1 && nitido;
    Object.keys(prontos).forEach((t) => {
      for (let k = 0; k < QUADROS; k++) {
        const im = new Image();
        im.onload = () => { prontos[t]++; };
        im.src = "assets/cursor/" + t + "-" + String(k).padStart(2, "0") + (doisX ? "@2x" : "") + ".png";
      }
    });

    let tipo = "normal", quadro = 0, timer = 0;
    const aplicar = () => {
      const k = prontos[tipo] >= QUADROS ? quadro : 0;
      html.style.cursor = valor(tipo, k);
    };
    const passo = () => { quadro = (quadro + 1) % QUADROS; aplicar(); };
    const ligar = () => {
      if (timer) return;
      html.classList.add("v3-cursor-on");
      aplicar();
      timer = setInterval(passo, PASSO);
    };
    const desligar = () => { clearInterval(timer); timer = 0; };

    // O tipo só muda quando o mouse entra em outro elemento (pointerover);
    // nada roda enquanto o mouse se move.
    addEventListener("pointerover", (e) => {
      if (e.pointerType !== "mouse") return;
      ligar();
      const t = e.target;
      if (!t.closest) return;
      const novo = t.closest(SEL_TEXTO) ? "text" : t.closest(SEL_LINK) ? "link" : "normal";
      if (novo !== tipo) { tipo = novo; aplicar(); }
    }, { passive: true });
    document.addEventListener("mouseleave", desligar);
    addEventListener("pointermove", (e) => { if (!timer && e.pointerType === "mouse") ligar(); }, { passive: true });
    document.addEventListener("visibilitychange", () => { if (document.hidden) desligar(); });
  }

  function magnetic() {
    if (!mouse) return;
    $$(".btn, .social-btn").forEach((b) => {
      if (b.dataset.v3mag) return;
      b.dataset.v3mag = "1";
      b.classList.add("v3-magnetic");
      seguir(b, (cx, cy, r) => {
        b.style.setProperty("--mx", ((cx - r.left - r.width / 2) * 0.25).toFixed(1) + "px");
        b.style.setProperty("--my", ((cy - r.top - r.height / 2) * 0.35).toFixed(1) + "px");
      }, () => {
        b.style.setProperty("--mx", "0px");
        b.style.setProperty("--my", "0px");
      });
    });
  }

  // Luz nos cartões: acende ao entrar no cartão, apaga ao sair,
  // e move a luz no máximo uma vez por quadro.
  function spotlight() {
    if (!mouse) return;
    let card = null, r = null, ex = 0, ey = 0, pend = false;
    const quadro = () => {
      pend = false;
      if (!card) return;
      if (!r) r = card.getBoundingClientRect();
      card.style.setProperty("--sx", ex - r.left + "px");
      card.style.setProperty("--sy", ey - r.top + "px");
    };
    document.addEventListener("pointerover", (e) => {
      const novo = (e.target.closest && e.target.closest(".card-neon")) || null;
      if (novo === card) return;
      if (card) card.classList.remove("v3-lit");
      card = novo; r = null;
      if (card) card.classList.add("v3-lit");
    }, { passive: true });
    document.addEventListener("pointermove", (e) => {
      if (!card) return;
      ex = e.clientX; ey = e.clientY;
      if (!pend) { pend = true; requestAnimationFrame(quadro); }
    }, { passive: true });
    addEventListener("scroll", () => { r = null; }, { passive: true });
    document.addEventListener("mouseleave", () => { if (card) card.classList.remove("v3-lit"); card = null; });
  }

  /* ---------- Faixa de estilos acelera com a rolagem ---------- */
  let marquee = null;
  function updateMarquee(vel) {
    const sec = $(".marquee");
    if (!sec) return;
    const track = $(".marquee-track", sec);
    if (!marquee && track && track.getAnimations) marquee = track.getAnimations()[0] || null;
    const v = clamp(vel, -60, 60);
    sec.style.setProperty("--v3-skew", (v * -0.12).toFixed(2) + "deg");
    if (marquee) marquee.playbackRate = 1 + Math.abs(v) / 6;
  }

  /* ---------- Utilidades ---------- */
  function observeOnce(el, fn) {
    if (!("IntersectionObserver" in window)) return fn();
    const io = new IntersectionObserver((ents) => {
      ents.forEach((en) => {
        if (en.isIntersecting) { fn(); io.disconnect(); }
      });
    }, { rootMargin: "0px 0px -10% 0px" });
    io.observe(el);
  }

  let ultimoY = scrollY, vel = 0, pendente = false;
  function frame() {
    pendente = false;
    const vh = innerHeight;
    const max = document.documentElement.scrollHeight - vh;
    html.style.setProperty("--v3-scroll", max > 0 ? (scrollY / max).toFixed(4) : 0);
    vel = scrollY - ultimoY;
    ultimoY = scrollY;
    updateScrubs(vh);
    updateTimeline(vh);
    updateParallax();
    updateMarquee(vel);
    $("#v3-top")?.classList.toggle("is-on", scrollY > vh * 0.9);
    if (Math.abs(vel) > 0.5) agendar(); // deixa a faixa desacelerar suavemente
  }
  function agendar() {
    if (pendente) return;
    pendente = true;
    requestAnimationFrame(frame);
  }

  function aplicar() {
    if (calmo) return;
    heroTitle();
    splitHeadings();
    scrubText();
    timeline();
    curtains();
    parallax();
    tilt();
    magnetic();
    agendar();
  }

  function iniciar() {
    preloader();
    const prog = document.createElement("div");
    prog.id = "v3-progress";
    prog.setAttribute("aria-hidden", "true");
    document.body.appendChild(prog);

    // Botão "Voltar ao topo", ao lado do WhatsApp
    const topo = document.createElement("a");
    topo.id = "v3-top";
    topo.href = "#inicio";
    topo.setAttribute("aria-label", "Voltar ao topo");
    topo.innerHTML =
      '<span class="v3-top-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg></span><span class="v3-top-text">Voltar ao topo</span>';
    document.body.appendChild(topo);

    if (!calmo) {
      cursor();
      spotlight();
    }
    addEventListener("scroll", agendar, { passive: true });
    addEventListener("resize", agendar);

    // O React monta a página depois deste script; aplica os efeitos quando o conteúdo aparece
    const root = document.getElementById("root");
    let t = 0;
    const mo = new MutationObserver(() => {
      clearTimeout(t);
      t = setTimeout(aplicar, 60);
    });
    if (root) mo.observe(root, { childList: true, subtree: true });
    aplicar();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
  else iniciar();
})();
