"use client";

import { useEffect, useRef, useState } from "react";
import type { ThemeId } from "@/lib/invitations/themes";
import { Ornament } from "./Ornament";

/**
 * The envelope the invitation arrives in. A guest opening the link first sees
 * a sealed envelope addressed to them; one tap breaks the seal, the flap lifts,
 * the card slides out and the full invitation takes its place. It makes the
 * link feel like something that was sent to them, not a website.
 *
 * Built from CSS layers (invitacion.css, "sobre"), coloured by the theme:
 *   inside → card → front pocket → flap → seal
 * The flap drops behind the card halfway through its turn.
 *
 * While sealed, the invitation underneath is inert and its entrance
 * animations are paused, so they play as the envelope fades away.
 * With prefers-reduced-motion the tap simply crossfades.
 */

type Stage = "cerrado" | "abriendo" | "saliendo" | "abierto";

// Choreography (ms from the tap). Mirrors the transition delays in the CSS.
const CARD_OUT = 1900;
const FADE = 650;

export function EnvelopeIntro({
  theme,
  to,
  partnerA,
  partnerB,
  names,
  kicker,
  date,
  children,
}: {
  theme: ThemeId;
  /** The party's name on a personal link; null on the generic one. */
  to: string | null;
  partnerA: string | null;
  partnerB: string | null;
  names: string;
  kicker: string;
  date: string;
  children: React.ReactNode;
}) {
  const [stage, setStage] = useState<Stage>("cerrado");
  const timers = useRef<number[]>([]);

  // No scrolling the invitation behind a sealed envelope.
  useEffect(() => {
    if (stage === "abierto" || stage === "saliendo") return;
    const root = document.documentElement;
    const prev = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = prev;
    };
  }, [stage]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  function open() {
    if (stage !== "cerrado") return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const later = (ms: number, s: Stage) => timers.current.push(window.setTimeout(() => setStage(s), ms));
    window.scrollTo(0, 0);
    if (reduce) {
      setStage("saliendo");
      later(250, "abierto");
      return;
    }
    setStage("abriendo");
    later(CARD_OUT, "saliendo");
    later(CARD_OUT + FADE, "abierto");
  }

  const initials =
    partnerA && partnerB ? `${partnerA.trim()[0] ?? ""}&${partnerB.trim()[0] ?? ""}` : (names.trim()[0] ?? "");
  const sealed = stage === "cerrado" || stage === "abriendo";

  return (
    <>
      {stage !== "abierto" ? (
        <div
          className="inv-sobre inv-surface fixed inset-0 z-50 flex flex-col items-center justify-center px-4"
          data-estado={stage}
          onClick={open}
        >
          {/* Without JavaScript the envelope could never open: hide it. */}
          <noscript>
            <style>{`.inv-sobre{display:none!important}`}</style>
          </noscript>

          <div className="sobre-para text-center">
            <p className="inv-label text-[var(--inv-accent-text)]">{to ? "Para" : "Una invitación para vos"}</p>
            {to ? (
              <p className="inv-serif mt-2 text-[clamp(1.75rem,8vw,2.5rem)] leading-tight text-[var(--inv-ink)]">
                {to}
              </p>
            ) : null}
          </div>

          <button
            type="button"
            className="sobre-escena mt-[18vh] cursor-pointer"
            aria-label={`Abrir la invitación de ${names}`}
            onClick={(e) => {
              e.stopPropagation();
              open();
            }}
          >
            <span className="sobre" aria-hidden>
              <span className="sobre-interior" />
              <span className="sobre-tarjeta">
                <span className="inv-kicker block text-[var(--inv-accent-text)]">{kicker}</span>
                <span className="inv-serif mt-3 block text-[1.85rem] leading-[1.05] text-[var(--inv-ink)]">
                  {partnerA && partnerB ? (
                    <>
                      {partnerA} <span className="inv-amp text-[var(--inv-accent)] italic">&amp;</span> {partnerB}
                    </>
                  ) : (
                    names
                  )}
                </span>
                <Ornament theme={theme} className="mx-auto mt-3 scale-75" />
                <span className="inv-serif mt-1 block text-base tracking-[0.12em] text-[var(--inv-ink)]">
                  {date}
                </span>
              </span>
              <span className="sobre-bolsillo">
                <svg viewBox="0 0 100 70" preserveAspectRatio="none" className="h-full w-full" fill="none">
                  {/* the creases where the side and bottom flaps meet */}
                  <path d="M0 0 50 38.5 100 0M0 70 43 34M100 70 57 34" stroke="var(--inv-env-crease)" strokeWidth="0.5" vectorEffect="non-scaling-stroke" />
                </svg>
              </span>
              {theme === "rustico" ? <span className="sobre-cordel" /> : null}
              <span className="sobre-solapa" />
              <span className="sobre-sello">
                <svg viewBox="0 0 64 64" className="h-full w-full">
                  {/* wax pools unevenly: a slightly irregular disc, then the stamped ring */}
                  <path
                    d="M32 2c6 0 9 3 14 4s10 4 12 9 3 9 3 15-1 11-4 15-6 8-11 10-9 4-14 4-10-1-15-3-8-6-11-10-5-9-5-15 1-11 4-15 6-8 11-10S26 2 32 2Z"
                    fill="var(--inv-wax)"
                  />
                  <circle cx="32" cy="32" r="21" fill="none" stroke="var(--inv-wax-hi)" strokeWidth="1.6" />
                  <circle cx="32" cy="32" r="17.5" fill="none" stroke="var(--inv-wax-hi)" strokeWidth="0.6" opacity="0.7" />
                </svg>
                <span className="sobre-iniciales inv-serif">{initials}</span>
              </span>
            </span>
          </button>

          <p className="sobre-pista mt-10 text-sm text-[var(--inv-ink-soft)]">Tocá el sobre para abrirlo</p>
        </div>
      ) : null}

      <div data-sobre={sealed ? "cerrado" : "abierto"} inert={sealed}>
        {children}
      </div>
    </>
  );
}
