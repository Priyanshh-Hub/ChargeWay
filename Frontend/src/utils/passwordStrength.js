// ONE password policy for the whole app. Keep in step with Backend/middleware/validate.js (passwordProblem).
// REQUIRED to submit: at least 8 characters, one lowercase, one uppercase.
// Number / symbol / 12+ characters only make the strength meter greener.
export const PASSWORD_MIN_LENGTH = 8;

export const PASSWORD_RULES = [
  { id: "length", label: "At least 8 characters", required: true,  test: (p) => p.length >= PASSWORD_MIN_LENGTH },
  { id: "lower",  label: "One lowercase letter",  required: true,  test: (p) => /[a-z]/.test(p) },
  { id: "upper",  label: "One uppercase letter",  required: true,  test: (p) => /[A-Z]/.test(p) },
  { id: "number", label: "A number (recommended)", required: false, test: (p) => /\d/.test(p) },
  { id: "symbol", label: "A symbol (recommended)", required: false, test: (p) => /[^A-Za-z0-9]/.test(p) },
];

// Same wording as the server, so the message never changes between the browser and the API.
export function passwordProblem(password = "") {
  const p = String(password);
  if (p.length < PASSWORD_MIN_LENGTH) return "Password must be at least 8 characters.";
  if (p.length > 128) return "Password must be 128 characters or fewer.";
  if (!/[a-z]/.test(p)) return "Password needs at least one lowercase letter.";
  if (!/[A-Z]/.test(p)) return "Password needs at least one uppercase letter.";
  return null;
}

export function isPasswordAcceptable(password = "") {
  return passwordProblem(password) === null;
}

export function getPasswordStrength(password = "") {
  if (!password) return { score: 0, label: "", color: "#475569", percent: 0, unmet: PASSWORD_RULES.filter(r => r.required), rules: PASSWORD_RULES.map(r => ({ ...r, ok: false })) };

  const rules = PASSWORD_RULES.map(r => ({ ...r, ok: r.test(password) }));
  const unmet = rules.filter(r => !r.ok);
  const requiredMet = rules.filter(r => r.required && r.ok).length;
  const allRequired = requiredMet === 3;

  let score = requiredMet + (rules.find(r => r.id === "number").ok ? 1 : 0) + (rules.find(r => r.id === "symbol").ok ? 1 : 0);
  if (password.length >= 12) score += 1;
  if (!allRequired) score = Math.min(score, 2);               // can't look "good" while it is still invalid
  score = Math.min(score, 6);

  const level = !allRequired ? { label: "Too weak", color: "#ef4444" }
    : score <= 3 ? { label: "Okay", color: "#eab308" }
    : score <= 4 ? { label: "Good", color: "#22c55e" }
    : { label: "Strong", color: "#06b6d4" };

  return { score, label: level.label, color: level.color, percent: allRequired ? Math.max(40, Math.round((score / 6) * 100)) : Math.round((requiredMet / 3) * 35), unmet, rules };
}
