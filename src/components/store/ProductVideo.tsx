"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import type { Video } from "@/lib/videos";

// Só carrega e toca quando aparece na tela: a página tem uma versão pro celular e outra
// pro computador, e a que está escondida não baixa o vídeo.
export function ProductVideo({ video, name }: { video: Video; name: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const pausadoPelaCliente = useRef(false);
  const [tocando, setTocando] = useState(false);

  // iPhone em modo de pouca energia recusa o play automático: a cliente toca no botão
  const tocar = () => ref.current?.play().catch(() => {});

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.muted = true; // sem isto o navegador pode barrar o play automático
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) pausadoPelaCliente.current = true;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.5) el.pause();
        else if (!pausadoPelaCliente.current) tocar();
      },
      { threshold: 0.5 }
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      el.pause();
    };
  }, []);

  const alternar = () => {
    pausadoPelaCliente.current = tocando;
    if (tocando) ref.current?.pause();
    else tocar();
  };

  return (
    <div className="pdp-video-wrap">
      <video
        ref={ref}
        className="pdp-video"
        src={video.src}
        poster={video.poster}
        aria-label={`Vídeo: ${name}`}
        onPlay={() => setTocando(true)}
        onPause={() => setTocando(false)}
        preload="none"
        muted
        loop
        playsInline
      />
      <button
        type="button"
        className="pdp-video-btn"
        onClick={alternar}
        aria-label={tocando ? "Pausar vídeo" : "Tocar vídeo"}
      >
        {tocando ? <Pause size={15} /> : <Play size={15} />}
      </button>
    </div>
  );
}
