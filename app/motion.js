"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

// Motion tokens. Entrances settle, they never overshoot.
const EASE_ENTER = "power3.out";
const NAV_SCRUB_DISTANCE = 190;

/**
 * How far the bar takes to morph, never more than the page can actually
 * scroll. A short page (a tall window, or a tab with little content) has less
 * than NAV_SCRUB_DISTANCE of scroll in it; without this clamp the bar could
 * never finish and sat stuck part-way, half pill and half bar.
 */
function navScrubDistance() {
  const scrollable = document.documentElement.scrollHeight - window.innerHeight;
  return Math.max(1, Math.min(NAV_SCRUB_DISTANCE, scrollable));
}

/** Where the bar should be for a given scroll position: 0 pill, 1 full bar. */
function navProgress() {
  return Math.min(1, Math.max(0, window.scrollY / navScrubDistance()));
}

/**
 * Drives the navbar's pill -> full-bar transition.
 *
 * `--nav-p` is computed straight from window.scrollY rather than from a
 * ScrollTrigger scrub. ScrollTrigger has to measure the document and cache
 * start/end, and a stale cache left the bar showing as a pill while the page
 * sat at the footer. This reads the scroll position itself every time, so
 * there is no cached measurement that can disagree with where the page is.
 * GSAP still does the interpolation, through quickTo.
 */
function navbarTransition(header) {
  if (!header) return undefined;

  const setProgress = gsap.quickTo(header, "--nav-p", { duration: 0.3, ease: "none" });
  const update = () => setProgress(navProgress());

  gsap.set(header, { "--nav-p": navProgress() });
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);

  return () => {
    window.removeEventListener("scroll", update);
    window.removeEventListener("resize", update);
  };
}

/** Same state change, but stepped instead of eased. */
function navbarTransitionReduced(header) {
  if (!header) return undefined;

  const update = () => gsap.set(header, { "--nav-p": navProgress() < 1 ? 0 : 1 });

  update();
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);

  return () => {
    window.removeEventListener("scroll", update);
    window.removeEventListener("resize", update);
  };
}

/**
 * The hero arrives once on load, then stands: the headline rises line by line
 * out of its masks, the rest of the column fades up behind it, and the
 * photograph settles from 1.04. About 1.1s in total; never replayed on scroll.
 */
function heroEntrance(scope) {
  const lines = scope.querySelectorAll(".hero-line > *");
  if (!lines.length) return;

  const followers = scope.querySelectorAll(
    ".hero-eyebrow, .hero-overline, .hero-description, .hero-actions > *, .hero-footnote",
  );
  const image = scope.querySelector(".hero-image");
  const timeline = gsap.timeline({ defaults: { ease: EASE_ENTER } });

  if (image) {
    // Settles to exactly 1: any larger resting scale pushes the picture out of
    // the hero box, which shows up as the hero overflowing its own screen.
    timeline.fromTo(image, { scale: 1.06 }, { scale: 1, duration: 1.1 }, 0);
  }

  timeline
    .fromTo(
      lines,
      { yPercent: 115 },
      { yPercent: 0, duration: 0.7, stagger: 0.08 },
      0,
    )
    .fromTo(
      followers,
      { y: 12, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.52,
        stagger: 0.06,
        // Wajib: tanpa ini GSAP meninggalkan "transform: translate(0px, 0px)"
        // sebagai gaya inline, dan gaya inline menang atas stylesheet. Tombol
        // di hero jadi satu-satunya tombol yang tidak terangkat saat disinggahi
        // — :hover-nya cocok, warnanya berubah, tapi transform-nya tertimpa.
        clearProps: "opacity,transform",
      },
      0.35,
    );
}

/** gsap.set warns when a selector matches nothing, which it does on the tabs
 *  that have no hero. Only ever hand it a non-empty list. */
function setIfPresent(scope, selector, vars) {
  const nodes = scope.querySelectorAll(selector);
  if (nodes.length) gsap.set(nodes, vars);
}

/** Reduced motion: the hero is simply there, fully readable, at first paint. */
function heroEntranceReduced(scope) {
  setIfPresent(scope, ".hero-line > *", { yPercent: 0 });
  // clearProps, bukan y: 0 — menulis y: 0 tetap meninggalkan transform inline
  // yang menimpa :hover. Di sini memang tidak ada yang dianimasikan, jadi
  // membersihkannya sudah cukup untuk membuat semuanya terbaca.
  setIfPresent(
    scope,
    ".hero-eyebrow, .hero-overline, .hero-description, .hero-actions > *, .hero-footnote",
    { clearProps: "opacity,transform" },
  );
  setIfPresent(scope, ".hero-image", { scale: 1 });
}

/** Sections settle in as they first come into view. */
function sectionReveals(scope) {
  const sections = scope.querySelectorAll("[data-reveal]");
  if (!sections.length) return;

  sections.forEach((section) => {
    gsap.fromTo(
      section,
      { y: 22, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.72,
        ease: EASE_ENTER,
        scrollTrigger: { trigger: section, start: "top 88%", once: true },
      },
    );
  });
}

function sectionRevealsReduced(scope) {
  setIfPresent(scope, "[data-reveal]", { y: 0, opacity: 1 });
}

/**
 * The blocks a new page brings in one by one.
 *
 * A page built from several sections staggers those sections. A page that is a
 * single section staggers the blocks inside it instead, so it too arrives
 * piece by piece rather than as one slab.
 *
 * Sections carrying [data-reveal] are left out: they have their own scroll
 * reveal, and animating them here as well would leave two tweens fighting over
 * the same opacity. On the home page that leaves the hero, which brings itself
 * in line by line through heroEntrance.
 */
function enterTargets(main) {
  const sections = Array.from(main.querySelectorAll(":scope > section"));

  if (sections.length === 1) {
    // [data-own-entrance] menandai blok yang membawa masuknya sendiri, seperti
    // kisi kartu tarif yang menganimasikan tiap kartunya. Kalau ikut dianimasikan
    // di sini, dua tween berebut opacity yang sama dan kartunya berkedip.
    const blocks = Array.from(sections[0].children).filter(
      (block) => !block.hasAttribute("data-own-entrance"),
    );
    if (blocks.length) return blocks;
  }

  const staggerable = sections.filter((section) => !section.hasAttribute("data-reveal"));
  return staggerable.length ? staggerable : [main];
}

/**
 * Animates the move from one tab to the next.
 *
 * React would swap the markup in one frame, so the outgoing page would simply
 * vanish. This holds the swap back: the current page leaves, the new one is
 * mounted while nothing is on screen, then it arrives. `displayedTab` is what
 * the markup renders; `activeTab` is what the nav highlights, so the link
 * responds to the click at once even though the page follows a moment later.
 */
export function usePageTransition(activeTab) {
  const [displayedTab, setDisplayedTab] = useState(activeTab);
  const mainRef = useRef(null);
  const firstRender = useRef(true);

  useEffect(() => {
    if (activeTab === displayedTab) return undefined;
    const main = mainRef.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Under reduced motion the page simply changes, with no movement at all.
    if (!main || reduced) {
      window.scrollTo({ top: 0, behavior: "auto" });
      setDisplayedTab(activeTab);
      return undefined;
    }

    const leaving = gsap.to(main, {
      opacity: 0,
      y: -22,
      duration: 0.24,
      ease: "power2.in",
      onComplete: () => {
        // A new page starts at its top, never half way down the last one.
        window.scrollTo({ top: 0, behavior: "auto" });
        setDisplayedTab(activeTab);
      },
    });

    return () => leaving.kill();
  }, [activeTab, displayedTab]);

  useLayoutEffect(() => {
    const main = mainRef.current;
    // The first page is introduced by the hero entrance, not by a transition.
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (!main) return;

    const targets = enterTargets(main);

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gsap.set(main, { opacity: 1, y: 0 });
      gsap.set(targets, { opacity: 1, y: 0 });
      return;
    }

    gsap.set(main, { opacity: 1, y: 0 });
    gsap.fromTo(
      targets,
      { opacity: 0, y: 34 },
      {
        opacity: 1,
        y: 0,
        duration: 0.62,
        ease: EASE_ENTER,
        // Wide enough apart that the blocks read as arriving one after the
        // other, rather than as one block with soft edges.
        stagger: 0.12,
        clearProps: "opacity,transform",
      },
    );
  }, [displayedTab]);

  return { displayedTab, mainRef };
}

/**
 * Isi sebuah kisi datang satu per satu, bukan sebagai satu lempeng.
 *
 * Dipakai daftar paket & tarif. Isinya berganti tiap kali filter kategori
 * ditekan, jadi  ikut berubah dan masuknya dimainkan ulang: hasil filter
 * pun terbaca satu per satu, bukan tiba-tiba sudah tergelar.
 *
 * Kisinya wajib ditandai [data-own-entrance] di markup, supaya transisi halaman
 * tidak ikut menganimasikannya sebagai satu blok.
 */
export function useGridStagger(key) {
  const gridRef = useRef(null);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return undefined;

    const cards = Array.from(grid.children);
    if (!cards.length) return undefined;

    // Gerak dikurangi: kartunya langsung ada, utuh dan terbaca. clearProps,
    // bukan { opacity: 1, y: 0 } — menulis y: 0 meninggalkan "transform:
    // translate(0px, 0px)" sebagai gaya inline di tiap kartu, dan gaya inline
    // menang atas stylesheet. Di sini tidak ada yang dianimasikan, jadi
    // membersihkannya sudah cukup.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gsap.set(cards, { clearProps: "opacity,transform" });
      return undefined;
    }

    const tween = gsap.fromTo(
      cards,
      { opacity: 0, y: 20 },
      {
        opacity: 1,
        y: 0,
        duration: 0.46,
        ease: EASE_ENTER,
        // 0,04s per kartu: dengan 16 kartu seluruh barisan selesai dalam ~1
        // detik. Lebih renggang dari ini dan kartu terakhir terasa tertinggal.
        stagger: 0.04,
        clearProps: "opacity,transform",
      },
    );

    return () => tween.kill();
  }, [key]);

  return gridRef;
}

/**
 * Mounts every animation on the page and tears it down with the component.
 *
 * `activeTab` is a dependency because switching tabs swaps out the whole main
 * element: the old triggers point at detached nodes and have to be rebuilt.
 */
export function useSiteMotion(activeTab) {
  const headerRef = useRef(null);
  const rootRef = useRef(null);

  useLayoutEffect(() => {
    const context = gsap.context(() => {
      // No argument: matchMedia's parameter is a DOM scope for selector text,
      // not the context. Created in here it is cleaned up with the context.
      const media = gsap.matchMedia();

      media.add(
        {
          animated: "(prefers-reduced-motion: no-preference)",
          reduced: "(prefers-reduced-motion: reduce)",
        },
        (mediaContext) => {
          const scope = rootRef.current;
          if (!scope) return undefined;

          if (mediaContext.conditions.reduced) {
            const stop = navbarTransitionReduced(headerRef.current);
            heroEntranceReduced(scope);
            sectionRevealsReduced(scope);
            return stop;
          }

          const stop = navbarTransition(headerRef.current);
          heroEntrance(scope);
          sectionReveals(scope);
          // Returned so matchMedia unbinds the navbar's scroll listener when
          // the media query flips or the context is reverted.
          return stop;
        },
      );
    }, rootRef);

    // The reveals still measure the document, and its height is not final
    // until the tab has been laid out and its images have arrived.
    const frame = requestAnimationFrame(() => ScrollTrigger.refresh());
    const onLoad = () => ScrollTrigger.refresh();
    window.addEventListener("load", onLoad);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("load", onLoad);
      context.revert();
    };
  }, [activeTab]);

  return { headerRef, rootRef };
}

/**
 * Masuknya dialog "Cara Pesan": tumbuh dari titik kecil di tengah layar, lalu
 * memantul begitu sampai ukuran penuh. Kartunya menyusul satu per satu.
 *
 * Pantulannya dipercayakan pada ease "bounce.out" milik GSAP, bukan pada
 * rangkaian ayunan yang ditulis tangan. Yang membuat pantulan terasa bukan
 * besar ayunannya melainkan tabrakannya: kecepatan harus berbalik mendadak di
 * titik balik. Ayunan tulisan tangan sebelumnya memakai power2.inOut di kedua
 * sisi, jadi panel sampai di puncak pelan lalu berangkat pelan — besarnya
 * terukur, tapi tidak ada tumbukan yang bisa dirasakan. bounce.out justru
 * sebaliknya: ia menabrak ukuran penuh dengan kecepatan penuh, memantul balik,
 * menabrak lagi, tiga kali, makin kecil.
 *
 * Efek sampingnya menguntungkan: bounce.out tidak pernah melewati nilai
 * tujuannya, jadi panel tidak pernah lebih besar dari ukuran penuhnya dan
 * mustahil terpotong layar — berapa pun besar pantulannya.
 *
 * Titik tumpu skala dibiarkan di tengah (bawaan transform-origin), dan backdrop
 * memusatkan panelnya, jadi ia benar-benar tumbuh dari tengah layar.
 *
 * Ini satu-satunya masuk di situs ini yang melewati titik istirahatnya —
 * entrance lain sengaja tidak pernah overshoot (lihat EASE_ENTER di atas).
 */
export function useDialogBounce(open) {
  const panelRef = useRef(null);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return undefined;

    const cards = panel.querySelectorAll(".step-card");
    const backdrop = panel.closest(".modal-backdrop");

    // Reduced motion: dialognya langsung ada, utuh dan terbaca.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gsap.set(panel, { scale: 1, opacity: 1 });
      if (backdrop) gsap.set(backdrop, { opacity: 1 });
      if (cards.length) gsap.set(cards, { opacity: 1, y: 0 });
      return undefined;
    }

    const timeline = gsap.timeline();

    // Layar gelapnya datang lebih dulu dan cepat, supaya panel kecil itu
    // tumbuh di atas latar yang sudah tenang, bukan bersamaan dengannya.
    if (backdrop) {
      timeline.fromTo(backdrop, { opacity: 0 }, { opacity: 1, duration: 0.18, ease: "none" }, 0);
    }

    timeline
      // Skala: membesar dari tengah lalu memantul di ukuran penuh.
      .fromTo(
        panel,
        { scale: 0.3 },
        { scale: 1, duration: 0.88, ease: "bounce.out" },
        0.06,
      )
      // Opasitas dipisah: kalau ikut dipantulkan, panelnya ikut berkedip.
      .fromTo(panel, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "none" }, 0.06);

    // Isinya selesai sebelum pantulan panel dimulai, jadi pantulannya tidak
    // berebut perhatian dengan kartu yang masih bermunculan.
    if (cards.length) {
      timeline.fromTo(
        cards,
        { opacity: 0, y: 12 },
        {
          opacity: 1,
          y: 0,
          duration: 0.2,
          ease: EASE_ENTER,
          stagger: 0.035,
          // .step-card punya "transition: transform 240ms" untuk efek hover.
          // Dibiarkan hidup, ia mengejar tiap frame GSAP dengan jeda 240ms dan
          // gerakan kartunya jadi lembek. Dimatikan selama tween, lalu
          // dikembalikan lewat clearProps bersama sisanya.
          onStart: () => gsap.set(cards, { transition: "none" }),
          clearProps: "opacity,transform,transition",
        },
        0.12,
      );
    }

    return () => timeline.kill();
  }, [open]);

  return panelRef;
}
