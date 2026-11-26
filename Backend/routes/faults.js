const express = require("express");
const Fault = require("../models/Fault");
const Station = require("../models/Station");
const { verifyToken, requireRole } = require("../middleware/auth");
const { logAudit } = require("../utils/audit");

const router = express.Router();

// POST /api/faults — any signed-in rider can report a problem with a
// charger. This is the human signal that feeds the Reliability Score
// (utils/reliability.js) alongside automatic session-success data.
router.post("/", verifyToken, async (req, res) => {
  try {
    const { stationId, chargerId, category, description } = req.body;
    if (!stationId || !category) {
      return res.status(400).json({ error: "Station and a problem category are required." });
    }

    const station = await Station.findById(stationId);
    if (!station) return res.status(404).json({ error: "Station not found" });

    const fault = await Fault.create({
      stationId,
      chargerId: chargerId ?? null,
      reportedBy: req.user.id,
      category,
      description: description?.trim() || undefined,
    });

    res.status(201).json({ fault, message: "Thanks — this has been reported to the station's manager." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/faults — Managers see faults for their own stations only;
// Admin sees everything. Riders never list faults in bulk (they only
// report), so this is role-gated.
router.get("/", verifyToken, requireRole("Station Manager", "Admin"), async (req, res) => {
  try {
    const filter = {};
    if (req.query.status === "Open" || req.query.status === "Resolved") {
      filter.status = req.query.status;
    }

    if (req.user.role === "Station Manager") {
      // Scope strictly to the stations this manager actually owns —
      // never let one manager see another's operational problems.
      const myStations = await Station.find({ managerId: req.user.id }).select("_id");
      filter.stationId = { $in: myStations.map(s => s._id) };
    } else if (req.query.stationId) {
      filter.stationId = req.query.stationId;
    }

    const faults = await Fault.find(filter)
      .populate("reportedBy", "name email")
      .populate("stationId", "name address")
      .sort({ createdAt: -1 })
      .limit(200);

    res.json({ faults });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/faults/:id/resolve — close out a fault with a note.
router.put("/:id/resolve", verifyToken, requireRole("Station Manager", "Admin"), async (req, res) => {
  try {
    const fault = await Fault.findById(req.params.id).populate("stationId", "name managerId");
    if (!fault) return res.status(404).json({ error: "Fault not found" });

    if (req.user.role === "Station Manager" && String(fault.stationId?.managerId) !== String(req.user.id)) {
      return res.status(403).json({ error: "This fault isn't for your station." });
    }
    if (fault.status === "Resolved") {
      return res.status(409).json({ error: "This fault is already resolved." });
    }

    fault.status = "Resolved";
    fault.resolvedBy = req.user.id;
    fault.resolvedAt = new Date();
    fault.resolutionNote = req.body.note?.trim() || null;
    await fault.save();

    await logAudit({ actor: req.user, action: "fault.resolve", targetType: "Fault", targetId: fault._id, details: `Resolved "${fault.category}" at ${fault.stationId?.name}` });
    res.json({ fault, message: "Fault marked resolved." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
