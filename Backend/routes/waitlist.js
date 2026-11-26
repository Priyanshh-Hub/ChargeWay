const express = require("express");
const Waitlist = require("../models/Waitlist");
const Station = require("../models/Station");
const { verifyToken } = require("../middleware/auth");

const router = express.Router();

// POST /api/waitlist — join the waitlist for a station. Only makes sense
// when every charger is currently occupied; joining a station with a
// free charger is just confusing (book it instead), so that's rejected
// with a clear message rather than silently accepted.
router.post("/", verifyToken, async (req, res) => {
  try {
    const { stationId } = req.body;
    if (!stationId) return res.status(400).json({ error: "stationId is required." });

    const station = await Station.findById(stationId);
    if (!station) return res.status(404).json({ error: "Station not found" });

    const hasAvailable = (station.chargers || []).some(c => c.status === "Available");
    if (hasAvailable) {
      return res.status(400).json({ error: "This station has a free charger right now — no need to wait, just book it." });
    }

    const existing = await Waitlist.findOne({ stationId, userId: req.user.id, status: "Waiting" });
    if (existing) return res.json({ entry: existing, message: "You're already on the waitlist for this station." });

    const entry = await Waitlist.create({ stationId, userId: req.user.id });
    const position = await Waitlist.countDocuments({ stationId, status: "Waiting", createdAt: { $lte: entry.createdAt } });

    res.status(201).json({ entry, position, message: `You're #${position} on the waitlist. We'll notify you the moment a charger opens up.` });
  } catch (err) {
    if (err.code === 11000) {
      return res.json({ message: "You're already on the waitlist for this station." });
    }
    res.status(500).json({ error: err.message });
  }
});

// GET /api/waitlist/mine — this rider's active waitlist entries, with
// queue position, so the app can show "you're #2 in line" without the
// rider needing to ask.
router.get("/mine", verifyToken, async (req, res) => {
  try {
    const entries = await Waitlist.find({ userId: req.user.id, status: { $in: ["Waiting", "Notified"] } })
      .populate("stationId", "name address")
      .sort({ createdAt: 1 });

    const withPosition = await Promise.all(entries.map(async (e) => {
      const position = e.status === "Waiting"
        ? await Waitlist.countDocuments({ stationId: e.stationId._id, status: "Waiting", createdAt: { $lte: e.createdAt } })
        : null;
      return { ...e.toObject(), position };
    }));

    res.json({ entries: withPosition });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/waitlist/:id — leave the waitlist.
router.delete("/:id", verifyToken, async (req, res) => {
  try {
    const entry = await Waitlist.findOne({ _id: req.params.id, userId: req.user.id });
    if (!entry) return res.status(404).json({ error: "Waitlist entry not found" });
    entry.status = "Expired";
    await entry.save();
    res.json({ message: "Removed from waitlist." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
