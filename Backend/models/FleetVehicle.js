const mongoose = require("mongoose");

// A vehicle in a station manager's saved fleet. Used by the Fleet Optimizer so
// vehicles are entered once and kept, instead of being retyped every session.
const FleetVehicleSchema = new mongoose.Schema({
  ownerId:      { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name:         { type: String, required: true, trim: true, maxlength: 60 },
  plate:        { type: String, trim: true, uppercase: true, maxlength: 20, default: "" },
  category:     { type: String, enum: ["Car", "Van", "Bus", "Truck", "Two-wheeler", "Three-wheeler"], default: "Car" },
  batteryKwh:   { type: Number, required: true, min: 1, max: 1000 },
  maxChargeKw:  { type: Number, default: null, min: 0, max: 1000 },
  connectorType:{ type: String, trim: true, maxlength: 20, default: "" },
  priority:     { type: String, enum: ["High", "Medium", "Low"], default: "Medium" },
  notes:        { type: String, trim: true, maxlength: 300, default: "" },
}, { timestamps: true });

FleetVehicleSchema.index({ ownerId: 1, plate: 1 }, { unique: true, partialFilterExpression: { plate: { $gt: "" } } });

module.exports = mongoose.model("FleetVehicle", FleetVehicleSchema);
