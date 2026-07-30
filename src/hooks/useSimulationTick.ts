"use client";

import { useEffect, useRef } from "react";
import { usePlaybackStore } from "@/store/playbackStore";
import { useFlightDataStore } from "@/store/flightDataStore";

/**
 * Single source-of-truth animation loop.
 *
 * One `requestAnimationFrame` hook drives `currentTime` based on real elapsed
 * wall-clock time × `playbackSpeed`. All visual components subscribe to
 * `currentTime` from the playback store.
 *
 * Also enforces loop/clamp behavior at the end of the flight.
 */
export function useSimulationTick() {
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);

  useEffect(() => {
    const tick = (now: number) => {
      const playback = usePlaybackStore.getState();
      const flightData = useFlightDataStore.getState().data;

      if (playback.isPlaying && flightData && flightData.duration > 0) {
        const dt = lastFrameRef.current ? Math.min(now - lastFrameRef.current, 100) : 0;
        const newTime = playback.currentTime + (dt / 1000) * playback.playbackSpeed;
        const duration = flightData.duration;

        let finalTime = newTime;
        if (newTime >= duration) {
          if (playback.loop) {
            finalTime = newTime % duration;
          } else {
            finalTime = duration;
            usePlaybackStore.getState().pause();
          }
        } else if (newTime < 0) {
          finalTime = 0;
        }

        usePlaybackStore.setState({
          currentTime: finalTime,
          _lastWallMs: now,
        });
      }

      lastFrameRef.current = now;
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);
}
