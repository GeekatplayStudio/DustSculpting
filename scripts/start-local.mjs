import { existsSync, statSync } from "node:fs";
import { createConnection, createServer } from "node:net";
import { networkInterfaces } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn, spawnSync } from "node:child_process";

const projectRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const minimumNode = [22, 13, 0];

function versionParts(version) {
  return version.replace(/^v/, "").split(".").map((part) => Number.parseInt(part, 10) || 0);
}

function versionAtLeast(current, minimum) {
  for (let index = 0; index < minimum.length; index++) {
    if ((current[index] ?? 0) > minimum[index]) return true;
    if ((current[index] ?? 0) < minimum[index]) return false;
  }
  return true;
}

function npmProcess(args) {
  if (process.platform === "win32") {
    return {
      command: process.env.ComSpec || "cmd.exe",
      args: ["/d", "/s", "/c", "npm", ...args],
    };
  }
  return { command: "npm", args };
}

function dependenciesNeedInstall() {
  const vinext = join(
    projectRoot,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "vinext.cmd" : "vinext",
  );
  const rootLock = join(projectRoot, "package-lock.json");
  const installedLock = join(projectRoot, "node_modules", ".package-lock.json");
  if (!existsSync(vinext) || !existsSync(installedLock)) return true;
  if (!existsSync(rootLock)) return false;
  return statSync(rootLock).mtimeMs > statSync(installedLock).mtimeMs + 1000;
}

async function addressAvailable(port, host, ipv6Only = false) {
  return new Promise((resolve) => {
    const server = createServer();
    server.unref();
    server.once("error", (error) => {
      if (
        host === "::"
        && (error.code === "EAFNOSUPPORT" || error.code === "EADDRNOTAVAIL")
      ) {
        resolve(true);
        return;
      }
      resolve(false);
    });
    server.listen({ host, port, ipv6Only }, () => {
      server.close(() => resolve(true));
    });
  });
}

async function addressHasListener(port, host) {
  return new Promise((resolve) => {
    const socket = createConnection({ host, port });
    let settled = false;
    const finish = (inUse) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(inUse);
    };

    socket.setTimeout(250);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
  });
}

async function portAvailable(port) {
  // Windows may allow a second probe server to bind a port already owned by
  // another Node process. Probe every local address first, then verify that
  // both IPv4 and IPv6 wildcard addresses can be bound.
  const probeHosts = new Set(["127.0.0.1", "::1"]);
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal) probeHosts.add(entry.address);
    }
  }
  const listeners = await Promise.all(
    [...probeHosts].map((host) => addressHasListener(port, host)),
  );
  if (listeners.some(Boolean)) return false;

  if (!(await addressAvailable(port, "0.0.0.0"))) return false;
  return addressAvailable(port, "::", true);
}

async function findPort(start = 3000, end = 65535) {
  for (let port = start; port <= end; port++) {
    if (await portAvailable(port)) return port;
  }
  throw new Error(`No available port found between ${start} and ${end}.`);
}

function localAddresses(port) {
  const preferred = new Set();
  const fallback = new Set();
  for (const [name, entries] of Object.entries(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family !== "IPv4" || entry.internal || entry.address.startsWith("169.254.")) continue;
      const address = `http://${entry.address}:${port}`;
      fallback.add(address);
      if (!/virtual|vmware|vethernet|docker|wsl|hyper-v|tailscale|loopback/i.test(name)) preferred.add(address);
    }
  }
  return [...(preferred.size ? preferred : fallback)];
}

function printAddresses(port) {
  const network = localAddresses(port);
  console.log("");
  console.log("======================================================");
  console.log("  DUSTFORGE IS READY TO START");
  console.log("======================================================");
  console.log(`  This computer:  http://localhost:${port}`);
  if (network.length) {
    console.log("");
    console.log("  Other devices on the same Wi-Fi / network:");
    for (const address of network) console.log(`  ${address}`);
  } else {
    console.log("");
    console.log("  Network address: unavailable (localhost still works)");
  }
  console.log("");
  console.log("  Keep this window open. Press Ctrl+C to stop.");
  console.log("  If prompted, allow network access through the firewall.");
  console.log("======================================================");
  console.log("");
}

async function main() {
  if (!versionAtLeast(versionParts(process.version), minimumNode)) {
    console.error(`DustForge requires Node.js 22.13 or newer. Current version: ${process.version}`);
    console.error("Download the current LTS release from https://nodejs.org/");
    process.exitCode = 1;
    return;
  }

  if (dependenciesNeedInstall()) {
    console.log("Preparing DustForge for first use. This may take a few minutes...");
    const installCommand = npmProcess(["ci"]);
    const install = spawnSync(installCommand.command, installCommand.args, {
      cwd: projectRoot,
      stdio: "inherit",
    });
    if (install.status !== 0) {
      console.error("Dependency installation failed. Check the messages above and try again.");
      process.exitCode = install.status ?? 1;
      return;
    }
  }

  const port = await findPort();
  if (port !== 3000) {
    console.log(`Port 3000 is already in use. Automatically switching to port ${port}.`);
  }
  printAddresses(port);
  if (process.env.DUSTFORGE_DRY_RUN === "1") return;

  const startCommand = npmProcess([
    "run", "dev", "--", "--hostname", "0.0.0.0", "--port", String(port),
  ]);
  let child;
  try {
    child = spawn(startCommand.command, startCommand.args, {
      cwd: projectRoot,
      stdio: "inherit",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Could not start DustForge: ${message}`);
    process.exitCode = 1;
    return;
  }
  child.once("error", (error) => {
    console.error(`Could not start DustForge: ${error.message}`);
    process.exitCode = 1;
  });
  child.once("exit", (code) => {
    process.exitCode = code ?? 0;
  });
}

await main();
