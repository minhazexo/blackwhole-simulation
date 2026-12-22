import type { ReactNode } from "react";

import { motion, AnimatePresence } from "framer-motion";
import { EyeOff, Pause, Play, RefreshCcw, Settings, X } from "lucide-react";
import { AudioControl } from "../AudioControl";
import { UserProfile } from "../UserProfile";
import type { SimulationParams } from "@/types/simulation";
import type { ControlTab } from "./controls";

export interface PanelChromeProps {
  showUI: boolean;
  isCompact: boolean;
  onCompactChange: (compact: boolean) => void;
  onToggleUI: (show: boolean) => void;
  activeTab: ControlTab;
  onTabChange: (tab: ControlTab) => void;
  calculatedRadii: {
    eventHorizon: number;
    photonSphere: number;
    isco: number;
  };
  params: SimulationParams;
  handleParamChange: (params: SimulationParams) => void;
  handleReset: () => void;
  isResetting: boolean;
  isCinematic?: boolean;
  audioPlaying?: boolean;
  audioVolume?: number;
  onAudioToggle?: () => void;
  onAudioVolumeChange?: (volume: number) => void;
  children: ReactNode;
}

export const PanelChrome = ({
  showUI,
  isCompact,
  onCompactChange,
  onToggleUI,
  activeTab,
  onTabChange,
  calculatedRadii,
  params,
  handleParamChange,
  handleReset,
  isResetting,
  isCinematic,
  audioPlaying,
  audioVolume,
  onAudioToggle,
  onAudioVolumeChange,
  children,
}: PanelChromeProps) => {
  return (
    <AnimatePresence mode="wait">
      {showUI &&
        (isCompact ? (
          /* --- COMPACT MODE: FLOATING ACCESS NODE --- */
          <motion.div
            key="compact-node"
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 20, opacity: 0 }}
            className="settings-node"
          >
            <UserProfile />
            <button
              onClick={() => onCompactChange(false)}
              title="Open Settings"
              aria-label="Open Settings"
            >
              <Settings size={19} />
              <span>Settings</span>
            </button>
          </motion.div>
        ) : (
          <div className="settings-layer">
            <motion.div
              key="full-system"
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              className="settings-panel"
              role="region"
              aria-label="Simulation settings"
            >
              <div className="settings-title">
                <h2>Simulation settings</h2>
                <button
                  onClick={() => onToggleUI(false)}
                  aria-label="Hide Control Panel"
                  title="Hide interface"
                >
                  <EyeOff size={17} />
                </button>
                <button
                  onClick={() => {
                    onCompactChange(true);
                    onTabChange("simulation");
                  }}
                  aria-label="Close settings"
                >
                  <X size={19} />
                </button>
              </div>
              <div className="settings-tabs">
                {(["simulation", "features", "performance"] as const).map(
                  (tab, i) => (
                    <button
                      key={tab}
                      aria-pressed={tab === activeTab}
                      onClick={() => onTabChange(tab)}
                    >
                      {["Physics", "Modules", "System"][i]}
                    </button>
                  ),
                )}
              </div>
              <div key={activeTab} className="settings-scroll custom-scrollbar">
                <div className="settings-radii">
                  {[
                    ["Horizon", calculatedRadii.eventHorizon],
                    ["Photon orbit", calculatedRadii.photonSphere],
                    ["Disk ISCO", calculatedRadii.isco],
                  ].map(([name, radius]) => (
                    <div key={name}>
                      <span>{name}</span>
                      {Number(radius).toFixed(2)} M
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 items-start gap-4">
                  {children}
                </div>
                {audioPlaying !== undefined && (
                  <div className="mt-4">
                    <AudioControl
                      isPlaying={audioPlaying}
                      volume={audioVolume ?? 0.5}
                      onToggle={onAudioToggle ?? (() => {})}
                      onVolumeChange={onAudioVolumeChange ?? (() => {})}
                    />
                  </div>
                )}
              </div>
              <div className="settings-footer">
                <button onClick={handleReset}>
                  <RefreshCcw
                    size={15}
                    className={isResetting ? "animate-spin" : ""}
                  />
                  {isCinematic ? "Abort" : "Reset"}
                </button>
                <button
                  onClick={() =>
                    handleParamChange({ ...params, paused: !params.paused })
                  }
                >
                  {params.paused ? <Play size={15} /> : <Pause size={15} />}
                  {params.paused ? "Resume" : "Pause"}
                </button>
                <button onClick={() => onCompactChange(true)}>Done</button>
              </div>
            </motion.div>
          </div>
        ))}
    </AnimatePresence>
  );
};
