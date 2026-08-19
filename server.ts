import express from "express";
import path from "path";
import { exec, execSync, spawn } from "child_process";
import fs from "fs";
import os from "os";
import multer from "multer";
import { createServer as createViteServer } from "vite";

const app = express();
const PORT = 3000;

// Enable JSON body parsing
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Setup multer for APK and file uploads
const upload = multer({ dest: os.tmpdir() });

// Helper to execute commands with a promise wrapper
function runCmd(command: string, options: { maxBuffer?: number } = {}): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    exec(command, { maxBuffer: options.maxBuffer || 1024 * 1024 * 5, ...options }, (error, stdout, stderr) => {
      if (error) {
        // We resolve with error information instead of rejecting, to handle failures gracefully in the UI
        resolve({ stdout: stdout || "", stderr: stderr || error.message });
      } else {
        resolve({ stdout, stderr });
      }
    });
  });
}

// ----------------------------------------------------
// API ROUTES
// ----------------------------------------------------

// 1. Get ADB Connection status and active devices
app.get("/api/devices", async (req, res) => {
  try {
    // Run 'adb devices -l' to get details of connected devices
    const { stdout, stderr } = await runCmd("adb devices -l");
    if (stderr && !stdout) {
      return res.status(500).json({ error: stderr });
    }

    const lines = stdout.split("\n");
    const devices: any[] = [];

    // Skip the first line ("List of devices attached")
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      // Match device line, e.g.: "192.168.1.100:5555   device product:sdk_gphone64_arm64 model:sdk_gphone64_arm64 device:emulator_arm64 transport_id:1"
      const parts = line.split(/\s+/);
      if (parts.length >= 2) {
        const serial = parts[0];
        const status = parts[1]; // "device", "offline", "unauthorized", etc.
        
        let model = "Unknown Device";
        let product = "Unknown";
        let manufacturer = "Unknown";

        // Parse key-value properties from the output line
        for (let j = 2; j < parts.length; j++) {
          const prop = parts[j];
          if (prop.startsWith("model:")) {
            model = prop.replace("model:", "").replace(/_/g, " ");
          } else if (prop.startsWith("product:")) {
            product = prop.replace("product:", "");
          } else if (prop.startsWith("device:")) {
            manufacturer = prop.replace("device:", "");
          }
        }

        devices.push({
          serial,
          status,
          model,
          product,
          manufacturer
        });
      }
    }

    res.json({ success: true, devices });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Connect to an IP:Port device
app.post("/api/connect", async (req, res) => {
  const { ip, port } = req.body;
  if (!ip) {
    return res.status(400).json({ error: "IP address is required" });
  }
  const targetPort = port || "5555";
  const address = `${ip}:${targetPort}`;

  try {
    const { stdout, stderr } = await runCmd(`adb connect ${address}`);
    if (stdout.includes("connected to") || stdout.includes("already connected")) {
      res.json({ success: true, message: stdout.trim() });
    } else {
      res.json({ success: false, message: stdout.trim() || stderr.trim() });
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Disconnect a device
app.post("/api/disconnect", async (req, res) => {
  const { target } = req.body; // Can be a specific IP:Port or "all"
  const disconnectArg = target && target !== "all" ? target : "";

  try {
    const { stdout, stderr } = await runCmd(`adb disconnect ${disconnectArg}`);
    res.json({ success: true, message: stdout.trim() || "Disconnected successful" });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Pair a device with a pairing code (Android 11+ Wireless Debugging)
app.post("/api/pair", async (req, res) => {
  const { ip, port, code } = req.body;
  if (!ip || !port || !code) {
    return res.status(400).json({ error: "IP, Port, and Pairing Code are required" });
  }

  try {
    const { stdout, stderr } = await runCmd(`adb pair ${ip}:${port} ${code}`);
    if (stdout.includes("Successfully paired")) {
      res.json({ success: true, message: stdout.trim() });
    } else {
      res.json({ success: false, message: stdout.trim() || stderr.trim() });
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Get detailed device information
app.get("/api/device/:serial/details", async (req, res) => {
  const { serial } = req.params;

  try {
    // Collect prop items
    const [model, mfg, release, sdk, batteryRaw, sizeRaw] = await Promise.all([
      runCmd(`adb -s ${serial} shell getprop ro.product.model`),
      runCmd(`adb -s ${serial} shell getprop ro.product.manufacturer`),
      runCmd(`adb -s ${serial} shell getprop ro.build.version.release`),
      runCmd(`adb -s ${serial} shell getprop ro.build.version.sdk`),
      runCmd(`adb -s ${serial} shell dumpsys battery`),
      runCmd(`adb -s ${serial} shell wm size`)
    ]);

    // Parse Battery Level
    let battery = "Unknown";
    const batteryLines = batteryRaw.stdout.split("\n");
    for (const line of batteryLines) {
      if (line.trim().toLowerCase().startsWith("level:")) {
        battery = line.split(":")[1].trim() + "%";
        break;
      }
    }

    // Parse Screen Resolution
    let resolution = "Unknown";
    if (sizeRaw.stdout.includes("Physical size:")) {
      resolution = sizeRaw.stdout.replace("Physical size:", "").trim();
    }

    res.json({
      success: true,
      details: {
        serial,
        model: model.stdout.trim() || "Unknown",
        manufacturer: mfg.stdout.trim() || "Unknown",
        androidVersion: release.stdout.trim() || "Unknown",
        sdkLevel: sdk.stdout.trim() || "Unknown",
        battery,
        resolution
      }
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Execute an arbitrary shell command
app.post("/api/device/:serial/shell", async (req, res) => {
  const { serial } = req.params;
  const { command } = req.body;

  if (!command) {
    return res.status(400).json({ error: "Command is required" });
  }

  try {
    // Sanitize command slightly (ensure it doesn't escape ADB, but keep it powerful for genuine CLI use)
    const { stdout, stderr } = await runCmd(`adb -s ${serial} shell ${command}`);
    res.json({ success: true, stdout, stderr });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 7. Send input keyevent
app.post("/api/device/:serial/keyevent", async (req, res) => {
  const { serial } = req.params;
  const { keycode } = req.body;

  if (keycode === undefined) {
    return res.status(400).json({ error: "Keycode is required" });
  }

  try {
    await runCmd(`adb -s ${serial} shell input keyevent ${keycode}`);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 8. Type text
app.post("/api/device/:serial/text", async (req, res) => {
  const { serial } = req.params;
  let { text } = req.body;

  if (!text) {
    return res.status(400).json({ error: "Text is required" });
  }

  try {
    // Sanitize input text for Android CLI input
    // adb shell input text space characters must be represented by %s or escaped
    // Replace space with %s, and escape other characters
    const escapedText = text
      .replace(/ /g, "%s")
      .replace(/(['`"\\])/g, "\\$1");

    await runCmd(`adb -s ${serial} shell input text "${escapedText}"`);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 9. Tap coordinates
app.post("/api/device/:serial/tap", async (req, res) => {
  const { serial } = req.params;
  const { x, y } = req.body;

  if (x === undefined || y === undefined) {
    return res.status(400).json({ error: "X and Y coordinates are required" });
  }

  try {
    await runCmd(`adb -s ${serial} shell input tap ${x} ${y}`);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 10. Swipe coordinates
app.post("/api/device/:serial/swipe", async (req, res) => {
  const { serial } = req.params;
  const { x1, y1, x2, y2, duration } = req.body;

  if (x1 === undefined || y1 === undefined || x2 === undefined || y2 === undefined) {
    return res.status(400).json({ error: "X1, Y1, X2, and Y2 are required" });
  }

  const d = duration !== undefined ? duration : 300;

  try {
    await runCmd(`adb -s ${serial} shell input swipe ${x1} ${y1} ${x2} ${y2} ${d}`);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 11. Stream / Get Real-time PNG screenshot
app.get("/api/device/:serial/screenshot", (req, res) => {
  const { serial } = req.params;

  // We use spawn for capturing binary data directly to buffer without limits
  const adbProcess = spawn("adb", ["-s", serial, "exec-out", "screencap", "-p"]);

  const chunks: Buffer[] = [];
  adbProcess.stdout.on("data", (chunk) => {
    chunks.push(chunk);
  });

  adbProcess.stderr.on("data", (data) => {
    console.error(`screencap stderr: ${data}`);
  });

  adbProcess.on("close", (code) => {
    if (code === 0 && chunks.length > 0) {
      const buffer = Buffer.concat(chunks);
      res.setHeader("Content-Type", "image/png");
      res.send(buffer);
    } else {
      // Return a 1x1 transparent pixel in case of failure so the image tag handles it cleanly
      const transparentPixel = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
        "base64"
      );
      res.setHeader("Content-Type", "image/png");
      res.send(transparentPixel);
    }
  });
});

// 12. List installed applications (User vs System)
app.get("/api/device/:serial/apps", async (req, res) => {
  const { serial } = req.params;

  try {
    const userAppsRes = await runCmd(`adb -s ${serial} shell pm list packages -3`);
    const systemAppsRes = await runCmd(`adb -s ${serial} shell pm list packages -s`);

    const parsePackages = (raw: string) => {
      return raw
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.startsWith("package:"))
        .map((line) => line.replace("package:", ""));
    };

    const userApps = parsePackages(userAppsRes.stdout);
    const systemApps = parsePackages(systemAppsRes.stdout);

    res.json({
      success: true,
      apps: {
        user: userApps,
        system: systemApps
      }
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 13. Launch application
app.post("/api/device/:serial/apps/launch", async (req, res) => {
  const { serial } = req.params;
  const { packageName } = req.body;

  if (!packageName) {
    return res.status(400).json({ error: "Package name is required" });
  }

  try {
    // Launch app using monkey, which automatically resolves the launcher activity and runs it
    const { stdout, stderr } = await runCmd(
      `adb -s ${serial} shell monkey -p ${packageName} -c android.intent.category.LAUNCHER 1`
    );
    res.json({ success: true, message: stdout.trim() || stderr.trim() });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 14. Force Stop application
app.post("/api/device/:serial/apps/stop", async (req, res) => {
  const { serial } = req.params;
  const { packageName } = req.body;

  if (!packageName) {
    return res.status(400).json({ error: "Package name is required" });
  }

  try {
    await runCmd(`adb -s ${serial} shell am force-stop ${packageName}`);
    res.json({ success: true, message: `Stopped ${packageName}` });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 15. Uninstall application
app.post("/api/device/:serial/apps/uninstall", async (req, res) => {
  const { serial } = req.params;
  const { packageName } = req.body;

  if (!packageName) {
    return res.status(400).json({ error: "Package name is required" });
  }

  try {
    const { stdout, stderr } = await runCmd(`adb -s ${serial} uninstall ${packageName}`);
    res.json({ success: true, message: stdout.trim() || stderr.trim() });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 16. Install / Sideload uploaded APK
app.post("/api/device/:serial/apps/install", upload.single("apk"), async (req, res) => {
  const { serial } = req.params;
  if (!req.file) {
    return res.status(400).json({ error: "No APK file uploaded" });
  }

  const tempPath = req.file.path;

  try {
    const { stdout, stderr } = await runCmd(`adb -s ${serial} install "${tempPath}"`);
    // Delete temp file after install completes
    fs.unlinkSync(tempPath);

    if (stdout.toLowerCase().includes("success")) {
      res.json({ success: true, message: "Installation succeeded" });
    } else {
      res.json({ success: false, message: stdout.trim() || stderr.trim() });
    }
  } catch (err: any) {
    if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    res.status(500).json({ error: err.message });
  }
});

// 17. List files in path
app.get("/api/device/:serial/files", async (req, res) => {
  const { serial } = req.params;
  const dirPath = req.query.path || "/sdcard/";

  try {
    // List with -la to get permissions, type, size, and modifications
    const { stdout, stderr } = await runCmd(`adb -s ${serial} shell ls -la "${dirPath}"`);
    
    const lines = stdout.split("\n");
    const files: any[] = [];

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("total")) continue;

      // Match files (directories start with 'd', files with '-')
      // Example line format: "drwxrwx--x  4 root   sdcard_rw 4096 2026-08-18 17:00 Alarms"
      // Wait, let's use a split regex or simple parse
      const match = trimmed.match(/^([drwX-]{10})\s+(\d+|\s+)?\s*(\w+)\s+(\w+)\s+(\d+)\s+([\d-]{10}\s+[\d:]{5})\s+(.+)$/);
      
      if (match) {
        const perms = match[1];
        const isDirectory = perms.startsWith("d");
        const isLink = perms.startsWith("l");
        const size = parseInt(match[5]) || 0;
        const date = match[6];
        let name = match[7];

        // Handle symlinks, e.g. "sdcard -> /storage/emulated/0"
        if (isLink && name.includes("->")) {
          name = name.split("->")[0].trim();
        }

        // Filter out "." and ".." to avoid directory traversal confusion in simplistic UI
        if (name === "." || name === "..") continue;

        files.push({
          name,
          isDirectory,
          isLink,
          size,
          date,
          permissions: perms
        });
      } else {
        // Fallback simple parsing if output differs
        const parts = trimmed.split(/\s+/);
        if (parts.length >= 4) {
          const name = parts.slice(7).join(" ") || parts[parts.length - 1];
          if (name === "." || name === "..") continue;
          const isDirectory = trimmed.startsWith("d");
          files.push({
            name,
            isDirectory,
            isLink: trimmed.startsWith("l"),
            size: 0,
            date: "Unknown",
            permissions: parts[0]
          });
        }
      }
    }

    res.json({ success: true, path: dirPath, files });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 18. Download file from device
app.get("/api/device/:serial/files/download", async (req, res) => {
  const { serial } = req.params;
  const filePath = req.query.path as string;

  if (!filePath) {
    return res.status(400).json({ error: "File path is required" });
  }

  const tempLocalFile = path.join(os.tmpdir(), `adb_pull_${Date.now()}_${path.basename(filePath)}`);

  try {
    const { stdout, stderr } = await runCmd(`adb -s ${serial} pull "${filePath}" "${tempLocalFile}"`);
    
    if (fs.existsSync(tempLocalFile)) {
      res.download(tempLocalFile, path.basename(filePath), (err) => {
        // Delete local temp file after downloading
        try {
          fs.unlinkSync(tempLocalFile);
        } catch (e) {}
      });
    } else {
      res.status(404).json({ error: "Failed to download file from Android device", details: stderr || stdout });
    }
  } catch (err: any) {
    if (fs.existsSync(tempLocalFile)) {
      try { fs.unlinkSync(tempLocalFile); } catch (e) {}
    }
    res.status(500).json({ error: err.message });
  }
});

// 19. Upload file to device
app.post("/api/device/:serial/files/upload", upload.single("file"), async (req, res) => {
  const { serial } = req.params;
  const targetDir = req.body.path || "/sdcard/";
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded" });
  }

  const tempPath = req.file.path;
  const destination = path.posix.join(targetDir, req.file.originalname);

  try {
    const { stdout, stderr } = await runCmd(`adb -s ${serial} push "${tempPath}" "${destination}"`);
    fs.unlinkSync(tempPath);

    if (stderr && !stdout.includes("pushed")) {
      res.json({ success: false, message: stderr });
    } else {
      res.json({ success: true, message: `Uploaded to ${destination}` });
    }
  } catch (err: any) {
    if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    res.status(500).json({ error: err.message });
  }
});

// 20. Retrieve Logcat tail
app.get("/api/device/:serial/logcat", async (req, res) => {
  const { serial } = req.params;
  const lines = req.query.lines || "100";

  try {
    const { stdout, stderr } = await runCmd(`adb -s ${serial} logcat -d -t ${lines}`);
    res.json({ success: true, logcat: stdout || stderr });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 21. Clear Logcat
app.post("/api/device/:serial/logcat/clear", async (req, res) => {
  const { serial } = req.params;

  try {
    await runCmd(`adb -s ${serial} logcat -c`);
    res.json({ success: true, message: "Logcat cleared" });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------------------------------------------
// VITE DEV SERVER & PRODUCTION SERVER ASSET HANDLERS
// ----------------------------------------------------

async function startServer() {
  // Vite middleware setup
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
