import React, { useState, useEffect, useCallback } from 'react';
import { GoogleMap, LoadScript, Circle, Marker, DirectionsRenderer } from '@react-google-maps/api';

const MapView = () => {
  const [map, setMap] = useState(null);
  const [userLocation] = useState({ lat: 12.9716, lng: 77.5946 });
  const [accidentZones, setAccidentZones] = useState([]);
  const [activeAlert, setActiveAlert] = useState(null);
  const [directions, setDirections] = useState(null);
  const [isNavigating, setIsNavigating] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [loading, setLoading] = useState(true);

  const [fromAddress, setFromAddress] = useState('');
  const [toAddress, setToAddress] = useState('');
  const [routeZones, setRouteZones] = useState([]);

  useEffect(() => {
    fetch('http://localhost:5000/zones')
      .then(res => res.json())
      .then(data => {
        setAccidentZones(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const mapStyles = {
    height: '60vh',
    width: '100%'
  };

  const mapOptions = {
    center: accidentZones.length > 0
      ? { lat: accidentZones[0].lat, lng: accidentZones[0].lng }
      : userLocation,
    zoom: 11,
    mapTypeControl: false,
    streetViewControl: false,
    fullscreenControl: false,
  };

  const getZoneColor = (riskLevel) => {
    switch (riskLevel) {
      case 'high': return '#ff4444';
      case 'medium': return '#ffaa00';
      case 'low': return '#44ff44';
      default: return '#888888';
    }
  };

  const getZoneName = (wardName) => {
    if (wardName === 'other') return 'Outer Ring Road Area';
    return wardName;
  };

  const onMapLoad = useCallback((mapInstance) => {
    setMap(mapInstance);
    setIsLoaded(true);
  }, []);

  const planRoute = () => {
    if (!fromAddress || !toAddress) {
      alert('Please enter both From and To addresses');
      return;
    }
    if (!isLoaded || !window.google) {
      alert('Maps API not loaded yet. Please wait.');
      return;
    }
    const directionsService = new window.google.maps.DirectionsService();
    directionsService.route(
      { origin: fromAddress, destination: toAddress, travelMode: window.google.maps.TravelMode.DRIVING },
      (result, status) => {
        if (status === 'OK') {
          setDirections(result);
          analyzeRouteZones(result);
        } else {
          alert('Failed to calculate route. Check your addresses.');
        }
      }
    );
  };

  const analyzeRouteZones = (routeResult) => {
    if (!window.google) return;
    const routePath = routeResult.routes[0].overview_path;
    const zonesOnRoute = accidentZones.filter(zone =>
      routePath.some(point =>
        window.google.maps.geometry.spherical.computeDistanceBetween(
          new window.google.maps.LatLng(point.lat(), point.lng()),
          new window.google.maps.LatLng(zone.lat, zone.lng)
        ) <= 500
      )
    );
    setRouteZones(zonesOnRoute);
    if (zonesOnRoute.length > 0) {
      setActiveAlert({
        message: '⚠️ ROUTE ALERT',
        location: `${zonesOnRoute.length} accident zones on your route`,
        distance: routeResult.routes[0].legs[0].distance.text,
        riskType: `Highest risk: ${zonesOnRoute[0].primaryAlarmType} (${getZoneName(zonesOnRoute[0].wardName)})`,
        suggestion: 'Drive carefully or consider alternate route',
      });
      setTimeout(() => setActiveAlert(null), 8000);
    }
  };

  const startNavigation = () => {
    if (!directions) {
      alert('Plan the route first');
      return;
    }
    if (routeZones.length === 0) {
      alert('No accident zones on this route.');
      return;
    }
    setIsNavigating(true);
    let alertIndex = 0;
    const showNextAlert = () => {
      if (alertIndex < routeZones.length) {
        const zone = routeZones[alertIndex];
        setActiveAlert({
          message: '⚠️ APPROACHING ACCIDENT ZONE',
          location: getZoneName(zone.wardName),
          distance: '400 meters',
          riskType: `${zone.primaryAlarmType} - ${zone.totalAlerts} alerts`,
          suggestion: `Risk level: ${zone.riskLevel.toUpperCase()} - Slow down and be cautious`
        });
        setTimeout(() => {
          setActiveAlert(null);
          alertIndex++;
          if (alertIndex < routeZones.length) {
            setTimeout(showNextAlert, 3000);
          } else {
            setIsNavigating(false);
          }
        }, 5000);
      } else {
        setIsNavigating(false);
      }
    };
    showNextAlert();
  };

  const handleZoneClick = (zone) => {
    setActiveAlert({
      message: `${zone.riskLevel.toUpperCase()} RISK ZONE`,
      location: getZoneName(zone.wardName),
      distance: 'Current location',
      riskType: `${zone.primaryAlarmType} - ${zone.totalAlerts} alerts`,
      suggestion: `Risk Score: ${zone.riskScore.toFixed(2)}`
    });
    setTimeout(() => setActiveAlert(null), 4000);
  };

  const libraries = ['geometry', 'drawing', 'places'];

  if (loading) {
    return (
      <div style={{ padding: 20, textAlign: 'center' }}>
        <h1>Bangalore Accident Zone Prediction System</h1>
        <p>Loading accident data...</p>
      </div>
    );
  }

  return (
    <div style={{ padding: 20 }}>
      <h1>Bangalore Accident Zone Prediction System</h1>
      <p style={{ color: '#666', marginBottom: 20 }}>
        Real-time analysis of {accidentZones.length} accident zones
      </p>

      <div style={{ marginBottom: 20, padding: 15, background: '#f8f9fa', borderRadius: 8, border: '1px solid #dee2e6' }}>
        <h3>Route Planning</h3>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="text"
            placeholder="From: e.g. Koramangala, Bangalore"
            value={fromAddress}
            onChange={e => setFromAddress(e.target.value)}
            style={{ padding: 8, borderRadius: 4, border: '1px solid #ccc', minWidth: 250 }}
          />
          <input
            type="text"
            placeholder="To: e.g. Electronic City, Bangalore"
            value={toAddress}
            onChange={e => setToAddress(e.target.value)}
            style={{ padding: 8, borderRadius: 4, border: '1px solid #ccc', minWidth: 250 }}
          />
          <button onClick={planRoute} disabled={!isLoaded} style={{ padding: '8px 16px', backgroundColor: '#007bff', color: 'white', borderRadius: 4, border: 'none', cursor: 'pointer' }}>
            📍 Plan Route
          </button>
          <button onClick={startNavigation} disabled={!directions || isNavigating} style={{ padding: '8px 16px', backgroundColor: directions ? '#28a745' : '#6c757d', color: 'white', borderRadius: 4, border: 'none', cursor: directions ? 'pointer' : 'not-allowed' }}>
            {isNavigating ? '🚗 Navigating...' : '🚗 Start Navigation'}
          </button>
        </div>
        {routeZones.length > 0 && (
          <div style={{ marginTop: 10, padding: 10, background: '#fff3cd', borderRadius: 4 }}>
            <strong>⚠️ Route Alert:</strong> {routeZones.length} accident zones detected on this route
          </div>
        )}
      </div>

      {activeAlert && (
        <div style={{ position: 'fixed', top: 20, right: 20, background: '#ff4444', color: 'white', padding: 20, borderRadius: 8, zIndex: 1000, maxWidth: 350, boxShadow: '0 4px 8px rgba(0,0,0,0.3)' }}>
          <h3>{activeAlert.message}</h3>
          <p><strong>Location:</strong> {activeAlert.location}</p>
          <p><strong>Distance:</strong> {activeAlert.distance}</p>
          <p><strong>Alert Type:</strong> {activeAlert.riskType}</p>
          <p>{activeAlert.suggestion}</p>
        </div>
      )}

      <LoadScript googleMapsApiKey={process.env.REACT_APP_GOOGLE_MAPS_API_KEY} libraries={libraries}>
        <GoogleMap mapContainerStyle={mapStyles} options={mapOptions} onLoad={onMapLoad}>
          {accidentZones.map((zone, i) => (
            <Circle key={i} center={{ lat: zone.lat, lng: zone.lng }} radius={zone.alertRadius || 400} options={{
              fillColor: getZoneColor(zone.riskLevel),
              fillOpacity: 0.3,
              strokeColor: getZoneColor(zone.riskLevel),
              strokeOpacity: 1,
              strokeWeight: routeZones.includes(zone) ? 3 : 2,
              clickable: true
            }} onClick={() => handleZoneClick(zone)} />
          ))}
          {accidentZones.map((zone, i) => (
            <Marker key={`marker-${i}`} position={{ lat: zone.lat, lng: zone.lng }} title={`${getZoneName(zone.wardName)} - ${zone.riskLevel} risk - ${zone.totalAlerts} alerts`} onClick={() => handleZoneClick(zone)} />
          ))}
          {directions && (
            <DirectionsRenderer directions={directions} options={{ suppressMarkers: false, polylineOptions: { strokeColor: routeZones.length > 0 ? '#ff6b6b' : '#2196F3', strokeWeight: 4 } }} />
          )}
          <Marker position={userLocation} title="Your Location" />
        </GoogleMap>
      </LoadScript>

      <div style={{ marginTop: 20, padding: 15, background: '#f5f5f5', borderRadius: 8 }}>
        <h3>Live Accident Zone Data</h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 15, marginBottom: 15 }}>
          {accidentZones.map((zone, i) => (
            <div key={i} style={{ padding: 12, minWidth: 200, background: 'white', borderRadius: 6, border: `3px solid ${getZoneColor(zone.riskLevel)}` }}>
              <strong>{getZoneName(zone.wardName)}</strong><br />
              <span style={{ fontSize: 13, color: '#666' }}>
                Alert Type: {zone.primaryAlarmType}<br />
                Total Incidents: {zone.totalAlerts}<br />
                Risk Score: {zone.riskScore?.toFixed(2)}<br />
                Risk Level: <span style={{ color: getZoneColor(zone.riskLevel) }}>{zone.riskLevel.toUpperCase()}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default MapView;
