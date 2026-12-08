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
      { y: 0, opacity: 1, duration: 0.52, stagger: 0.06 },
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
  setIfPresent(
    scope,
    ".hero-eyebrow, .hero-overline, .hero-description, .hero-actions > *, .hero-footnote",
    { y: 0, opacity: 1 },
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
      y: -12,
      duration: 0.18,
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
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gsap.set(main, { opacity: 1, y: 0 });
      return;
    }
    gsap.fromTo(
      main,
      { opacity: 0, y: 12 },
      { opacity: 1, y: 0, duration: 0.42, ease: EASE_ENTER, clearProps: "opacity,transform" },
    );
  }, [displayedTab]);

  return { displayedTab, mainRef };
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
