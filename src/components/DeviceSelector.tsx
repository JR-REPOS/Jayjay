import React, { useState, useEffect } from "react";
import { Device } from "../types";
import { RefreshCw, Radio, Settings, HelpCircle, HardDrive, Smartphone, AlertCircle, Plus, Unplug } from "lucide-react";

interface DeviceSelectorProps {
  selectedDevice: Device | null;
  onSelectDevice: (device: Device | null) => void;
  devices: Device[];
  loading: boolean;
  onRefresh: () => Promise<void>;
}

export default function DeviceSelector({
  selectedDevice,
  onSelectDevice,
  devices,
  loading,
  onRefresh
}: DeviceSelectorProps) {
  const [connectIp, setConnectIp] = useState("");
  const [connectPort, setConnectPort] = useState("5555");
  const [pairIp, setPairIp] = useState("");
  const [pairPort, setPairPort] = useState("");
  const [pairCode, setPairCode] = useState("");
  
  const [actionLoading, setActionLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);
  const [showPairing, setShowPairing] = useState(false);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connectIp) return;
    
    setActionLoading(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ip: connectIp, port: connectPort })
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({ type: "success", msg: data.message });
        await onRefresh();
      } else {
        setFeedback({ type: "error", msg: data.message || "Failed to connect" });
      }
    } catch (err: any) {
      setFeedback({ type: "error", msg: err.message || "Connection error" });
    } finally {
      setActionLoading(false);
    }
  };

  const handlePair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pairIp || !pairPort || !pairCode) return;

    setActionLoading(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ip: pairIp, port: pairPort, code: pairCode })
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({ type: "success", msg: data.message });
        setShowPairing(false);
        setConnectIp(pairIp); // Autofill connect
        await onRefresh();
      } else {
        setFeedback({ type: "error", msg: data.message || "Failed to pair" });
      }
    } catch (err: any) {
      setFeedback({ type: "error", msg: err.message || "Pairing error" });
    } finally {
      setActionLoading(false);
    }
  };

  const handleDisconnect = async (serial: string) => {
    setActionLoading(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/disconnect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target: serial })
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({ type: "success", msg: `Disconnected ${serial}` });
        if (selectedDevice?.serial === serial) {
          onSelectDevice(null);
        }
        await onRefresh();
      } else {
        setFeedback({ type: "error", msg: data.message || "Failed to disconnect" });
      }
    } catch (err: any) {
      setFeedback({ type: "error", msg: err.message || "Disconnect error" });
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm text-slate-100">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Smartphone className="w-5 h-5 text-indigo-400" />
          <h2 className="text-lg font-semibold tracking-tight">Devices & Connections</h2>
        </div>
        <button
          onClick={onRefresh}
          disabled={loading || actionLoading}
          className="p-2 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-all disabled:opacity-50"
          title="Refresh Device List"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {feedback && (
        <div
          className={`mb-4 p-3 rounded-lg flex items-start gap-2.5 text-xs border ${
            feedback.type === "success"
              ? "bg-emerald-950/40 border-emerald-800/80 text-emerald-300"
              : "bg-rose-950/40 border-rose-800/80 text-rose-300"
          }`}
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="break-all whitespace-pre-wrap">{feedback.msg}</div>
        </div>
      )}

      {/* Connected Devices List */}
      <div className="space-y-2 mb-6">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Connected Devices</span>
        {devices.length === 0 ? (
          <div className="bg-slate-950 border border-slate-800/60 rounded-xl p-6 text-center text-slate-400 text-sm">
            No devices connected. Connect via wireless/IP or plug a USB device to this server.
          </div>
        ) : (
          <div className="space-y-2">
            {devices.map((device) => {
              const isSelected = selectedDevice?.serial === device.serial;
              return (
                <div
                  key={device.serial}
                  className={`flex items-center justify-between p-3.5 rounded-xl border transition-all ${
                    isSelected
                      ? "bg-indigo-950/40 border-indigo-500 text-indigo-100 shadow-md shadow-indigo-950/20"
                      : "bg-slate-950/60 border-slate-800/60 hover:bg-slate-950 hover:border-slate-700 text-slate-300 cursor-pointer"
                  }`}
                  onClick={() => onSelectDevice(device)}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-2.5 h-2.5 rounded-full ${
                        device.status === "device" ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
                      }`}
                    />
                    <div>
                      <div className="font-semibold text-sm flex items-center gap-1.5">
                        {device.model}
                        <span className="text-xs px-1.5 py-0.5 bg-slate-800 text-slate-400 font-normal rounded-md">
                          {device.serial.includes(".") ? "Wireless" : "USB"}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 font-mono mt-0.5">{device.serial}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    {device.serial.includes(":") && (
                      <button
                        onClick={() => handleDisconnect(device.serial)}
                        disabled={actionLoading}
                        className="p-1.5 hover:bg-slate-800 rounded text-rose-400 hover:text-rose-300 transition-all"
                        title="Disconnect Device"
                      >
                        <Unplug className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Manual Connect & Pairing tabs */}
      <div className="border-t border-slate-800/60 pt-4 space-y-4">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setShowPairing(false)}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all border ${
              !showPairing
                ? "bg-slate-800 border-slate-700 text-slate-100"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            TCP/IP Connect
          </button>
          <button
            type="button"
            onClick={() => setShowPairing(true)}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all border ${
              showPairing
                ? "bg-slate-800 border-slate-700 text-slate-100"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            Wireless Pair (Android 11+)
          </button>
        </div>

        {!showPairing ? (
          <form onSubmit={handleConnect} className="space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                Target IP Address
              </label>
              <input
                type="text"
                value={connectIp}
                onChange={(e) => setConnectIp(e.target.value)}
                placeholder="e.g. 192.168.1.100"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-all font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                Port
              </label>
              <input
                type="text"
                value={connectPort}
                onChange={(e) => setConnectPort(e.target.value)}
                placeholder="5555"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-all font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={actionLoading || !connectIp}
              className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-lg text-sm transition-all disabled:opacity-40 flex items-center justify-center gap-1.5"
            >
              <Radio className="w-4 h-4" />
              Connect via IP
            </button>
          </form>
        ) : (
          <form onSubmit={handlePair} className="space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                Pairing IP Address
              </label>
              <input
                type="text"
                value={pairIp}
                onChange={(e) => setPairIp(e.target.value)}
                placeholder="e.g. 192.168.1.100"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-all font-mono"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Pairing Port
                </label>
                <input
                  type="text"
                  value={pairPort}
                  onChange={(e) => setPairPort(e.target.value)}
                  placeholder="e.g. 38473"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-all font-mono"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Pairing Code
                </label>
                <input
                  type="text"
                  value={pairCode}
                  onChange={(e) => setPairCode(e.target.value)}
                  placeholder="6-digit code"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-all font-mono"
                  required
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={actionLoading || !pairIp || !pairPort || !pairCode}
              className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 font-medium rounded-lg text-sm transition-all disabled:opacity-40 flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Pair Device
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
