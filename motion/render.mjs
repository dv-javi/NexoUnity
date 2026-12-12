#!/usr/bin/env node
/**
 * Nexo Opening Animation — Production Render Pipeline
 *
 * Step 1: Remotion → PNG RGBA sequence (1920×1080 @ 60fps)
 * Step 2: ffmpeg → ProRes 4444 master (yuva444p10le, lossless alpha)
 * Step 3: ffmpeg → HEVC with Alpha .mov via VideoToolbox (hvc1 tag, macOS 13+/WKWebView)
 * Step 4: Copy final .mov to public/assets/nexo-opening.mov
 *
 * Usage:
 *   cd motion && npm install && node render.mjs
 *
 * Requirements:
 *   - macOS Apple Silicon (VideoToolbox HEVC encoder)
 *   - ffmpeg with VideoToolbox support: `brew install ffmpeg`
 *   - Node.js 18+
 */

import { execSync } from "child_process";
import { mkdirSync, existsSync, copyFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = __dirname;
const renders = resolve(root, "renders");
const frames = resolve(renders, "frames");
const master = resolve(renders, "nexo-opening-master.mov");
const hevc = resolve(renders, "nexo-opening-hevc.mov");
const dest = resolve(root, "../public/assets/nexo-opening.mov");

function run(cmd, label) {
  console.log(`\n▶ ${label}`);
  console.log(`  ${cmd.slice(0, 100)}...`);
  execSync(cmd, { stdio: "inherit", cwd: root });
  console.log(`  ✓ Done`);
}

// 1. Prepare output directories
mkdirSync(frames, { recursive: true });

// 2. Render PNG RGBA sequence via Remotion
//    --codec=png renders each frame as RGBA PNG with alpha channel
run(
  `npx remotion render src/Root.tsx NexoOpening` +
  ` --codec=png` +
  ` --image-format=png` +
  ` --output="${frames}/frame"` +
  ` --concurrency=4` +
  ` --log=verbose`,
  "Remotion → PNG RGBA sequence"
);

// 3. Encode ProRes 4444 master (archival quality, yuva444p10le = alpha preserved)
//    prores_ks profile=4444 gives full YUV+Alpha at 10-bit
run(
  `/opt/homebrew/bin/ffmpeg -y` +
  ` -framerate 60` +
  ` -i "${frames}/frame%08d.png"` +
  ` -c:v prores_ks` +
  ` -profile:v 4444` +
  ` -pix_fmt yuva444p10le` +
  ` -vendor apl0` +
  ` "${master}"`,
  "ffmpeg → ProRes 4444 master"
);

// 4. Encode HEVC with Alpha for WKWebView
//    hevc_videotoolbox: Apple's hardware encoder (ARM64 required)
//    -tag:v hvc1: makes Safari/WKWebView treat this as a "HEVC A" track
//    -alpha_quality 0.75: balance quality vs. file size (0=lowest, 1=lossless)
//    Result: typically ~8-15 MB for a 10 s clip
run(
  `/opt/homebrew/bin/ffmpeg -y` +
  ` -i "${master}"` +
  ` -c:v hevc_videotoolbox` +
  ` -tag:v hvc1` +
  ` -alpha_quality 0.75` +
  ` -b:v 20M` +
  ` -movflags +faststart` +
  ` "${hevc}"`,
  "ffmpeg → HEVC with Alpha (hvc1, VideoToolbox)"
);

// 5. Copy to Tauri public/assets
console.log(`\n▶ Copying to ${dest}`);
copyFileSync(hevc, dest);
console.log(`  ✓ ${dest}`);

console.log(`\n✅ Render complete.`);
console.log(`   Master : ${master}`);
console.log(`   HEVC   : ${hevc}`);
console.log(`   Tauri  : ${dest}`);
console.log(`\nVerify alpha on multiple backgrounds before shipping.`);
