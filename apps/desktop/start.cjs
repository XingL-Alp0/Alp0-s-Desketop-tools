"use strict";

// Node's ELECTRON_RUN_AS_NODE env var makes the Electron binary behave as plain
// Node, which prevents the desktop window from opening. Remove it for the child
// process so `pnpm desktop` also works in shells that export this variable.
const { spawn } = require("node:child_process");
const electronPath = require("electron");

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electronPath, ["."], {
  cwd: __dirname,
  env,
  stdio: "inherit",
});

child.on("error", (error) => {
  console.error(`无法启动 Electron：${error.message}`);
  process.exitCode = 1;
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
