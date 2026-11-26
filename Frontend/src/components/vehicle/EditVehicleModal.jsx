import React, { useState, useEffect } from 'react';
import { api } from '../../api/api';
import VehicleStyleFields from './VehicleStyleFields';
import { VEHICLE_NUMBER_REGEX } from '../../constants/validation';
import { CONNECTOR_TYPES } from '../../constants/carData';
import { Modal, InputField, Btn, Alert } from '../ui/index';

// No battery field of any kind here, on purpose — see models/User.js for
// the full reasoning. ChargeWay has no telemetry connection to any
// vehicle, and even a clearly-labeled health estimate kept reading as a
// live/authoritative number it was never meant to be.
const EditVehicleModal = ({ vehicle, onClose, onSaved }) => {
  const [nickname, setNickname] = useState("");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [connectorType, setConnectorType] = useState("CCS2");
  const [color, setColor] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (vehicle) {
      setNickname(vehicle.nickname || "");
      setVehicleNumber(vehicle.vehicleNumber || "");
      setConnectorType(vehicle.connectorType || "CCS2");
      setColor(vehicle.color || "");
      setError("");
    }
  }, [vehicle]);

  const vnOk = VEHICLE_NUMBER_REGEX.test((vehicleNumber || "").replace(/\s/g, ""));

  const submit = async (e) => {
    e.preventDefault();
    if (!vnOk) { setError("Enter a valid vehicle number"); return; }
    setLoading(true); setError("");
    const res = await api.put(`/user/vehicles/${vehicle._id}`, {
      nickname: nickname.trim(), vehicleNumber, connectorType, color,
    });
    setLoading(false);
    if (res.ok) { onSaved(res.data); }
    else setError(res.error || "Failed to update vehicle.");
  };

  return (
    <Modal open={!!vehicle} onClose={onClose} title={`Edit ${vehicle?.brand || ""} ${vehicle?.model || ""}`}>
      <form onSubmit={submit} className="space-y-4">
        <Alert message={error} />
        <InputField label="Nickname" value={nickname} onChange={e => setNickname(e.target.value)} placeholder="e.g. My daily driver" />
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-1.5">Vehicle Number</label>
          <input type="text" value={vehicleNumber} onChange={e => setVehicleNumber(e.target.value.toUpperCase())}
            className="w-full rounded-xl px-4 py-2.5 text-white text-center font-mono tracking-widest outline-none border"
            style={{ background: "rgba(255,255,255,0.05)", borderColor: vnOk ? "rgba(34,224,122,0.5)" : "rgba(255,255,255,0.1)" }} />
          {!vnOk && <p className="text-red-400 text-xs mt-1 text-center">Invalid format. Try MH12AB3456</p>}
        </div>
        <VehicleStyleFields color={color} onColor={setColor} connector={connectorType} onConnector={setConnectorType} />
        <Btn type="submit" loading={loading} className="w-full">Save Changes</Btn>
      </form>
    </Modal>
  );
};

export default EditVehicleModal;
