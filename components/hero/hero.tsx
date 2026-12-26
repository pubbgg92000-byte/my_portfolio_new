"use client";

import type { CSSProperties } from "react";
import { useEffect, useRef, useState } from "react";
import { Box, ArrowDown, ArrowRight, Braces, Code2, Download, Github,
  Linkedin, Mail, PanelsTopLeft, Server, Sparkles, WandSparkles, } from "lucide-react";
import { SiteHeader, navSections } from "@/components/nav/site-header";

// GSAP is loaded after hydration so it stays out of the startup bundle.
type Gsap = typeof import("gsap")["default"];
type Tween = ReturnType<Gsap["to"]>;
type ScrollTriggerStatic = typeof import("gsap/ScrollTrigger")["ScrollTrigger"];
type ScrollTriggerInstance = InstanceType<ScrollTriggerStatic>;

const FRAME_COUNT = 150;
/** Every eighth frame loads first. The animation starts with those and gains the frames in between as they arrive. */
const FIRST_PASS = 8;
const frameOrder = Array.from({ length: FRAME_COUNT }, (_, i) => i).sort((a, b) => Number(a % FIRST_PASS > 0) - Number(b % FIRST_PASS > 0) || a - b);
const FIRST_FRAMES = Math.ceil(FRAME_COUNT / FIRST_PASS);
const FRAME_LOADERS = 6;
const VIDEO_START_PROGRESS = 0.58;
const HERO_FALLBACK_DELAY = 1800;
const MOBILE_QUERY = "(max-width: 780px)";
const dynamicWords = [
  "Frontend",
  "Responsive",
  "Modern",
  "Reusable",
  "Automation",
  "Accessible",
  "Scalable",
  "Interactive",
  "Creative",
  "Digital",
];

const tech = [
  { name: "React", icon: Sparkles }, { name: "Next.js", icon: PanelsTopLeft },
  { name: "TypeScript", icon: Braces }, { name: "GSAP", icon: WandSparkles },
  { name: "Node.js", icon: Server }, { name: "AI Tools", icon: Code2 },
];


export function Hero() {
  const root = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [activeSection, setActiveSection] = useState("home");
  const [frameLoadProgress, setFrameLoadProgress] = useState(0);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    let disposed = false;

    const setup = (gsap: Gsap, ScrollTrigger: ScrollTriggerStatic): (() => void) | undefined => {
    const scope = root.current;
    const canvas = canvasRef.current;
    const video = videoRef.current;
    const context = canvas?.getContext("2d");
    if (!scope || !canvas || !context || !video) return;

    const images: HTMLImageElement[] = new Array(FRAME_COUNT);
    const playhead = { frame: 0 };
    let cancelled = false;
    let introStarted = false;
    let activeWordIndex = 0;
    let idleTween: Tween | null = null;
    let scrollTween: Tween | null = null;
    let projectTrigger: ScrollTriggerInstance | null = null;
    let fallbackTimer: number | null = null;
    let resizeTimer: number | null = null;
    let usingLoadVideo = false;
    let loadedFrames = 0;
    const navTriggers: ScrollTriggerInstance[] = [];
    const mobileMotion = window.matchMedia(MOBILE_QUERY).matches;

    const setActiveNav = (section: string) => {
      setActiveSection((current) => (current === section ? current : section));
    };

    const render = () => {
      const requested = Math.round(playhead.frame);
      let image = images[requested];
      if (!image?.complete || !image.naturalWidth) {
        for (let offset = 1; offset < FRAME_COUNT; offset += 1) {
          const fallback = images[(requested - offset + FRAME_COUNT) % FRAME_COUNT];
          if (fallback?.complete && fallback.naturalWidth) { image = fallback; break; }
        }
      }
      if (!image?.naturalWidth) return;
      canvas.dataset.frame = String(requested);
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== width * ratio || canvas.height !== height * ratio) {
        canvas.width = width * ratio;
        canvas.height = height * ratio;
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
      const drawWidth = image.naturalWidth * scale;
      const drawHeight = image.naturalHeight * scale;
      context.drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
    };

    const playHeroVideo = () => {
      video.muted = true;
      video.playsInline = true;
      const request = video.play();
      if (request) void request.catch(() => undefined);
    };

    const setVideoMode = (active: boolean, fallback = false) => {
      usingLoadVideo = active && fallback;
      scope.classList.toggle("hero-video-segment-active", active && !fallback);
      scope.classList.toggle("hero-video-fallback-active", active && fallback);
      if (active) {
        playHeroVideo();
      } else {
        video.pause();
        video.currentTime = 0;
      }
    };

    const getWordStep = () => {
      const word = scope.querySelector<HTMLElement>(".dynamic-word-track strong");
      return word?.offsetHeight || 0;
    };

    const createScrollStory = () => {
      if (cancelled || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const mobileStory = mobileMotion;
      if (!mobileStory) {
        idleTween = gsap.to(playhead, { frame: 69, duration: 4.5, ease: "sine.inOut", yoyo: true, repeat: -1, onUpdate: render });
      }
      gsap.set(".dynamic-word-track", { y: 0 });
      gsap.set(".dynamic-word-mask", { clipPath: "none", y: 0 });
      gsap.set(".line-experiences", { clipPath: "none", y: 0 });
      scrollTween = gsap.to({}, {
        ease: "none",
        scrollTrigger: {
          trigger: ".hero-stage",
          start: "top top",
          end: mobileStory ? "+=1050" : "+=2200",
          scrub: mobileStory ? .65 : 1.05,
          pin: true,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: ({ progress }) => {
            const isMobile = mobileStory;
            if (mobileMotion) {
              setVideoMode(true);
              gsap.set(".scroll-hint", { opacity: progress < .02 ? 1 : 0 });
              return;
            }
            const frameProgress = gsap.utils.clamp(0, 1, progress / VIDEO_START_PROGRESS);
            playhead.frame = frameProgress * (FRAME_COUNT - 1);
            render();
            setVideoMode(progress >= VIDEO_START_PROGRESS);
            if (progress > .005) idleTween?.pause(); else idleTween?.play();
            if (progress < 1) setActiveNav("home");
            const railProgress = gsap.utils.clamp(0, 1, progress);
            const nextWordIndex = Math.min(
              dynamicWords.length - 1,
              Math.floor(railProgress * (dynamicWords.length - 0.001)),
            );
            if (nextWordIndex !== activeWordIndex) {
              const direction = nextWordIndex > activeWordIndex ? 1 : -1;
              activeWordIndex = nextWordIndex;
              gsap.to(".dynamic-word-track", {
                y: -getWordStep() * activeWordIndex,
                duration: .6,
                ease: "power4.out",
                overwrite: true,
              });
              gsap.fromTo(".hero-figure", {
                rotate: direction * .22,
                y: direction * -4,
              }, {
                rotate: 0,
                y: 0,
                duration: .72,
                ease: "power4.out",
                overwrite: "auto",
              });
              gsap.fromTo(".chest-glow", {
                opacity: .8,
                scale: 1.16,
              }, {
                opacity: .42,
                scale: 1,
                duration: .68,
                ease: "power4.out",
                overwrite: "auto",
              });
            }
            const textFade = gsap.utils.clamp(0, 1, (progress - .9) / .1);
            gsap.set(".hero-content", {
              opacity: isMobile ? 1 : 1 - textFade * .72,
              y: isMobile ? 0 : -18 * textFade,
            });
            gsap.set(".tech-dock", {
              opacity: isMobile ? 1 : 1 - textFade * .82,
            });
            gsap.set(".scroll-hint", { opacity: progress < .02 ? 1 : 0 });
            const figureFade = gsap.utils.clamp(0, 1, (progress - .82) / .18);
            gsap.set(".hero-figure", {
              x: isMobile ? 0 : progress > .15 ? Math.min(20, (progress - .15) * 60) : 0,
              scale: isMobile ? 1 : progress > .4 ? 1 - Math.min(.08, (progress - .4) * .14) : 1,
              opacity: isMobile ? 1 : progress > .82 ? 1 - figureFade * .78 : 1,
            });
          },
        },
      });
      projectTrigger = ScrollTrigger.create({
        trigger: ".featured-projects",
        start: "top 82%",
        once: true,
        onEnter: () => gsap.fromTo(".project-row", { clipPath: "inset(0 0 100% 0)", y: 30 }, { clipPath: "inset(0 0 0% 0)", y: 0, duration: 1, stagger: .12, ease: "power3.out" }),
      });
      const projectsSection = document.getElementById("projects");
      if (projectsSection) {
        navTriggers.push(ScrollTrigger.create({
          trigger: projectsSection,
          start: "top 62%",
          end: "bottom 38%",
          onEnter: () => setActiveNav("projects"),
          onEnterBack: () => setActiveNav("projects"),
          onLeaveBack: () => setActiveNav("home"),
        }));
      }
      navSections
        .map(({ section }) => section)
        .filter((section) => section !== "home" && section !== "projects")
        .forEach((section) => {
          const element = document.getElementById(section);
          if (!element) return;
          navTriggers.push(ScrollTrigger.create({
            trigger: element,
            start: "top 62%",
            end: "bottom 38%",
            onEnter: () => setActiveNav(section),
            onEnterBack: () => setActiveNav(section),
          }));
        });
    };

    const startIntro = () => {
      if (introStarted || cancelled) return;
      introStarted = true;
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
      setFrameLoadProgress(100);
      usingLoadVideo = false;
      setVideoMode(mobileMotion || (window.scrollY > 0 && (scrollTween?.scrollTrigger?.progress ?? 0) >= VIDEO_START_PROGRESS));
      canvas.classList.add("ready");
      render();
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        render();
        window.dispatchEvent(new CustomEvent("heroFramesReady"));
        return;
      }
      if (mobileMotion) {
        window.requestAnimationFrame(() => {
          ScrollTrigger.refresh(true);
          window.dispatchEvent(new CustomEvent("heroFramesReady"));
        });
        return;
      }
      createScrollStory();
      window.requestAnimationFrame(() => {
        ScrollTrigger.refresh(true);
        window.dispatchEvent(new CustomEvent("heroFramesReady"));
      });
    };

    fallbackTimer = window.setTimeout(() => {
      if (introStarted || cancelled) return;
      setVideoMode(true, true);
      if (mobileMotion) startIntro();
    }, HERO_FALLBACK_DELAY);

    if (mobileMotion) {
      startIntro();
      return () => {
        cancelled = true;
        if (fallbackTimer) window.clearTimeout(fallbackTimer);
        idleTween?.kill(); projectTrigger?.kill();
        navTriggers.forEach((trigger) => trigger.kill());
        scrollTween?.scrollTrigger?.kill(); scrollTween?.kill();
        video.pause();
      };
    }

    let nextFrame = 0;
    const loadFrame = (index: number) => new Promise<void>((resolve) => {
      const markFrameDone = () => {
        loadedFrames += 1;
        if (loadedFrames <= FIRST_FRAMES) setFrameLoadProgress(Math.round((loadedFrames / FIRST_FRAMES) * 100));
        if (loadedFrames === FIRST_FRAMES && !cancelled) startIntro();
        resolve();
      };
      const image = new Image();
      image.decoding = "async";
      image.fetchPriority = index === 0 ? "high" : "low";
      image.onload = () => {
        images[index] = image;
        if (!cancelled && index === 0 && !usingLoadVideo) render();
        markFrameDone();
      };
      image.onerror = () => markFrameDone();
      image.src = `/images/hero-v2/frame_${String(index).padStart(6, "0")}.webp`;
    });
    const loadWorker = async () => {
      while (!cancelled) {
        const index = frameOrder[nextFrame];
        nextFrame += 1;
        if (index === undefined) return;
        await loadFrame(index);
      }
    };
    for (let i = 0; i < FRAME_LOADERS; i += 1) void loadWorker();

    const moveX = gsap.quickTo(canvas, "x", { duration: .6, ease: "power2.out" });
    const moveY = gsap.quickTo(canvas, "y", { duration: .6, ease: "power2.out" });
    const onPointerMove = (event: PointerEvent) => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      moveX((event.clientX / window.innerWidth - .5) * 8);
      moveY((event.clientY / window.innerHeight - .5) * 8);
      gsap.set(".cursor-ring", { x: event.clientX, y: event.clientY });
    };
    window.addEventListener("pointermove", onPointerMove);
    const onResize = () => {
      render();
      if (resizeTimer) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        gsap.set(canvas, { x: 0, y: 0 });
        ScrollTrigger.refresh(true);
        render();
      }, 140);
    };
    window.addEventListener("resize", onResize);
    return () => {
      cancelled = true;
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
      if (resizeTimer) window.clearTimeout(resizeTimer);
      idleTween?.kill(); projectTrigger?.kill();
      navTriggers.forEach((trigger) => trigger.kill());
      scrollTween?.scrollTrigger?.kill(); scrollTween?.kill();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", onResize);
    };
    };

    void Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(([gsapModule, triggerModule]) => {
      if (disposed) return;
      gsapModule.default.registerPlugin(triggerModule.ScrollTrigger);
      cleanup = setup(gsapModule.default, triggerModule.ScrollTrigger);
    });

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, []);

  return (
    <main ref={root} className="portfolio-hero">
      <a className="skip-link" href="#projects">Skip hero animation</a>
      <div className="cursor-ring" aria-hidden="true" />
      <SiteHeader activeSection={activeSection} />

      <section id="home" className="hero-stage" aria-labelledby="hero-title">
        <div className="ambient-rings" aria-hidden="true" />
        <div className="chest-glow" aria-hidden="true" />
        <div className="hero-figure" role="img" aria-label="Animated robot outlined in glowing orange lines">
          {/* First frame as a real image: paints before any script runs, so it is the LCP element. */}
          <img
            className="hero-poster"
            src="/images/hero-v2/frame_000000.webp"
            alt=""
            width={1280}
            height={720}
            fetchPriority="high"
            decoding="async"
          />
          <canvas ref={canvasRef} />
          <video
            ref={videoRef}
            src="/videos/hero-v2.mp4"
            muted
            playsInline
            loop
            preload="metadata"
            aria-hidden="true"
          />
        </div>
        <div
          className="hero-loader"
          role="progressbar"
          aria-label="Loading hero animation"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={frameLoadProgress}
          data-loaded={frameLoadProgress >= 100}
          style={{ "--hero-load-progress": `${frameLoadProgress}%` } as CSSProperties}
        >
          <span>Arvind</span>
          <strong>Software Developer</strong>
          <em>Loading... {frameLoadProgress}%</em>
          <i />
        </div>

        <div className="hero-content">
          <p data-boot className="hero-label"><i /> Frontend developer</p>
          <h1 id="hero-title">
            <span className="sr-only">Building frontend experiences</span>
            <span className="line-building" aria-hidden="true">Building</span>
            <span className="dynamic-word-mask" aria-hidden="true">
              <span className="dynamic-word-track">
                {dynamicWords.map((word) => <strong key={word}>{word}</strong>)}
              </span>
            </span>
            <span className="line-experiences" aria-hidden="true">Experiences</span>
          </h1>
          <p data-boot className="hero-summary">I design and build polished product interfaces, internal tools, business websites, and modern frontend experiences—with practical automation support and scalable engineering.</p>
          <div className="hero-actions"><a data-boot className="hero-button primary" href="#projects">View selected work <ArrowRight /></a><a data-boot className="hero-button secondary" href="/3d">Explore my 3D city <Box /></a><a data-boot className="hero-button secondary" href="/resume.pdf" download>Download résumé <Download /></a></div>
          <div data-boot className="hero-socials"><span>Find me on</span><a href="https://github.com/pubbgg92000-byte" target="_blank" rel="noreferrer" aria-label="GitHub"><Github /></a><a href="https://www.linkedin.com/in/mangalarapu-arvind-dev/" target="_blank" rel="noreferrer" aria-label="LinkedIn"><Linkedin /></a><a href="mailto:mangalarapuarvind@gmail.com" aria-label="Email"><Mail /></a></div>
        </div>

        <div data-boot className="tech-dock"><p>Core technologies</p>{tech.map(({ name, icon: Icon }) => <div key={name}><Icon aria-hidden="true" /><span>{name}</span></div>)}</div>
        <a data-boot className="scroll-hint" href="#projects"><ArrowDown /> Scroll to activate</a>
      </section>
    </main>
  );
}
