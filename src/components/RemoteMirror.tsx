import React, { useState, useEffect, useRef } from "react";
import { Device, DeviceDetails } from "../types";
import {
  Smartphone,
  RotateCcw,
  Volume2,
  VolumeX,
  Volume1,
  Power,
  Home,
  CornerDownLeft,
  ArrowLeft,
  ChevronsUp,
  ChevronsDown,
  ChevronsLeft,
  ChevronsRight,
  Keyboard,
  MousePointer,
  RefreshCw,
  Clock,
  Battery,
  Maximize2,
  Zap
} from "lucide-react";

interface RemoteMirrorProps {
  device: Device;
}

export default function RemoteMirror({ device }: RemoteMirrorProps) {
  const [details, setDetails] = useState<DeviceDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [screenshotToken, setScreenshotToken] = useState(Date.now());
  const [screenshotError, setScreenshotError] = useState(false);
  const [autoRefreshRate, setAutoRefreshRate] = useState<number>(3000); // in ms, 0 = off
  const [inputText, setInputText] = useState("");
  const [tapX, setTapX] = useState("");
  const [tapY, setTapY] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [swipeDuration, setSwipeDuration] = useState("300");

  const imageRef = useRef<HTMLImageElement>(null);
  const refreshIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Fetch Device Details
  const fetchDetails = async () => {
    setLoadingDetails(true);
    try {
      const res = await fetch(`/api/device/${device.serial}/details`);
      const data = await res.json();
      if (data.success) {
        setDetails(data.details);
      }
    } catch (err) {
      console.error("Failed to fetch device details", err);
    } finally {
      setLoadingDetails(false);
    }
  };

  useEffect(() => {
    fetchDetails();
  }, [device.serial]);

  // Handle auto-refresh of screenshot
  useEffect(() => {
    if (refreshIntervalRef.current) {
      clearInterval(refreshIntervalRef.current);
    }

    if (autoRefreshRate > 0) {
      refreshIntervalRef.current = setInterval(() => {
        setScreenshotToken(Date.now());
      }, autoRefreshRate);
    }

    return () => {
      if (refreshIntervalRef.current) {
        clearInterval(refreshIntervalRef.current);
      }
    };
  }, [autoRefreshRate, device.serial]);

  // Force Screenshot Refresh
  const refreshScreenshot = () => {
    setScreenshotToken(Date.now());
    setScreenshotError(false);
  };

  // Run general adb action helper
  const sendKeyEvent = async (keycode: number) => {
    setActionLoading(true);
    try {
      await fetch(`/api/device/${device.serial}/keyevent`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keycode })
      });
      // Short delay, then trigger screen refresh
      setTimeout(refreshScreenshot, 500);
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  };

  // Send typed text to device
  const handleTypeText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText) return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/device/${device.serial}/text`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: inputText })
      });
      const data = await res.json();
      if (data.success) {
        setInputText("");
        setTimeout(refreshScreenshot, 500);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  };

  // Perform a tap coordinates action
  const handleTapCoordinates = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!tapX || !tapY) return;
    setActionLoading(true);
    try {
      await fetch(`/api/device/${device.serial}/tap`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ x: parseInt(tapX), y: parseInt(tapY) })
      });
      setTimeout(refreshScreenshot, 500);
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  };

  // Perform a visual touch screen tap
  const handleScreenClick = async (e: React.MouseEvent<HTMLImageElement>) => {
    if (!imageRef.current || !details || details.resolution === "Unknown") return;

    const rect = imageRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    const displayedWidth = rect.width;
    const displayedHeight = rect.height;

    // Parse device size: e.g. "1080x2400"
    const sizeParts = details.resolution.split("x");
    if (sizeParts.length !== 2) return;

    const physicalWidth = parseInt(sizeParts[0].trim());
    const physicalHeight = parseInt(sizeParts[1].trim());

    if (isNaN(physicalWidth) || isNaN(physicalHeight)) return;

    // Calculate actual screen coordinate
    const actualX = Math.round((clickX / displayedWidth) * physicalWidth);
    const actualY = Math.round((clickY / displayedHeight) * physicalHeight);

    // Fill the inputs in case they want to reuse them
    setTapX(actualX.toString());
    setTapY(actualY.toString());

    setActionLoading(true);
    try {
      await fetch(`/api/device/${device.serial}/tap`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ x: actualX, y: actualY })
      });
      // Quick refresh screencap
      setTimeout(refreshScreenshot, 400);
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  };

  // Perform Swipe
  const handleSwipe = async (direction: "up" | "down" | "left" | "right") => {
    if (!details || details.resolution === "Unknown") return;

    const sizeParts = details.resolution.split("x");
    if (sizeParts.length !== 2) return;

    const width = parseInt(sizeParts[0].trim());
    const height = parseInt(sizeParts[1].trim());

    if (isNaN(width) || isNaN(height)) return;

    let x1 = 0, y1 = 0, x2 = 0, y2 = 0;

    // Standard margins for swiping within safe bounds
    const midX = Math.round(width / 2);
    const midY = Math.round(height / 2);

    if (direction === "up") {
      x1 = midX;
      y1 = Math.round(height * 0.75);
      x2 = midX;
      y2 = Math.round(height * 0.25);
    } else if (direction === "down") {
      x1 = midX;
      y1 = Math.round(height * 0.25);
      x2 = midX;
      y2 = Math.round(height * 0.75);
    } else if (direction === "left") {
      x1 = Math.round(width * 0.85);
      y1 = midY;
      x2 = Math.round(width * 0.15);
      y2 = midY;
    } else if (direction === "right") {
      x1 = Math.round(width * 0.15);
      y1 = midY;
      x2 = Math.round(width * 0.85);
      y2 = midY;
    }

    setActionLoading(true);
    try {
      await fetch(`/api/device/${device.serial}/swipe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          x1,
          y1,
          x2,
          y2,
          duration: parseInt(swipeDuration) || 300
        })
      });
      setTimeout(refreshScreenshot, 600);
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  };

  const screenshotUrl = `/api/device/${device.serial}/screenshot?t=${screenshotToken}`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-slate-100">
      {/* LEFT: Mirror View Screen (takes 5 cols) */}
      <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col items-center">
        <div className="w-full flex items-center justify-between mb-3.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-indigo-400 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5" /> Interactive Screen Mirror
          </span>
          <div className="flex items-center gap-2">
            <select
              value={autoRefreshRate}
              onChange={(e) => setAutoRefreshRate(parseInt(e.target.value))}
              className="bg-slate-950 border border-slate-800 text-slate-300 text-[11px] rounded px-2 py-1 focus:outline-none focus:border-indigo-500 font-medium"
            >
              <option value="0">Manual Refresh Only</option>
              <option value="1500">Auto Refresh: Fast (1.5s)</option>
              <option value="3000">Auto Refresh: Med (3s)</option>
              <option value="6000">Auto Refresh: Slow (6s)</option>
            </select>
            <button
              onClick={refreshScreenshot}
              className="p-1.5 hover:bg-slate-800 rounded text-slate-400 hover:text-white transition-all"
              title="Refresh Screen Capture"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Outer Phone Mockup Frame */}
        <div className="relative bg-slate-950 border-[10px] border-slate-800 rounded-[36px] w-[300px] h-[600px] shadow-2xl flex flex-col overflow-hidden">
          {/* Top Speaker Notch */}
          <div className="absolute top-2 left-1/2 -translate-x-1/2 w-28 h-4 bg-slate-800 rounded-full z-10 flex items-center justify-center">
            <div className="w-10 h-1 bg-slate-950 rounded-full" />
          </div>

          {/* Actual Screen content */}
          <div className="flex-1 w-full h-full relative overflow-hidden bg-slate-900 flex items-center justify-center">
            {screenshotError ? (
              <div className="p-4 text-center text-xs text-slate-500 max-w-[80%]">
                <Smartphone className="w-8 h-8 mx-auto mb-2 text-slate-600" />
                Failed to stream screenshot.<br />Ensure Wireless Debugging is authorized and active on the device.
              </div>
            ) : (
              <img
                ref={imageRef}
                src={screenshotUrl}
                alt="Android Screen Mirror"
                className="w-full h-full object-contain cursor-crosshair hover:brightness-105 transition-all select-none"
                onClick={handleScreenClick}
                onError={() => setScreenshotError(true)}
              />
            )}
          </div>

          {/* Bottom Bar pill */}
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-24 h-1 bg-slate-700 rounded-full z-10 cursor-pointer hover:bg-slate-500 transition-all" onClick={() => sendKeyEvent(3)} />
        </div>

        <span className="text-[10px] text-slate-500 mt-3 text-center">
          💡 Click directly on the phone screen mirror to perform a tap!
        </span>
      </div>

      {/* RIGHT: Remote Controls Console (takes 7 cols) */}
      <div className="lg:col-span-7 flex flex-col gap-6">
        {/* Device Information Summary */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-3">Device Properties</h3>
          {loadingDetails ? (
            <div className="text-center py-4 text-sm text-slate-500 flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-indigo-400" /> Fetching device parameters...
            </div>
          ) : details ? (
            <div className="grid grid-cols-2 gap-x-4 gap-y-3.5 text-xs">
              <div className="flex justify-between border-b border-slate-800/50 pb-1.5">
                <span className="text-slate-400">Model Name:</span>
                <span className="font-semibold text-slate-200">{details.model}</span>
              </div>
              <div className="flex justify-between border-b border-slate-800/50 pb-1.5">
                <span className="text-slate-400">Manufacturer:</span>
                <span className="font-semibold text-slate-200 capitalize">{details.manufacturer}</span>
              </div>
              <div className="flex justify-between border-b border-slate-800/50 pb-1.5">
                <span className="text-slate-400">Android OS:</span>
                <span className="font-semibold text-slate-200">Release {details.androidVersion} (API {details.sdkLevel})</span>
              </div>
              <div className="flex justify-between border-b border-slate-800/50 pb-1.5">
                <span className="text-slate-400">Screen Size:</span>
                <span className="font-semibold text-slate-200 font-mono">{details.resolution}</span>
              </div>
              <div className="col-span-2 flex justify-between pt-0.5 items-center">
                <span className="text-slate-400">Battery Level:</span>
                <span className="flex items-center gap-1 font-semibold text-emerald-400">
                  <Battery className="w-4 h-4" /> {details.battery}
                </span>
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-500">Failed to fetch properties. Ensure the adb server can connect.</div>
          )}
        </div>

        {/* Hardware Control Buttons Pad */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-4">Hardware remote keys</h3>
          
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-5">
            <button
              onClick={() => sendKeyEvent(26)}
              className="py-2.5 bg-slate-950 border border-slate-800 rounded-lg hover:bg-slate-800/50 hover:border-slate-700 text-xs font-medium flex items-center justify-center gap-2 transition-all active:scale-95"
            >
              <Power className="w-3.5 h-3.5 text-rose-400" />
              Power Key
            </button>
            <button
              onClick={() => sendKeyEvent(3)}
              className="py-2.5 bg-slate-950 border border-slate-800 rounded-lg hover:bg-slate-800/50 hover:border-slate-700 text-xs font-medium flex items-center justify-center gap-2 transition-all active:scale-95"
            >
              <Home className="w-3.5 h-3.5 text-indigo-400" />
              Home Key
            </button>
            <button
              onClick={() => sendKeyEvent(4)}
              className="py-2.5 bg-slate-950 border border-slate-800 rounded-lg hover:bg-slate-800/50 hover:border-slate-700 text-xs font-medium flex items-center justify-center gap-2 transition-all active:scale-95"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-amber-400" />
              Back Key
            </button>
            <button
              onClick={() => sendKeyEvent(82)}
              className="py-2.5 bg-slate-950 border border-slate-800 rounded-lg hover:bg-slate-800/50 hover:border-slate-700 text-xs font-medium flex items-center justify-center gap-2 transition-all active:scale-95"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
              App Switcher
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* D-Pad controls */}
            <div className="bg-slate-950 border border-slate-800/60 rounded-xl p-4 flex flex-col items-center">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-3 block">D-PAD Directional Pad</span>
              <div className="grid grid-cols-3 gap-1.5 w-36 h-36 relative">
                <div />
                <button
                  onClick={() => sendKeyEvent(19)}
                  className="bg-slate-900 border border-slate-800 hover:bg-slate-800 rounded-md flex items-center justify-center transition-all"
                  title="Up"
                >
                  <ChevronsUp className="w-4 h-4" />
                </button>
                <div />

                <button
                  onClick={() => sendKeyEvent(21)}
                  className="bg-slate-900 border border-slate-800 hover:bg-slate-800 rounded-md flex items-center justify-center transition-all"
                  title="Left"
                >
                  <ChevronsLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => sendKeyEvent(66)}
                  className="bg-indigo-600/20 border border-indigo-500/30 hover:bg-indigo-600/40 rounded-md text-xs font-bold text-indigo-400 flex items-center justify-center transition-all"
                  title="Enter / OK"
                >
                  OK
                </button>
                <button
                  onClick={() => sendKeyEvent(22)}
                  className="bg-slate-900 border border-slate-800 hover:bg-slate-800 rounded-md flex items-center justify-center transition-all"
                  title="Right"
                >
                  <ChevronsRight className="w-4 h-4" />
                </button>

                <div />
                <button
                  onClick={() => sendKeyEvent(20)}
                  className="bg-slate-900 border border-slate-800 hover:bg-slate-800 rounded-md flex items-center justify-center transition-all"
                  title="Down"
                >
                  <ChevronsDown className="w-4 h-4" />
                </button>
                <div />
              </div>
            </div>

            {/* Quick Swipe & Volume */}
            <div className="space-y-4">
              <div className="bg-slate-950 border border-slate-800/60 rounded-xl p-4">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-2.5 block">Trigger Scroll / Swipe Gesture</span>
                <div className="flex items-center gap-1.5 justify-around">
                  <button
                    onClick={() => handleSwipe("up")}
                    className="p-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg text-xs"
                    title="Swipe Up (Scroll Down)"
                  >
                    Swipe Up
                  </button>
                  <button
                    onClick={() => handleSwipe("down")}
                    className="p-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg text-xs"
                    title="Swipe Down (Scroll Up)"
                  >
                    Swipe Down
                  </button>
                  <button
                    onClick={() => handleSwipe("left")}
                    className="p-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg text-xs"
                    title="Swipe Left"
                  >
                    Swipe Left
                  </button>
                  <button
                    onClick={() => handleSwipe("right")}
                    className="p-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg text-xs"
                    title="Swipe Right"
                  >
                    Swipe Right
                  </button>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs px-1 text-slate-400">
                  <span>Swipe Speed (ms):</span>
                  <input
                    type="number"
                    value={swipeDuration}
                    onChange={(e) => setSwipeDuration(e.target.value)}
                    className="w-16 bg-slate-900 border border-slate-800 text-center rounded text-slate-100 py-0.5 text-xs focus:outline-none"
                  />
                </div>
              </div>

              {/* Volume Controls */}
              <div className="bg-slate-950 border border-slate-800/60 rounded-xl p-4 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Volume</span>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => sendKeyEvent(164)}
                    className="p-2 bg-slate-900 border border-slate-800 hover:bg-slate-800 rounded text-slate-400 hover:text-rose-400 transition-all"
                    title="Mute Volume"
                  >
                    <VolumeX className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => sendKeyEvent(25)}
                    className="p-2 bg-slate-900 border border-slate-800 hover:bg-slate-800 rounded text-slate-400 hover:text-white transition-all"
                    title="Volume Down"
                  >
                    <Volume1 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => sendKeyEvent(24)}
                    className="p-2 bg-slate-900 border border-slate-800 hover:bg-slate-800 rounded text-slate-400 hover:text-white transition-all"
                    title="Volume Up"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Text Input Simulation Panel */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-3.5">Typing Emulator</h3>
          <form onSubmit={handleTypeText} className="flex gap-2.5">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Type message to write on phone keyboard..."
              className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-all"
            />
            <button
              type="submit"
              disabled={actionLoading || !inputText}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-lg text-sm transition-all disabled:opacity-40 flex items-center gap-1.5"
            >
              <Keyboard className="w-4 h-4" />
              Send Text
            </button>
          </form>
          <span className="text-[10px] text-slate-500 mt-2 block">
            ⚠️ Standard keyboard typing will inject text directly into whatever text-field currently has focus.
          </span>
        </div>

        {/* Manual Tap Panel */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-3.5">Manual Tap Coordinates</h3>
          <form onSubmit={handleTapCoordinates} className="grid grid-cols-3 gap-2.5">
            <div>
              <input
                type="number"
                value={tapX}
                onChange={(e) => setTapX(e.target.value)}
                placeholder="X coordinate"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-all"
                required
              />
            </div>
            <div>
              <input
                type="number"
                value={tapY}
                onChange={(e) => setTapY(e.target.value)}
                placeholder="Y coordinate"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-all"
                required
              />
            </div>
            <button
              type="submit"
              disabled={actionLoading || !tapX || !tapY}
              className="py-2 bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-100 font-medium rounded-lg text-xs transition-all disabled:opacity-40 flex items-center justify-center gap-1.5"
            >
              <MousePointer className="w-3.5 h-3.5" />
              Trigger Tap
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
