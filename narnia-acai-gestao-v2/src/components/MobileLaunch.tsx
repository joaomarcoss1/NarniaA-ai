"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

export function MobileLaunch() {
  const [visible, setVisible] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 767px)").matches;
    const alreadyShown = sessionStorage.getItem("narnia-launch-shown");
    if (!mobile || alreadyShown) return;

    setVisible(true);
    sessionStorage.setItem("narnia-launch-shown", "1");

    const leaveTimer = window.setTimeout(() => setLeaving(true), 900);
    const hideTimer = window.setTimeout(() => setVisible(false), 1300);

    return () => {
      window.clearTimeout(leaveTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      className={`launch-screen ${leaving ? "launch-screen--leaving" : ""}`}
      aria-hidden="true"
    >
      <div className="launch-orb launch-orb--one" />
      <div className="launch-orb launch-orb--two" />
      <div className="relative flex flex-col items-center">
        <div className="launch-logo">
          <Image
            src="/brand/narnia-acai-icon.png"
            alt=""
            width={112}
            height={112}
            priority
            className="rounded-full"
          />
        </div>
        <div className="mt-5 text-center text-white">
          <p className="font-serif text-3xl font-bold tracking-wide">Nárnia Açaí</p>
          <p className="mt-1 text-xs font-semibold uppercase tracking-[0.34em] text-white/70">
            Gestão inteligente
          </p>
        </div>
        <div className="mt-8 h-1 w-24 overflow-hidden rounded-full bg-white/20">
          <div className="launch-progress h-full rounded-full bg-white" />
        </div>
      </div>
    </div>
  );
}
