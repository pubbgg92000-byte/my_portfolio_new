"use client";
import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Component, type ReactNode, Suspense, useEffect, useRef, useState } from "react";
import type { ComponentRef } from "react";
import { museumObject, type ObjectKey } from "./mansion-objects";
import { MuseumModel } from "./mansion-pedestals";
import styles from "./world.module.css";

class ViewerBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <p className={styles.viewerNote}>The 3D view could not load. Everything about this object is written below.</p> : this.props.children; }
}

/** Turntable for one museum object: drag, or use the two buttons or arrow keys. The world itself is paused meanwhile. */
export function ObjectViewer({ object }: { object: ObjectKey }) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const [spin, setSpin] = useState(true);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const sync = () => setHidden(document.hidden);
    sync(); document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
  const turn = (step: number) => {
    setSpin(false);
    controls.current?.setAzimuthalAngle(controls.current.getAzimuthalAngle() + step * Math.PI / 6);
  };
  const { title } = museumObject(object);
  return (
    <div className={styles.viewer} role="group" aria-label={`3D view of ${title.toLowerCase()}`}
      onKeyDown={(event) => { if (event.key === "ArrowLeft") turn(-1); else if (event.key === "ArrowRight") turn(1); else return; event.preventDefault(); }}>
      <ViewerBoundary key={object}>
        <Canvas dpr={[1, 1.75]} frameloop={hidden ? "never" : "always"} camera={{ position: [0, .55, 2.1], fov: 34 }} aria-hidden>
          <ambientLight intensity={.7} />
          <directionalLight position={[2, 4, 3]} intensity={2.2} />
          <Suspense fallback={null}>
            <group position-y={.09}><MuseumModel object={object} size={.95} centred /></group>
            <Environment resolution={64} frames={1}>
              <Lightformer intensity={3} position={[0, 4, 1]} rotation-x={Math.PI / 2} scale={[6, 4, 1]} />
              <Lightformer intensity={1.6} position={[-4, 1, 2]} rotation-y={Math.PI / 2} scale={[4, 3, 1]} color="#ffe6c0" />
              <Lightformer intensity={1.2} position={[4, 1, 2]} rotation-y={-Math.PI / 2} scale={[4, 3, 1]} color="#d6e8ff" />
            </Environment>
          </Suspense>
          <OrbitControls ref={controls} makeDefault autoRotate={spin} autoRotateSpeed={1.6} enablePan={false} minDistance={1.2} maxDistance={3} minPolarAngle={.5} maxPolarAngle={1.75} onStart={() => setSpin(false)} />
        </Canvas>
      </ViewerBoundary>
      <div className={styles.viewerButtons}>
        <button type="button" onClick={() => turn(-1)} aria-label="Turn left">←</button>
        <span>Drag to turn</span>
        <button type="button" onClick={() => turn(1)} aria-label="Turn right">→</button>
      </div>
    </div>
  );
}
