const pino = require("pino");

const isDev = process.env.NODE_ENV !== "production";

// pino-pretty is a devDependency. If it isn't installed (e.g. a host that
// skips devDependencies but doesn't set NODE_ENV=production) fall back to plain
// JSON logs instead of crashing at boot.
let prettyAvailable = false;
try { require.resolve("pino-pretty"); prettyAvailable = true; } catch (_) {}

const logger = pino(
  isDev && prettyAvailable
    ? { level: "debug", transport: { target: "pino-pretty", options: { colorize: true, translateTime: "HH:MM:ss", ignore: "pid,hostname" } } }
    : { level: isDev ? "debug" : "info" }
);

module.exports = logger;
