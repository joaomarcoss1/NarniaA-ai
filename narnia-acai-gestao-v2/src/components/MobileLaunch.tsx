"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

export function MobileLaunch() {
  const [visible, setVisible] = useState(true);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const leaveTimer = window.setTimeout(() => setLeaving(true), 1050);
    const hideTimer = window.setTimeout(() => setVisible(false), 1450);
    return () => {
      window.clearTimeout(leaveTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div className={`launch-screen ${leaving ? "launch-screen--leaving" : ""}`} aria-label="Inicializando Nárnia Açaí Gestão" role="status">
      <div className="launch-backdrop" />
      <div className="launch-content">
        <div className="launch-brand">
          <Image
            src="/brand/narnia-acai-logo.png"
            alt="Nárnia Açaí"
            width={280}
            height={140}
            priority
            className="h-auto w-[min(72vw,280px)] object-contain"
          />
        </div>
        <div className="launch-copy">
          <p className="launch-title">Gestão inteligente</p>
          <p className="launch-subtitle">Organizando seu negócio com clareza e segurança</p>
        </div>
        <div className="launch-progress-track" aria-hidden="true">
          <div className="launch-progress" />
        </div>
      </div>
    </div>
  );
}
