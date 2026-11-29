const mongoose = require("mongoose");
const logger = require("../utils/logger");

// Accept either variable name (MONGO_URI is canonical; MONGODB_URI is what many
// hosts/tutorials use). On Render, set this in Dashboard -> Environment.
const MONGO_URI = (
  process.env.MONGO_URI || process.env.MONGODB_URI || "mongodb://localhost:27017/chargeway"
).trim().replace(/^["']+|["']+$/g, ""); // Render keeps quotes literally — strip them if pasted from a .env file

// An Atlas URI with no database name in it (…mongodb.net or …mongodb.net/?opts)
// silently stores everything in a database called "test". Force "chargeway"
// unless the URI already names one.
const hasDbName = /^mongodb(\+srv)?:\/\/[^/]+\/[^/?]+/.test(MONGO_URI);
const MONGO_OPTS = hasDbName ? {} : { dbName: process.env.MONGO_DB_NAME || "chargeway" };
// Previously this used Mongoose's default 30s serverSelectionTimeout with
// no retry — meaning a slow/misconfigured DB (wrong URI, an Atlas cluster
// still waking up, IP not whitelisted) made the ENTIRE server hang for up
// to 30 seconds before hard-exiting, since server.js waits on this promise
// before calling app.listen(). Nothing responded — not even /api/health —
// for the whole 30s. Fixed: fail fast (5s) and retry with backoff instead
// of crashing the process on the first hiccup.
logger.info({
  mongoUriExists: Boolean(MONGO_URI),
  validMongoScheme:
    MONGO_URI.startsWith("mongodb://") ||
    MONGO_URI.startsWith("mongodb+srv://"),
  mongoUriLength: MONGO_URI.length
}, "MongoDB configuration check");



const connectDB = async (retries = 5, delayMs = 3000) => {
  if (mongoose.connection.readyState === 1) return;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await mongoose.connect(MONGO_URI, {
        serverSelectionTimeoutMS: 8000, // fail fast instead of the 30s default
        ...MONGO_OPTS,
      });
logger.info("MongoDB connected successfully");
      await repairGoogleIdIndex();
      await repairBookingInvoiceNo();
      await repairLegacyStationApprovalStatus();
      await purgeLegacyBatteryField();
      await upgradeLegacyChargersToGunPorts();
      await backfillBusinessModels();
      const { releaseExpiredReservations } = require("../utils/bookingExpiry");
      await releaseExpiredReservations();
      return;
    } catch (err) {
      logger.error(`MongoDB connection attempt ${attempt}/${retries} failed: ${err.message}`);
      if (attempt === retries) {
        logger.error("MongoDB unreachable after all retries. Check MONGO_URI in Render -> Environment, and that Atlas -> Network Access allows 0.0.0.0/0.");
        throw err;
      }
      await new Promise(r => setTimeout(r, delayMs));
    }
  }
};

// One-time self-healing migration, run on every successful connect (cheap
// no-op once the data is clean). Fixes a real bug: the User schema used
// to set `googleId: null` by default on every email/password account. A
// sparse unique index only skips a field that's truly ABSENT, not one
// that's present-and-null — so the first non-Google signup was fine and
// every one after it failed registration outright with a raw Mongo
// E11000 duplicate-key error. This:
//   1. Unsets googleId on any account where it's literally null, so the
//      field goes back to being absent (what the fixed schema intends).
//   2. Rebuilds the users collection's indexes from the current schema —
//      if the real index in MongoDB was created before `sparse: true`
//      ever existed, editing the schema alone doesn't retroactively fix
//      it; the index itself has to be dropped and recreated.
// Wrapped in try/catch and never throws — a failed repair shouldn't take
// the whole server down; worst case registration keeps failing as before
// and this logs why.
async function repairGoogleIdIndex() {
  try {
    const User = require("../models/User");
    // raw collection + $type null: Mongoose timestamps would count every user as "modified", and {googleId:null} also matches missing fields
    const { modifiedCount } = await User.collection.updateMany({ googleId: { $type: "null" } }, { $unset: { googleId: "" } });
    if (modifiedCount > 0) {
      logger.info(`Repaired ${modifiedCount} account(s) with googleId: null (see config/db.js repairGoogleIdIndex).`);
    }
    await User.syncIndexes();
  } catch (err) {
    logger.warn({ err }, "googleId index repair failed — registration may still error if the index is stale. Safe to ignore if this is a brand-new database.");
  }
}

// Bookings saved with `invoiceNo: null` (old schema default) all collide on the unique index, so only
// the first booking ever worked. Unset the nulls; the sparse unique index then ignores those bookings.
async function repairBookingInvoiceNo() {
  try {
    const Booking = require("../models/Booking");
    const { modifiedCount } = await Booking.collection.updateMany({ invoiceNo: null }, { $unset: { invoiceNo: "" } });
    if (modifiedCount > 0) logger.info(`Repaired ${modifiedCount} booking(s) with invoiceNo: null.`);
    await Booking.syncIndexes();
  } catch (err) {
    logger.warn({ err }, "Booking invoiceNo repair failed — a second booking may error if the index is stale.");
  }
}

// Every station created before the partner-approval system existed (see
// models/Station.js approvalStatus) has NO such field in its stored
// document at all — a schema default never retroactively applies to old
// documents. routes/stations.js now treats "field is missing" the same
// as "Approved" as a safety net, but that's a patch over the real data
// gap; this backfills the field explicitly so every station's approval
// state is unambiguous going forward (matters for the admin Partner
// Applications queue, analytics, etc., not just rider-facing visibility).
async function repairLegacyStationApprovalStatus() {
  try {
    const Station = require("../models/Station");
    const { modifiedCount } = await Station.updateMany(
      { approvalStatus: { $exists: false } },
      { $set: { approvalStatus: "Approved" } }
    );
    if (modifiedCount > 0) {
      logger.info(`Backfilled approvalStatus: "Approved" on ${modifiedCount} pre-existing station(s).`);
    }
  } catch (err) {
    logger.warn({ err }, "Legacy station approvalStatus backfill failed — stations should still be visible via the fallback filter in routes/stations.js.");
  }
}

// Chargers saved before guns were modelled have one entry each. Every real
// charger has two guns, so this adds the missing "Gun B" port to each one
// (keeping the original entry's id as Gun A, so existing bookings still point
// at a valid charger). Idempotent: stations already migrated are skipped.
async function upgradeLegacyChargersToGunPorts() {
  try {
    const Station = require("../models/Station");
    const { upgradeLegacyStation } = require("../utils/chargerPorts");
    const stations = await Station.find({ "chargers.unit": { $exists: false } });
    let changed = 0;
    for (const station of stations) {
      if (upgradeLegacyStation(station)) { await station.save(); changed++; }
    }
    if (changed > 0) logger.info(`Added the second charging gun to chargers at ${changed} pre-existing station(s).`);
  } catch (err) {
    logger.warn({ err }, "Legacy charger → gun-port migration failed — stations remain usable as single-gun chargers.");
  }
}

// Stations saved before the five business models existed only have the
// Owned/Partner flag. Owned -> owned; Partner -> independent (the only
// partner kind that could self-register). Admin can reclassify afterwards.
async function backfillBusinessModels() {
  try {
    const Station = require("../models/Station");
    const col = Station.collection;
    const a = await col.updateMany({ businessModel: { $exists: false }, networkType: "Partner" }, { $set: { businessModel: "independent" } });
    const b = await col.updateMany({ businessModel: { $exists: false } }, { $set: { businessModel: "owned" } });
    const n = (a.modifiedCount || 0) + (b.modifiedCount || 0);
    if (n > 0) logger.info(`Assigned a business model to ${n} pre-existing station(s).`);
  } catch (err) {
    logger.warn({ err }, "Business-model backfill failed — stations fall back to their Owned/Partner flag.");
  }
}

module.exports = { connectDB, MONGO_URI };

// The `battery` field (a fake "current charge %" with no real vehicle
// connection behind it) has now been removed from the schema entirely —
// see models/User.js. But any document written *before* that removal
// still has the raw field sitting in the database (Mongoose schema
// changes are never retroactive), and it would keep showing up in any
// raw export, admin API response, or future field-dump view even though
// no current UI displays it. This strips it from every vehicle on every
// account, on both the legacy single-car field and the `cars` array, so
// the field is actually gone from the data, not just hidden by the app.
async function purgeLegacyBatteryField() {
  try {
    const User = require("../models/User");
    const { modifiedCount } = await User.updateMany(
      { $or: [
        { "car.battery": { $exists: true } }, { "cars.battery": { $exists: true } },
        { "car.batteryHealth": { $exists: true } }, { "cars.batteryHealth": { $exists: true } },
      ] },
      { $unset: { "car.battery": "", "cars.$[].battery": "", "car.batteryHealth": "", "cars.$[].batteryHealth": "" } }
    );
    if (modifiedCount > 0) {
      logger.info(`Purged legacy battery/batteryHealth fields from ${modifiedCount} account(s).`);
    }
  } catch (err) {
    logger.warn({ err }, "Legacy battery-field purge failed — harmless if this is a brand-new database.");
  }
}
