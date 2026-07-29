"use client";

import { useEffect } from "react";
import { useFlightDataStore } from "@/store/flightDataStore";
import { useSimulationTick } from "@/hooks/useSimulationTick";
import { UploadWizard } from "@/components/upload/UploadWizard";
import { SimulationView } from "@/components/simulation/SimulationView";

export default function Home() {
  // Mount the single shared simulation clock
  useSimulationTick();

  const hasData = useFlightDataStore((s) => !!s.data);

  // Force dark theme on body
  useEffect(() => {
    document.body.style.background = "#020617";
    document.body.style.color = "#e5e7eb";
  }, []);

  return hasData ? <SimulationView /> : <UploadWizard />;
}
