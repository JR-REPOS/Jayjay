import React, { useState, useEffect } from "react";
import { Device, AndroidFile } from "../types";
import { Folder, File, ArrowUp, Download, Upload, Trash, RefreshCw, Loader2, AlertCircle, FilePlus } from "lucide-react";

interface FileManagerProps {
  device: Device;
}

export default function FileManager({ device }: FileManagerProps) {
  const [currentPath, setCurrentPath] = useState("/sdcard/");
  const [files, setFiles] = useState<AndroidFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  const fetchFiles = async (targetPath: string) => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/device/${device.serial}/files?path=${encodeURIComponent(targetPath)}`);
      const data = await res.json();
      if (data.success) {
        setFiles(data.files || []);
        setCurrentPath(data.path);
      } else {
        setFeedback({ type: "error", msg: data.error || "Failed to read directory" });
      }
    } catch (err: any) {
      setFeedback({ type: "error", msg: err.message || "Failed to explore storage path" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFiles(currentPath);
  }, [device.serial]);

  // Handle navigating up one folder
  const handleNavigateUp = () => {
    if (currentPath === "/" || currentPath === "/sdcard") return;
    
    // Remote trailing slash if any
    let cleanPath = currentPath.endsWith("/") ? currentPath.slice(0, -1) : currentPath;
    
    // Parse parent path
    const parts = cleanPath.split("/");
    parts.pop(); // remove current directory
    
    let parentPath = parts.join("/");
    if (!parentPath.endsWith("/")) {
      parentPath += "/";
    }
    
    if (parentPath === "") {
      parentPath = "/";
    }

    setCurrentPath(parentPath);
    fetchFiles(parentPath);
  };

  const handleFolderClick = (folderName: string) => {
    let nextPath = currentPath;
    if (!nextPath.endsWith("/")) {
      nextPath += "/";
    }
    nextPath += folderName + "/";
    setCurrentPath(nextPath);
    fetchFiles(nextPath);
  };

  // Trigger browser download via API proxy
  const handleDownloadFile = (fileName: string) => {
    const fullDeviceFilePath = currentPath.endsWith("/")
      ? `${currentPath}${fileName}`
      : `${currentPath}/${fileName}`;

    // Open target in a new window/iframe proxying the raw server-level response stream
    window.open(`/api/device/${device.serial}/files/download?path=${encodeURIComponent(fullDeviceFilePath)}`, "_blank");
  };

  // Upload file to active path
  const handleUploadFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) return;

    setUploading(true);
    setFeedback(null);

    const formData = new FormData();
    formData.append("file", uploadFile);
    formData.append("path", currentPath);

    try {
      const res = await fetch(`/api/device/${device.serial}/files/upload`, {
        method: "POST",
        body: formData
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({ type: "success", msg: `Uploaded ${uploadFile.name} successfully!` });
        setUploadFile(null);
        fetchFiles(currentPath); // reload
      } else {
        setFeedback({ type: "error", msg: data.message || "Failed to upload file to Android" });
      }
    } catch (err: any) {
      setFeedback({ type: "error", msg: err.message || "Upload action failed" });
    } finally {
      setUploading(false);
    }
  };

  // Delete file from device
  const handleDeleteFile = async (fileName: string, isDirectory: boolean) => {
    const fullPath = currentPath.endsWith("/") ? `${currentPath}${fileName}` : `${currentPath}/${fileName}`;
    if (!confirm(`Are you sure you want to permanently delete: \n${fileName}?`)) return;

    setLoading(true);
    try {
      const cmd = isDirectory ? `rm -rf "${fullPath}"` : `rm -f "${fullPath}"`;
      const res = await fetch(`/api/device/${device.serial}/shell`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: cmd })
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({ type: "success", msg: `Successfully deleted ${fileName}` });
        fetchFiles(currentPath);
      } else {
        setFeedback({ type: "error", msg: data.error || "Failed to delete item" });
      }
    } catch (err: any) {
      setFeedback({ type: "error", msg: err.message || "Deletion error" });
    } finally {
      setLoading(false);
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 text-slate-100">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Android File Explorer</h2>
          <p className="text-xs text-slate-400">Explore storage, push files, and pull records from external device volumes.</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => fetchFiles(currentPath)}
            disabled={loading}
            className="text-xs bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-300 px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh Path
          </button>
        </div>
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

      {/* Path Breadcrumbs navigation */}
      <div className="bg-slate-950 border border-slate-850 rounded-xl p-3 flex items-center justify-between mb-4 text-xs font-mono">
        <div className="truncate text-slate-300">
          Path: <strong className="text-indigo-400">{currentPath}</strong>
        </div>
        {currentPath !== "/" && currentPath !== "/sdcard" && (
          <button
            onClick={handleNavigateUp}
            className="flex items-center gap-1 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-md px-2.5 py-1 text-[11px] text-slate-400 hover:text-slate-100 transition-all font-sans font-semibold"
          >
            <ArrowUp className="w-3 h-3" />
            Up Directory
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* File Browser Grid list (8 cols) */}
        <div className="lg:col-span-8 bg-slate-950 border border-slate-850 rounded-xl overflow-hidden flex flex-col">
          <div className="overflow-x-auto max-h-[400px]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-900/60 text-[11px] font-semibold text-slate-400 border-b border-slate-850 uppercase tracking-wider">
                  <th className="py-2.5 px-3.5">Name</th>
                  <th className="py-2.5 px-3.5">Size</th>
                  <th className="py-2.5 px-3.5">Date</th>
                  <th className="py-2.5 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/60 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={4} className="py-16 text-center text-slate-500 font-medium">
                      <div className="flex items-center justify-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                        Scanning device file tree...
                      </div>
                    </td>
                  </tr>
                ) : files.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-16 text-center text-slate-600 font-medium">
                      No files or directories found in this path.
                    </td>
                  </tr>
                ) : (
                  files.map((file) => (
                    <tr key={file.name} className="hover:bg-slate-900/35 transition-all text-slate-300">
                      <td className="py-2.5 px-3.5">
                        {file.isDirectory ? (
                          <button
                            onClick={() => handleFolderClick(file.name)}
                            className="flex items-center gap-2 text-indigo-400 hover:text-indigo-300 hover:underline text-left font-medium focus:outline-none"
                          >
                            <Folder className="w-4 h-4 shrink-0 text-amber-500 fill-amber-500/20" />
                            {file.name}/
                          </button>
                        ) : (
                          <div className="flex items-center gap-2 text-slate-200">
                            <File className="w-4 h-4 shrink-0 text-slate-500" />
                            {file.name}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-400 font-mono">
                        {file.isDirectory ? "DIR" : formatBytes(file.size)}
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-400 font-mono">{file.date}</td>
                      <td className="py-2.5 px-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {!file.isDirectory && (
                            <button
                              onClick={() => handleDownloadFile(file.name)}
                              className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-indigo-400 transition-all"
                              title="Download to PC"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => handleDeleteFile(file.name, file.isDirectory)}
                            className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-rose-400 transition-all"
                            title="Delete Item"
                          >
                            <Trash className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="p-3 bg-slate-900/30 text-[10px] text-slate-500 border-t border-slate-900">
            * Standard permissions: system commands execute inside the device context under shell credentials.
          </div>
        </div>

        {/* Upload Local File Form (4 cols) */}
        <div className="lg:col-span-4 bg-slate-950 border border-slate-850 rounded-xl p-4 flex flex-col justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-400 flex items-center gap-1.5 mb-3">
              <Upload className="w-4 h-4" /> Push File to Device
            </span>
            <p className="text-xs text-slate-400 mb-4">
              Upload any document, asset, image, or config package directly into the currently active folder on the Android phone.
            </p>

            <form onSubmit={handleUploadFile} className="space-y-4">
              <div className="border border-dashed border-slate-800 rounded-xl p-6 hover:border-indigo-500/50 hover:bg-indigo-950/10 transition-all text-center relative cursor-pointer group">
                <input
                  type="file"
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
                <FilePlus className="w-8 h-8 text-slate-500 group-hover:text-indigo-400 mx-auto mb-2 transition-all" />
                <span className="text-xs font-semibold text-slate-300 block">
                  {uploadFile ? uploadFile.name : "Select raw file"}
                </span>
                <span className="text-[10px] text-slate-500 block mt-1">
                  {uploadFile ? `${(uploadFile.size / 1024 / 1024).toFixed(2)} MB` : "Click to select local file"}
                </span>
              </div>

              {uploadFile && (
                <button
                  type="submit"
                  disabled={uploading}
                  className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-lg text-sm transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Pushing File to Phone...
                    </>
                  ) : (
                    "Push File"
                  )}
                </button>
              )}
            </form>
          </div>

          <div className="text-[10px] text-slate-500 border-t border-slate-900 mt-4 pt-3">
            * Pushing files to system directories may fail if partition permissions are locked (Read-Only).
          </div>
        </div>
      </div>
    </div>
  );
}
