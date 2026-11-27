/**
 * Makes sure a default Admin account always exists.
 *
 * Runs on every server start (after MongoDB connects), so a fresh / wiped
 * database on Render always gets its Admin back automatically.
 *
 * Configure in Render -> Environment (or Backend/.env locally):
 *   ADMIN_NAME      default "Priyansh"
 *   ADMIN_EMAIL     default "priyanshp715@gmail.com"   <- this is the LOGIN id
 *   ADMIN_PASSWORD  <- SET THIS to your real password.
 *
 * Behaviour:
 *   - No Admin with ADMIN_EMAIL  -> created (role Admin, verified).
 *   - Admin exists and ADMIN_PASSWORD is set in the environment -> the stored
 *     password is synced to it. So changing the password = edit ADMIN_PASSWORD
 *     on Render and redeploy/restart. Nothing else to do.
 *   - If ADMIN_PASSWORD is NOT set, a temporary placeholder is used ONLY when
 *     creating the account the first time, and a loud warning is logged.
 */
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const logger = require("./logger");

const PLACEHOLDER_PASSWORD = "ChangeMe@12345";

async function ensureAdmin() {
  try {
    const name = (process.env.ADMIN_NAME || "Priyansh").trim();
    const email = (process.env.ADMIN_EMAIL || "priyanshp715@gmail.com").trim().toLowerCase();
    const envPassword = process.env.ADMIN_PASSWORD;

    let admin = await User.findOne({ email });

    if (!admin) {
      admin = new User({
        name, email,
        password: envPassword || PLACEHOLDER_PASSWORD,
        role: "Admin",
        isVerified: true,
        isActive: true,
      });
      await admin.save();
      if (envPassword) {
        logger.info(`Admin account created for ${email}.`);
      } else {
        logger.warn(`Admin account created for ${email} with the TEMPORARY password "${PLACEHOLDER_PASSWORD}". Set ADMIN_PASSWORD in Render -> Environment NOW and restart.`);
      }
      return;
    }

    let changed = false;
    if (admin.role !== "Admin") { admin.role = "Admin"; changed = true; }
    if (admin.isActive === false) { admin.isActive = true; changed = true; }
    if (!admin.isVerified) { admin.isVerified = true; changed = true; }
    if (envPassword && !(await bcrypt.compare(envPassword, admin.password || ""))) {
      admin.password = envPassword; // hashed by the pre-save hook
      changed = true;
      logger.info("Admin password updated from ADMIN_PASSWORD.");
    }
    if (changed) await admin.save();
  } catch (err) {
    // Never take the server down because of this.
    logger.error({ err }, "ensureAdmin failed — Admin login may not work until this is fixed.");
  }
}

module.exports = { ensureAdmin };
