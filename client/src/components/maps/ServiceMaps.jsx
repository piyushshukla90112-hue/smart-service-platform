import React, { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';

const createPinIcon = (color, label) =>
  L.divIcon({
    className: 'custom-map-pin',
    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
      <div style="background:${color};color:#fff;font-size:10px;font-weight:700;padding:3px 8px;border-radius:9999px;box-shadow:0 4px 12px rgba(0,0,0,0.25);white-space:nowrap;border:2px solid #fff;">${label}</div>
      <div style="width:12px;height:12px;background:${color};border:2px solid #fff;border-radius:9999px;margin-top:2px;box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });

const customerPinIcon = createPinIcon('#4338ca', 'Customer');
const staffPinIcon = createPinIcon('#059669', 'Technician');

export const CITY_COORDS = {
  Mumbai: [19.076, 72.8777],
  Delhi: [28.6139, 77.209],
  Bengaluru: [12.9716, 77.5946],
  Pune: [18.5204, 73.8567],
  Hyderabad: [17.385, 78.4867],
  Chennai: [13.0827, 80.2707],
  Kolkata: [22.5726, 88.3639],
};

export const calculateHaversineKm = (lat1, lon1, lat2, lon2) => {
  if ([lat1, lon1, lat2, lon2].some((v) => typeof v !== 'number' || Number.isNaN(v))) {
    return null;
  }
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const ClickHandler = ({ onSelect }) => {
  useMapEvents({
    click(e) {
      onSelect?.(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
};

const RecenterMap = ({ center }) => {
  const map = useMap();
  useEffect(() => {
    if (center && typeof center[0] === 'number' && typeof center[1] === 'number') {
      map.setView(center, map.getZoom());
    }
  }, [center, map]);
  return null;
};

export const AddressPinMap = ({ lat, lng, onChange }) => {
  const center = [Number(lat) || 19.076, Number(lng) || 72.8777];

  return (
    <div className="w-full h-52 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 z-0">
      <MapContainer center={center} zoom={13} className="w-full h-full" scrollWheelZoom={false}>
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <RecenterMap center={center} />
        <ClickHandler onSelect={onChange} />
        <Marker position={center} icon={customerPinIcon}>
          <Popup>Service Location Pin</Popup>
        </Marker>
      </MapContainer>
    </div>
  );
};

export const LiveTrackingMap = ({ customerCoords, staffCoords, staffName, addressLabel }) => {
  const custPos = [
    Number(customerCoords?.lat) || 19.076,
    Number(customerCoords?.lng) || 72.8777,
  ];
  const hasStaff =
    staffCoords && typeof staffCoords.lat === 'number' && typeof staffCoords.lng === 'number';
  const staffPos = hasStaff ? [staffCoords.lat, staffCoords.lng] : null;
  const center = staffPos || custPos;

  return (
    <div className="w-full h-80 sm:h-96 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 z-0">
      <MapContainer center={center} zoom={13} className="w-full h-full">
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <RecenterMap center={center} />
        <Marker position={custPos} icon={customerPinIcon}>
          <Popup>{addressLabel || 'Service Address'}</Popup>
        </Marker>
        {staffPos && (
          <>
            <Marker position={staffPos} icon={staffPinIcon}>
              <Popup>{staffName || 'Assigned Technician'} (Live)</Popup>
            </Marker>
            <Polyline positions={[staffPos, custPos]} pathOptions={{ color: '#4338ca', dashArray: '6 6' }} />
          </>
        )}
      </MapContainer>
    </div>
  );
};
