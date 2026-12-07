"use client";

import { useLayoutEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

// Motion tokens. Entrances settle, they never overshoot.
const EASE_ENTER = "power3.out";
const NAV_SCRUB_DISTANCE = 190;

/**
 * Drives the navbar's pill -> full-bar transition.
 *
 * GSAP scrubs a single custom property, `--nav-p` (0 at rest, 1 once the page
 * has scrolled past NAV_SCRUB_DISTANCE). Every visual difference between the
 * two states is derived from that one number in CSS, so the tween touches one
 * property instead of six and the header's children never reflow.
 */
function navbarTransition(header) {
  if (!header) return;

  // The trigger is the document, not the header: the header is sticky, so as
  // its own trigger it sits at the viewport top forever and the start
  // condition is true at every scroll position.
  gsap.to(header, {
    "--nav-p": 1,
    ease: "none",
    scrollTrigger: {
      trigger: document.documentElement,
      start: "top top",
      end: `top top-=${NAV_SCRUB_DISTANCE}`,
      scrub: 0.3,
      invalidateOnRefresh: true,
    },
  });
}

/** Same state change, but stepped instead of scrubbed. */
function navbarTransitionReduced(header) {
  if (!header) return;

  ScrollTrigger.create({
    trigger: document.documentElement,
    start: `top top-=${NAV_SCRUB_DISTANCE}`,
    end: "max",
    onToggle: ({ isActive }) => gsap.set(header, { "--nav-p": isActive ? 1 : 0 }),
  });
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
          if (!scope) return;

          if (mediaContext.conditions.reduced) {
            navbarTransitionReduced(headerRef.current);
            heroEntranceReduced(scope);
            sectionRevealsReduced(scope);
            return;
          }

          navbarTransition(headerRef.current);
          heroEntrance(scope);
          sectionReveals(scope);
        },
      );
    }, rootRef);

    return () => context.revert();
  }, [activeTab]);

  return { headerRef, rootRef };
}
