import React, { useState, useEffect } from "react";
import { Device, AppsList } from "../types";
import { Play, Square, Trash, Search, Download, ShieldAlert, Sparkles, AlertCircle, FilePlus, Loader2 } from "lucide-react";

interface AppManagerProps {
  device: Device;
}

export default function AppManager({ device }: AppManagerProps) {
  const [apps, setApps] = useState<AppsList | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"user" | "system">("user");
  const [apkFile, setApkFile] = useState<File | null>(null);
  const [sideloading, setSideloading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);
  const [actionLoadingPkg, setActionLoadingPkg] = useState<string | null>(null);

  const fetchApps = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/device/${device.serial}/apps`);
      const data = await res.json();
      if (data.success) {
        setApps(data.apps);
      } else {
        setFeedback({ type: "error", msg: data.error || "Failed to load apps" });
      }
    } catch (err: any) {
      setFeedback({ type: "error", msg: err.message || "Failed to load applications list" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchApps();
  }, [device.serial]);

  const handleLaunch = async (pkg: string) => {
    setActionLoadingPkg(pkg);
    setFeedback(null);
    try {
      const res = await fetch(`/api/device/${device.serial}/apps/launch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageName: pkg })
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({ type: "success", msg: `Launched application ${pkg} successfully!` });
      } else {
        setFeedback({ type: "error", msg: data.message || `Failed to launch ${pkg}` });
      }
    } catch (err: any) {
      setFeedback({ type: "error", msg: err.message || "Launch error" });
    } finally {
      setActionLoadingPkg(null);
    }
  };

  const handleForceStop = async (pkg: string) => {
    setActionLoadingPkg(pkg);
    setFeedback(null);
    try {
      const res = await fetch(`/api/device/${device.serial}/apps/stop`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageName: pkg })
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({ type: "success", msg: `Force stopped package ${pkg}` });
      } else {
        setFeedback({ type: "error", msg: data.message || `Failed to stop ${pkg}` });
      }
    } catch (err: any) {
      setFeedback({ type: "error", msg: err.message || "Force stop error" });
    } finally {
      setActionLoadingPkg(null);
    }
  };

  const handleUninstall = async (pkg: string) => {
    if (!confirm(`Are you sure you want to uninstall ${pkg}?`)) return;
    setActionLoadingPkg(pkg);
    setFeedback(null);
    try {
      const res = await fetch(`/api/device/${device.serial}/apps/uninstall`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageName: pkg })
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({ type: "success", msg: `Uninstalled package ${pkg} successfully` });
        fetchApps(); // reload list
      } else {
        setFeedback({ type: "error", msg: data.message || `Failed to uninstall ${pkg}` });
      }
    } catch (err: any) {
      setFeedback({ type: "error", msg: err.message || "Uninstall error" });
    } finally {
      setActionLoadingPkg(null);
    }
  };

  const handleSideload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apkFile) return;

    setSideloading(true);
    setFeedback(null);
    
    const formData = new FormData();
    formData.append("apk", apkFile);

    try {
      const res = await fetch(`/api/device/${device.serial}/apps/install`, {
        method: "POST",
        body: formData
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({ type: "success", msg: "APK Sideloaded and Installed successfully!" });
        setApkFile(null);
        fetchApps();
      } else {
        setFeedback({ type: "error", msg: data.message || "Failed to install APK" });
      }
    } catch (err: any) {
      setFeedback({ type: "error", msg: err.message || "APK Installation failed" });
    } finally {
      setSideloading(false);
    }
  };

  // Filter and compute apps
  const appListToSearch = apps ? (activeTab === "user" ? apps.user : apps.system) : [];
  const filteredApps = appListToSearch.filter((pkg) =>
    pkg.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 text-slate-100">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Android Application Manager</h2>
          <p className="text-xs text-slate-400">Launch, force close, and sideload APK packages natively on your device.</p>
        </div>

        {/* Tab Selector */}
        <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-850 self-start md:self-auto">
          <button
            onClick={() => setActiveTab("user")}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === "user"
                ? "bg-slate-800 text-indigo-400 border border-slate-700/50 shadow-sm"
                : "text-slate-400 hover:text-slate-200 border border-transparent"
            }`}
          >
            User Applications
          </button>
          <button
            onClick={() => setActiveTab("system")}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === "system"
                ? "bg-slate-800 text-indigo-400 border border-slate-700/50 shadow-sm"
                : "text-slate-400 hover:text-slate-200 border border-transparent"
            }`}
          >
            System Apps
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`mb-5 p-3.5 rounded-lg flex items-start gap-2.5 text-xs border ${
            feedback.type === "success"
              ? "bg-emerald-950/40 border-emerald-800/80 text-emerald-300"
              : "bg-rose-950/40 border-rose-800/80 text-rose-300"
          }`}
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="break-all whitespace-pre-wrap">{feedback.msg}</div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Sideload APK Module (4 cols) */}
        <div className="lg:col-span-4 bg-slate-950 border border-slate-850 rounded-xl p-4 flex flex-col justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-400 flex items-center gap-1.5 mb-3">
              <Download className="w-4 h-4" /> Install / Sideload APK
            </span>
            <p className="text-xs text-slate-400 mb-4">
              Upload a third-party `.apk` installer file from your computer and deploy it directly onto your Android device.
            </p>

            <form onSubmit={handleSideload} className="space-y-4">
              <div className="border border-dashed border-slate-800 rounded-xl p-6 hover:border-indigo-500/50 hover:bg-indigo-950/10 transition-all text-center relative cursor-pointer group">
                <input
                  type="file"
                  accept=".apk"
                  onChange={(e) => setApkFile(e.target.files?.[0] || null)}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
                <FilePlus className="w-8 h-8 text-slate-500 group-hover:text-indigo-400 mx-auto mb-2 transition-all" />
                <span className="text-xs font-semibold text-slate-300 block">
                  {apkFile ? apkFile.name : "Select local APK file"}
                </span>
                <span className="text-[10px] text-slate-500 block mt-1">
                  {apkFile ? `${(apkFile.size / 1024 / 1024).toFixed(2)} MB` : "Click to select file (.apk)"}
                </span>
              </div>

              {apkFile && (
                <button
                  type="submit"
                  disabled={sideloading}
                  className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-lg text-sm transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {sideloading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Uploading & Installing APK...
                    </>
                  ) : (
                    "Confirm & Start Sideload"
                  )}
                </button>
              )}
            </form>
          </div>

          <div className="text-[10px] text-slate-500 border-t border-slate-900 mt-4 pt-3">
            💡 Devices may block sideloading if "Install from Unknown Sources" is not authorized in Android settings.
          </div>
        </div>

        {/* App List Module (8 cols) */}
        <div className="lg:col-span-8 flex flex-col">
          {/* Search Bar */}
          <div className="relative mb-3.5">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${activeTab === "user" ? "user" : "system"} packages...`}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9.5 pr-3.5 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-all"
            />
          </div>

          {/* List display */}
          <div className="bg-slate-950 border border-slate-850 rounded-xl max-h-[360px] overflow-y-auto">
            {loading ? (
              <div className="py-24 text-center text-sm text-slate-500 flex items-center justify-center gap-2.5">
                <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
                Querying device package manager...
              </div>
            ) : filteredApps.length === 0 ? (
              <div className="py-24 text-center text-sm text-slate-500 font-medium">
                No matching packages discovered on device.
              </div>
            ) : (
              <div className="divide-y divide-slate-900">
                {filteredApps.map((pkg) => {
                  const isPkgLoading = actionLoadingPkg === pkg;
                  return (
                    <div key={pkg} className="flex items-center justify-between p-3.5 hover:bg-slate-900/40 transition-all">
                      <div className="flex-1 min-w-0 pr-4">
                        <div className="font-mono text-xs text-slate-200 truncate font-semibold" title={pkg}>
                          {pkg}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {/* Launch button (User apps only by default) */}
                        <button
                          onClick={() => handleLaunch(pkg)}
                          disabled={isPkgLoading || sideloading}
                          className="p-1.5 bg-slate-900 hover:bg-indigo-950 border border-slate-800 hover:border-indigo-800 text-slate-400 hover:text-indigo-400 rounded-lg transition-all"
                          title="Launch Application"
                        >
                          <Play className="w-3.5 h-3.5" />
                        </button>

                        {/* Force stop button */}
                        <button
                          onClick={() => handleForceStop(pkg)}
                          disabled={isPkgLoading || sideloading}
                          className="p-1.5 bg-slate-900 hover:bg-amber-950 border border-slate-800 hover:border-amber-800 text-slate-400 hover:text-amber-400 rounded-lg transition-all"
                          title="Force Stop Application"
                        >
                          <Square className="w-3.5 h-3.5" />
                        </button>

                        {/* Uninstall button (User apps only) */}
                        {activeTab === "user" && (
                          <button
                            onClick={() => handleUninstall(pkg)}
                            disabled={isPkgLoading || sideloading}
                            className="p-1.5 bg-slate-900 hover:bg-rose-950 border border-slate-800 hover:border-rose-800 text-slate-400 hover:text-rose-400 rounded-lg transition-all"
                            title="Uninstall Package"
                          >
                            <Trash className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between mt-2.5 px-1">
            <span className="text-[10px] text-slate-500">
              Total found: <strong className="text-slate-300">{filteredApps.length}</strong> packages
            </span>
            <button
              onClick={fetchApps}
              className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold flex items-center gap-1"
            >
              Refresh App List
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
