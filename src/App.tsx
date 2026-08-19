/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from "react";
import { Device } from "./types";
import DeviceSelector from "./components/DeviceSelector";
import RemoteMirror from "./components/RemoteMirror";
import ShellConsole from "./components/ShellConsole";
import AppManager from "./components/AppManager";
import FileManager from "./components/FileManager";
import LogcatViewer from "./components/LogcatViewer";
import { Smartphone, Shield, HelpCircle, Laptop, Settings, ExternalLink } from "lucide-react";

export default function App() {
  const [selectedDevice, setSelectedDevice] = useState<Device | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<"mirror" | "shell" | "apps" | "files" | "logcat">("mirror");

  // Fetch device list from backend
  const fetchDevices = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/devices");
      const data = await res.json();
      if (data.success) {
        setDevices(data.devices || []);
        
        // Auto-select first device if none is selected
        if (data.devices && data.devices.length > 0 && !selectedDevice) {
          // Check if previous selected device still exists in the new list
          const stillExists = data.devices.find((d: Device) => d.serial === selectedDevice?.serial);
          if (!stillExists) {
            setSelectedDevice(data.devices[0]);
          }
        }
      }
    } catch (err) {
      console.error("Failed to query devices", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDevices();
    // Poll devices every 10 seconds to keep list current
    const interval = setInterval(fetchDevices, 10000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-indigo-500/30 selection:text-indigo-200">
      {/* Header Bar */}
      <header className="border-b border-slate-900 bg-slate-900/40 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-5 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-600/10 border border-indigo-500/20 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-950/20">
              <Laptop className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <h1 className="text-md font-bold tracking-tight text-white flex items-center gap-2">
                ADB Web Controller
                <span className="text-[10px] px-1.5 py-0.5 bg-emerald-950/40 border border-emerald-800/60 text-emerald-400 font-semibold rounded-md flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Service Active
                </span>
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">Control, pair, mirror and manage Android devices natively over ADB protocol.</p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-400 bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 max-w-fit">
            <Shield className="w-4 h-4 text-indigo-400" />
            <span>Sandbox Mode: Fully authoritative root console access</span>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-5 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LEFT PANEL: Connection controls and device list (takes 4 columns) */}
          <div className="lg:col-span-4 flex flex-col gap-6">
            <DeviceSelector
              selectedDevice={selectedDevice}
              onSelectDevice={setSelectedDevice}
              devices={devices}
              loading={loading}
              onRefresh={fetchDevices}
            />

            {/* Quick documentation helper cards */}
            <div className="bg-slate-900/40 border border-slate-900 rounded-xl p-5 text-xs text-slate-400 space-y-3">
              <span className="font-semibold uppercase tracking-wider text-slate-300 block">ADB Setup Guide</span>
              <p>To connect a device wirelessly (Android 11+):</p>
              <ol className="list-decimal pl-4.5 space-y-1.5 text-slate-400 leading-relaxed">
                <li>Go to <strong className="text-slate-300">Developer Options</strong> on your phone.</li>
                <li>Toggle on <strong className="text-slate-300">Wireless Debugging</strong>.</li>
                <li>Tap Wireless Debugging and choose <strong className="text-slate-300">"Pair device with pairing code"</strong>.</li>
                <li>Enter the pairing IP, port, and code under the "Wireless Pair" tab.</li>
                <li>Once paired, check the connection and select your device in the panel above.</li>
              </ol>
            </div>
          </div>

          {/* RIGHT PANEL: Device Console and Modules (takes 8 columns) */}
          <div className="lg:col-span-8 flex flex-col gap-5">
            {!selectedDevice ? (
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-10 text-center py-24 flex flex-col items-center justify-center">
                <div className="w-16 h-16 bg-slate-950 border border-slate-800 rounded-2xl flex items-center justify-center mb-4.5 shadow-inner">
                  <Smartphone className="w-8 h-8 text-slate-600" />
                </div>
                <h3 className="text-lg font-bold text-slate-200 mb-1">Select a device to start controlling</h3>
                <p className="text-sm text-slate-400 max-w-sm mx-auto mb-6">
                  Please select a connected device from the list or add a new one using wireless debugging or TCP/IP.
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={fetchDevices}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold rounded-lg text-xs transition-all"
                  >
                    Refresh Device List
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Active Device Dashboard Tab bar */}
                <div className="flex flex-wrap bg-slate-900 p-1 rounded-xl border border-slate-800 gap-1 overflow-x-auto">
                  <button
                    onClick={() => setActiveTab("mirror")}
                    className={`px-4 py-2.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 ${
                      activeTab === "mirror"
                        ? "bg-indigo-600 text-white shadow-md shadow-indigo-950/20"
                        : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    Remote Mirroring
                  </button>
                  <button
                    onClick={() => setActiveTab("shell")}
                    className={`px-4 py-2.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 ${
                      activeTab === "shell"
                        ? "bg-indigo-600 text-white shadow-md shadow-indigo-950/20"
                        : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                    }`}
                  >
                    Interactive CLI
                  </button>
                  <button
                    onClick={() => setActiveTab("apps")}
                    className={`px-4 py-2.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 ${
                      activeTab === "apps"
                        ? "bg-indigo-600 text-white shadow-md shadow-indigo-950/20"
                        : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                    }`}
                  >
                    App Manager
                  </button>
                  <button
                    onClick={() => setActiveTab("files")}
                    className={`px-4 py-2.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 ${
                      activeTab === "files"
                        ? "bg-indigo-600 text-white shadow-md shadow-indigo-950/20"
                        : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                    }`}
                  >
                    File Explorer
                  </button>
                  <button
                    onClick={() => setActiveTab("logcat")}
                    className={`px-4 py-2.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 ${
                      activeTab === "logcat"
                        ? "bg-indigo-600 text-white shadow-md shadow-indigo-950/20"
                        : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                    }`}
                  >
                    Logcat Console
                  </button>
                </div>

                {/* Tab content display panels */}
                <div className="transition-all">
                  {activeTab === "mirror" && <RemoteMirror device={selectedDevice} />}
                  {activeTab === "shell" && <ShellConsole device={selectedDevice} />}
                  {activeTab === "apps" && <AppManager device={selectedDevice} />}
                  {activeTab === "files" && <FileManager device={selectedDevice} />}
                  {activeTab === "logcat" && <LogcatViewer device={selectedDevice} />}
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
