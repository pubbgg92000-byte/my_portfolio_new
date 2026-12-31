"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Pause, Play } from "lucide-react";

const places = [
  { id: "projects", title: "Project Avenue", text: "A display for every project" },
  { id: "hall", title: "Grand Hall", text: "Galleries on three floors" },
  { id: "city", title: "City streets", text: "Traffic, shops and a car to drive" },
  { id: "beach", title: "Beach and pier", text: "The contact booth by the sea" },
];

/** The 3D world on the home page: a film recorded in it, and four doors that open it at a place. */
export function WorldPreview() {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  /** Once the visitor has used the button, scrolling no longer starts or stops the film. */
  const chosen = useRef(false);

  const play = () => {
    const film = video.current;
    if (!film) return;
    // The file is asked for only when the film is about to be seen.
    if (!film.src) film.src = matchMedia("(max-width: 780px)").matches ? "/videos/world-phone-v1.mp4" : "/videos/world-v1.mp4";
    void film.play().catch(() => {});
  };

  useEffect(() => {
    const film = video.current;
    if (!film || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) film.pause();
      else if (!chosen.current) play();
    }, { threshold: .2 });
    seen.observe(film);
    return () => seen.disconnect();
  }, []);

  return (
    <section id="world" className="world-preview" aria-labelledby="world-title">
      <div className="world-film">
        <video ref={video} muted loop playsInline preload="none" poster="/images/3d/world-film-v1.webp" aria-hidden="true" tabIndex={-1} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
        <div className="world-film-copy">
          <h2 id="world-title">Walk through my work in 3D</h2>
          <p>Every project, skill and job has its own place in a mansion, a city and an island. Walk, drive or take the guided tour.</p>
          <a className="world-enter" href="/3d">Enter the 3D world <ArrowUpRight aria-hidden="true" /></a>
        </div>
        <button type="button" className="world-film-toggle" aria-label={playing ? "Pause the film" : "Play the film"} onClick={() => { chosen.current = true; if (playing) video.current?.pause(); else play(); }}>
          {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
        </button>
      </div>
      <ul className="world-places">
        {places.map(({ id, title, text }) => (
          <li key={id}>
            <a href={`/3d?place=${id}`}>
              <img src={`/images/3d/place-${id}-v1.webp`} alt="" width={640} height={400} loading="lazy" decoding="async" />
              <strong>{title}</strong>
              <span>{text}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
