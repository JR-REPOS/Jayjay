import React, { useState } from "react";
import { Device } from "../types";
import { Terminal, Send, Trash2, ShieldAlert, Sparkles } from "lucide-react";

interface ShellConsoleProps {
  device: Device;
}

const PRESET_COMMANDS = [
  { label: "Focus Activity", cmd: "dumpsys window | grep -E 'mCurrentFocus|mFocusedApp'" },
  { label: "Disk Space", cmd: "df -h /sdcard" },
  { label: "CPU Architecture", cmd: "getprop ro.product.cpu.abi" },
  { label: "Running Services", cmd: "service list | head -n 20" },
  { label: "Check Battery Status", cmd: "dumpsys battery" },
  { label: "WLAN IP Config", cmd: "ip addr show wlan0 || ifconfig wlan0" }
];

export default function ShellConsole({ device }: ShellConsoleProps) {
  const [command, setCommand] = useState("");
  const [terminalLogs, setTerminalLogs] = useState<Array<{ cmd: string; out?: string; err?: string; ts: string }>>([]);
  const [running, setRunning] = useState(false);

  const handleSubmit = async (e?: React.FormEvent, customCmd?: string) => {
    if (e) e.preventDefault();
    const cmdToRun = customCmd || command;
    if (!cmdToRun.trim()) return;

    setRunning(true);
    if (!customCmd) setCommand("");

    try {
      const res = await fetch(`/api/device/${device.serial}/shell`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: cmdToRun })
      });
      const data = await res.json();
      
      const newLog = {
        cmd: cmdToRun,
        out: data.stdout,
        err: data.stderr || data.error,
        ts: new Date().toLocaleTimeString()
      };

      setTerminalLogs((prev) => [newLog, ...prev]);
    } catch (err: any) {
      setTerminalLogs((prev) => [
        {
          cmd: cmdToRun,
          err: err.message || "Failed to execute command",
          ts: new Date().toLocaleTimeString()
        },
        ...prev
      ]);
    } finally {
      setRunning(false);
    }
  };

  const clearTerminal = () => {
    setTerminalLogs([]);
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 text-slate-100">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Terminal className="w-5 h-5 text-indigo-400" />
          <h2 className="text-lg font-semibold tracking-tight">Interactive Shell Terminal</h2>
        </div>
        {terminalLogs.length > 0 && (
          <button
            onClick={clearTerminal}
            className="flex items-center gap-1 text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-950/30 border border-transparent hover:border-rose-900/50 px-2.5 py-1.5 rounded-lg transition-all"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Output
          </button>
        )}
      </div>

      <div className="mb-4">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-2">Preset Commands</span>
        <div className="flex flex-wrap gap-1.5">
          {PRESET_COMMANDS.map((preset, idx) => (
            <button
              key={idx}
              onClick={() => handleSubmit(undefined, preset.cmd)}
              disabled={running}
              className="text-xs bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-300 px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 active:scale-95 disabled:opacity-50"
            >
              <Sparkles className="w-3 h-3 text-indigo-400 shrink-0" />
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={(e) => handleSubmit(e)} className="flex gap-2 mb-5">
        <div className="relative flex-1">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-indigo-500 font-bold select-none text-sm">$</span>
          <input
            type="text"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder="pm list packages, am start, input keyevent, pm clear..."
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-8 pr-3.5 py-2.5 text-sm font-mono text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-all"
            disabled={running}
          />
        </div>
        <button
          type="submit"
          disabled={running || !command.trim()}
          className="px-5 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-lg text-sm transition-all disabled:opacity-40 flex items-center justify-center gap-1.5"
        >
          {running ? "Running..." : <Send className="w-4 h-4" />}
        </button>
      </form>

      {/* Terminal Display */}
      <div className="bg-slate-950 border border-slate-850 rounded-xl p-4 min-h-[300px] max-h-[500px] overflow-y-auto font-mono text-xs space-y-4">
        {terminalLogs.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-slate-600 py-16 text-center">
            <Terminal className="w-10 h-10 mb-2.5 text-slate-700" />
            Terminal ready. Run your customized shell command on the device.<br />
            <span className="text-[10px] mt-1 text-slate-700">Commands will execute with full standard user/root ADB permissions.</span>
          </div>
        ) : (
          <div className="space-y-4 division-y division-slate-900">
            {terminalLogs.map((log, idx) => (
              <div key={idx} className="space-y-1.5 pb-3 border-b border-slate-900 last:border-0 last:pb-0">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="flex items-center gap-1">
                    <span className="text-indigo-400 font-bold">$</span> adb shell {log.cmd}
                  </span>
                  <span>{log.ts}</span>
                </div>

                {log.out && (
                  <pre className="text-slate-300 bg-slate-900/40 p-2.5 rounded border border-slate-900 overflow-x-auto whitespace-pre-wrap font-mono leading-relaxed break-all">
                    {log.out}
                  </pre>
                )}

                {log.err && (
                  <pre className="text-rose-400 bg-rose-950/10 p-2.5 rounded border border-rose-950/40 overflow-x-auto whitespace-pre-wrap font-mono leading-relaxed break-all flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    {log.err}
                  </pre>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
