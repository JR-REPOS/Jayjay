import React, { useState, useEffect } from "react";
import { Device } from "../types";
import { ListCollapse, RefreshCw, Trash2, Search, ArrowDown, HelpCircle, Loader2 } from "lucide-react";

interface LogcatViewerProps {
  device: Device;
}

export default function LogcatViewer({ device }: LogcatViewerProps) {
  const [logs, setLogs] = useState("");
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [lines, setLines] = useState("100");
  const [errorMsg, setErrorMsg] = useState("");

  const fetchLogs = async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await fetch(`/api/device/${device.serial}/logcat?lines=${lines}`);
      const data = await res.json();
      if (data.success) {
        setLogs(data.logcat || "");
      } else {
        setErrorMsg(data.error || "Failed to retrieve logs");
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to fetch logs from device");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [device.serial, lines]);

  const handleClear = async () => {
    if (!confirm("Are you sure you want to clear device logs? (This deletes log buffers inside the phone's memory)")) return;
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await fetch(`/api/device/${device.serial}/logcat/clear`, { method: "POST" });
      const data = await res.json();
      if (data.success) {
        setLogs("");
        fetchLogs();
      } else {
        setErrorMsg(data.error || "Failed to clear logs");
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Clear logcat failed");
    } finally {
      setLoading(false);
    }
  };

  const getFilteredLogs = () => {
    if (!logs) return "";
    if (!searchQuery) return logs;
    
    return logs
      .split("\n")
      .filter((line) => line.toLowerCase().includes(searchQuery.toLowerCase()))
      .join("\n");
  };

  const filteredLogs = getFilteredLogs();

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 text-slate-100">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight flex items-center gap-2">
            <ListCollapse className="w-5 h-5 text-indigo-400" />
            Device Logcat Analyzer
          </h2>
          <p className="text-xs text-slate-400">Stream and filter low-level system diagnostic logs directly from the device's main log buffers.</p>
        </div>

        <div className="flex items-center gap-2.5 self-start md:self-auto">
          {/* Depth lines selector */}
          <select
            value={lines}
            onChange={(e) => setLines(e.target.value)}
            className="bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-indigo-500 font-semibold"
          >
            <option value="50">Last 50 Lines</option>
            <option value="100">Last 100 Lines</option>
            <option value="250">Last 250 Lines</option>
            <option value="500">Last 500 Lines</option>
          </select>

          {/* Refresh */}
          <button
            onClick={fetchLogs}
            disabled={loading}
            className="text-xs bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-300 px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 font-semibold disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh Logs
          </button>

          {/* Clear */}
          <button
            onClick={handleClear}
            disabled={loading}
            className="text-xs bg-rose-950/20 hover:bg-rose-950/40 border border-rose-900/40 text-rose-300 px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 font-semibold disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Device Log
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="mb-4 p-3 bg-rose-950/40 border border-rose-800/80 text-rose-300 rounded-lg text-xs">
          ⚠️ {errorMsg}
        </div>
      )}

      {/* Local Filter Log Search */}
      <div className="relative mb-4">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filter logs by keyword (e.g. ActivityManager, fatal, error)..."
          className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9.5 pr-3.5 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-all font-mono"
        />
      </div>

      {/* Logs Console Pane */}
      <div className="bg-slate-950 border border-slate-850 rounded-xl p-4 font-mono text-[11px] leading-relaxed max-h-[480px] overflow-y-auto whitespace-pre-wrap break-all relative">
        {loading && (
          <div className="absolute inset-0 bg-slate-950/80 flex items-center justify-center text-slate-400 gap-2 font-sans text-sm rounded-xl">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
            Querying Logcat buffer...
          </div>
        )}

        {!filteredLogs ? (
          <div className="py-24 text-center text-slate-600 font-sans">
            {logs ? "No logs match your filter criteria." : "Logs are currently empty or waiting to be queried."}
          </div>
        ) : (
          filteredLogs.split("\n").map((line, index) => {
            // Apply simple coloring for warning, error, and verbose tags
            let lineClass = "text-slate-400";
            if (line.includes(" E ") || line.includes("E/") || line.toLowerCase().includes("fatal") || line.toLowerCase().includes("error")) {
              lineClass = "text-rose-400 font-semibold bg-rose-950/10";
            } else if (line.includes(" W ") || line.includes("W/") || line.toLowerCase().includes("warning")) {
              lineClass = "text-amber-400";
            } else if (line.includes(" I ") || line.includes("I/")) {
              lineClass = "text-indigo-300";
            } else if (line.includes(" D ") || line.includes("D/")) {
              lineClass = "text-emerald-400";
            }

            return (
              <div key={index} className={`py-0.5 border-b border-slate-900/30 px-1 rounded ${lineClass}`}>
                {line}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
