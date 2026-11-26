// Tiny test helper: real HTTP calls to a running API (default http://localhost:5000).
// Usage: node tools/integration/01-checkin.js   (needs MongoDB + the API running; see README.md here)
const BASE = process.env.API || "http://localhost:5000";
let pass = 0, fail = 0; const failures = [];
async function call(method, path, token, body, extraHeaders = {}) {
  const res = await fetch(BASE + path, {
    method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extraHeaders },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null; try { data = await res.json(); } catch {}
  return { status: res.status, data };
}
function check(name, cond, detail) {
  if (cond) { pass++; console.log("  PASS", name); }
  else { fail++; failures.push(name); console.log("  FAIL", name, detail !== undefined ? "→ " + JSON.stringify(detail).slice(0, 300) : ""); }
}
function summary() {
  console.log(`\n${pass} passed, ${fail} failed`); if (fail) console.log("Failed:\n - " + failures.join("\n - "));
  process.exit(fail ? 1 : 0);
}
const uniq = () => Math.random().toString(36).slice(2, 8);
module.exports = { call, check, summary, uniq, BASE };

// Admin for tests: bootstrap on a fresh DB (saves creds to .admin.json), otherwise reuse them or ADMIN_EMAIL/ADMIN_PASSWORD.
const fs = require("fs"), path = require("path");
async function getAdminToken() {
  const f = path.join(__dirname, ".admin.json");
  let creds = process.env.ADMIN_EMAIL ? { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD } : (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : null);
  if (creds) { const l = await call("POST", "/api/auth/login", null, creds); if (l.data?.token) return l.data.token; }
  creds = { email: `admin${uniq()}@t.in`, password: "Passw0rd!x" };
  const b = await call("POST", "/api/auth/bootstrap-admin", null, { name: "Admin", ...creds }, { "x-bootstrap-secret": process.env.BOOTSTRAP_ADMIN_SECRET || "bootsecret" });
  if (b.data?.token) fs.writeFileSync(f, JSON.stringify(creds));
  return b.data?.token;
}
async function register(s, name, role, extra = {}) {
  const email = `${name}${s}@t.in`;
  const r = await call("POST", "/api/auth/register", null, { name, email, phone: "9876543210", password: "Passw0rd!x", role, ...extra });
  const l = await call("POST", "/api/auth/login", null, { email, password: "Passw0rd!x" });
  return { id: l.data?.user?._id || l.data?.user?.id, email, token: l.data?.token, reg: r, login: l };
}
module.exports.getAdminToken = getAdminToken; module.exports.register = register;
