"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { NODES, choicesFor, choose, mapLink, newRun } from "@/lib/neon/story";
import type { Run } from "@/lib/neon/story";
import type { World, XRMode } from "@/lib/neon/world";
import type { Synth } from "@/lib/neon/audio";
import css from "./neon.module.css";

export default function NeonTide() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<World | null>(null);
  const synth = useRef<Synth | null>(null);
  const story = useRef<HTMLDivElement>(null);
  const [run, setRun] = useState<Run>(newRun);
  const [ready, setReady] = useState(false);
  const [started, setStarted] = useState(false);
  const [crossing, setCrossing] = useState(false);
  const [muted, setMuted] = useState(false);
  const [modes, setModes] = useState<XRMode[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const node = NODES[run.node]!;
  const choices = choicesFor(run);

  const pick = useCallback((index: number) => {
    setRun((cur) => {
      const choice = choicesFor(cur)[index];
      if (choice) return choose(cur, choice);
      return NODES[cur.node]?.ending && index === 0 ? newRun() : cur;
    });
    synth.current?.chime();
  }, []);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const [{ World: Engine, xrModes }] = await Promise.all([import("@/lib/neon/world"), document.fonts.load("600 40px 'Josefin Sans'")]);
        if (!live || !canvas.current) return;
        world.current = new Engine(canvas.current, pick);
        setReady(true);
        setModes(await xrModes());
      } catch {
        if (live) setNotice("This browser could not start the 3D view, but you can still play the story.");
      }
    })();
    return () => {
      live = false;
      world.current?.dispose();
      world.current = null;
      synth.current?.dispose();
      synth.current = null;
    };
  }, [pick]);

  useEffect(() => {
    if (!ready) return;
    const labels = node.ending ? ["Ride again"] : choices.map((c) => c.label);
    world.current?.setPage(node.scene, { place: node.ending?.title ?? node.place, text: node.text, choices: labels });
    synth.current?.setScene(node.scene);
    // choices is derived from run
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, ready, started]);

  useEffect(() => {
    if (started) story.current?.focus({ preventScroll: true });
  }, [run, started]);

  const begin = async () => {
    setStarted(true);
    const motion = world.current?.enableMotion();
    try {
      const { Synth: Engine } = await import("@/lib/neon/audio");
      synth.current = new Engine();
      synth.current.setScene(node.scene);
    } catch {
      // No audio support: the ride works in silence.
    }
    await motion;
  };

  // On a flat screen, flash through the horizon between places.
  const tap = (index: number) => {
    if (crossing) return;
    const choice = choices[index];
    const moving = choice ? NODES[choice.to]?.scene !== node.scene : true;
    if (!moving) return pick(index);
    setCrossing(true);
    setTimeout(() => pick(index), 420);
    setTimeout(() => setCrossing(false), 560);
  };

  const enter = async (mode: XRMode) => {
    setNotice(null);
    try {
      await world.current?.enterXR(mode, () => setRun((r) => ({ ...r })));
    } catch {
      setNotice("The headset or AR view could not start. Check the browser's permission and try again.");
    }
  };

  const share = async (title: string) => {
    const data = { title: "Neon Tide: Miami 2084", text: `I got “${title}”. What will your Miami become?`, url: `${location.origin}/neon` };
    try {
      if (navigator.share) await navigator.share(data);
      else {
        await navigator.clipboard.writeText(`${data.text} ${data.url}`);
        setNotice("Link copied.");
      }
    } catch {
      // Closed the share sheet.
    }
  };

  return (
    <main className={css.app}>
      <canvas ref={canvas} className={css.view} aria-hidden="true" />
      <div className={`${css.flash} ${crossing ? css.flashOn : ""}`} aria-hidden="true" />

      {!started ? (
        <section className={css.title}>
          <h1><span>Neon</span><span>Tide</span></h1>
          <p className={css.year}>Miami, 2084</p>
          <p className={css.pitch}>The water rose. The city got brighter. You have one night to decide what it becomes.</p>
          <button className={css.go} onClick={begin}>Start the engine</button>
          <p className={css.hint}>Best with sound. Drag or move your phone to look around.</p>
        </section>
      ) : (
        <>
          <div className={css.tools}>
            <button onClick={() => { synth.current?.setMuted(!muted); setMuted(!muted); }} aria-pressed={muted}>{muted ? "Sound on" : "Sound off"}</button>
            {modes.includes("immersive-vr") && <button onClick={() => enter("immersive-vr")}>Enter VR</button>}
            {modes.includes("immersive-ar") && <button onClick={() => enter("immersive-ar")}>View in AR</button>}
          </div>
          <section className={css.story} ref={story} tabIndex={-1} aria-live="polite" key={run.node}>
            <h2 className={node.ending ? css.endTitle : css.place}>{node.ending?.title ?? node.place}</h2>
            <p>{node.text}</p>
            {node.ending ? (
              <>
                <h3>Go see it for real</h3>
                <ul className={css.stops}>
                  {node.ending.stops.map((s) => (
                    <li key={s.name}>
                      <a href={mapLink(s)} target="_blank" rel="noopener noreferrer">{s.name}</a>
                      <span>{s.why}</span>
                    </li>
                  ))}
                </ul>
                <div className={css.choices}>
                  <button onClick={() => tap(0)}>Ride again</button>
                  <button className={css.quiet} onClick={() => share(node.ending?.title ?? "")}>Share my ending</button>
                </div>
              </>
            ) : (
              <div className={css.choices}>
                {choices.map((c, i) => <button key={c.to} onClick={() => tap(i)}>{c.label}</button>)}
              </div>
            )}
          </section>
        </>
      )}
      {notice && <p className={css.notice} role="status">{notice}</p>}
    </main>
  );
}
