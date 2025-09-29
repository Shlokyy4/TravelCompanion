import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TextInput, FlatList, TouchableOpacity, Alert, Vibration, Modal } from 'react-native';
import MapView, { Polyline, Marker } from 'react-native-maps';
import * as Location from 'expo-location';
import axios from 'axios';
import { ORS_API_KEY } from '../constants'; 
import styles from '../styles/RTStyles';
import { distanceToPolyline } from '../utils/RouteUtil'; 

const RouteTrackingScreen = () => {
  const [pickup, setPickup] = useState('Current Location');
  const [destination, setDestination] = useState('');
  const [pickupCoords, setPickupCoords] = useState(null);
  const [destinationCoords, setDestinationCoords] = useState(null);
  const [route, setRoute] = useState([]); // Route coordinates
  const [suggestions, setSuggestions] = useState([]);
  const [tracking, setTracking] = useState(false);
  const [currentLocation, setCurrentLocation] = useState(null);
  const [deviated, setDeviated] = useState(false);
  const [deviationCount, setDeviationCount] = useState(0);
  const locationWatcher = useRef(null);
  const mapRef = useRef(null);

  // Get current location on mount
  useEffect(() => {
    (async () => {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission denied', 'Location access needed.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      console.log('Initial location:', loc.coords);
      setPickupCoords(loc.coords);
      setCurrentLocation(loc.coords);
    })();
  }, []);

  // Autocomplete search with ORS geocode
  const searchPlaces = async (text, isDestination = true) => {
    if (text.length < 3) return setSuggestions([]);
    try {
      console.log('Geocoding with key:', ORS_API_KEY.substring(0, 10) + '...');
      const res = await axios.get(`https://api.openrouteservice.org/geocode/search?api_key=${ORS_API_KEY}&text=${text}`);
      setSuggestions(res.data.features.map(f => ({ label: f.properties.label, coords: f.geometry.coordinates }))); // [lng, lat]
    } catch (err) {
      console.error('Geocode error:', err.response ? err.response.data : err.message);
    }
  };

  // Get route from ORS (GET endpoint) - Process GeoJSON response
  const getRoute = async () => {
    console.log('Getting route - pickupCoords:', pickupCoords, 'destinationCoords:', destinationCoords);
    if (!pickupCoords || !destinationCoords) {
      console.log('Coordinates missing:', { pickupCoords, destinationCoords });
      return Alert.alert('Error', 'Location data is missing. Please ensure permissions are granted and a destination is selected.');
    }
    try {
      console.log('Routing with key:', ORS_API_KEY.substring(0, 10) + '...');
      const res = await axios.get(
        `https://api.openrouteservice.org/v2/directions/driving-car?api_key=${ORS_API_KEY}&start=${pickupCoords.longitude},${pickupCoords.latitude}&end=${destinationCoords.longitude},${destinationCoords.latitude}`
      );
      console.log('API response status:', res.status, 'data summary:', { features: res.data.features?.length });
      if (!res.data.features || res.data.features.length === 0) {
        throw new Error('No route features found in the response.');
      }
      const geometry = res.data.features[0].geometry;
      if (!geometry || geometry.type !== 'LineString' || !geometry.coordinates) {
        throw new Error('Invalid route geometry in the response.');
      }
      // Map [longitude, latitude] to { latitude, longitude }
      const decoded = geometry.coordinates.map(([longitude, latitude]) => ({
        latitude,
        longitude,
      }));
      console.log('Mapped coordinates:', decoded); // Debug the transformed coordinates
      setRoute(decoded);
      mapRef.current.fitToCoordinates(decoded, { edgePadding: { top: 50, right: 50, bottom: 50, left: 50 } });
    } catch (err) {
      console.error('Route error:', err.response ? { status: err.response.status, data: err.response.data } : err.message);
      Alert.alert('Error', `Failed to get route: ${err.message || 'Unknown error'}`);
    }
  };

  // Start tracking
  const startTracking = async () => {
    if (!destinationCoords) {
      return Alert.alert('Error', 'Please select a destination first.');
    }
    await getRoute();
    setTracking(true);
    locationWatcher.current = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, timeInterval: 10000, distanceInterval: 10 },
      (loc) => {
        setCurrentLocation(loc.coords);
        if (route.length > 0 && distanceToPolyline(loc.coords, route)) {
          setDeviationCount(c => c + 1);
          if (deviationCount >= 3) { // Drastic change after 3 deviations
            setDeviated(true);
            Vibration.vibrate([500, 500, 500]);
            Alert.alert('SOS: Route Deviation', 'Drastic route change detected! Informing emergency contacts.');
            // TODO: Send SOS to server/contacts
          }
        } else {
          setDeviationCount(0);
        }
      }
    );
  };

  // Stop tracking (for cleanup)
  useEffect(() => () => locationWatcher.current?.remove(), []);

  return (
    <View style={styles.container}>
      <MapView ref={mapRef} style={styles.map} initialRegion={{ latitude: pickupCoords?.latitude || 0, longitude: pickupCoords?.longitude || 0, latitudeDelta: 0.1, longitudeDelta: 0.1 }}>
        {route.length > 0 && <Polyline coordinates={route} strokeColor="blue" strokeWidth={4} />}
        {currentLocation && <Marker coordinate={currentLocation} pinColor="green" title="You" />}
        {destinationCoords && <Marker coordinate={destinationCoords} pinColor="red" title="Destination" />}
      </MapView>
      <View style={styles.searchContainer}>
        <TextInput style={styles.input} placeholder="Pickup (Current Location)" value={pickup} editable={false} />
        <TextInput
          style={styles.input}
          placeholder="Destination"
          value={destination}
          onChangeText={(text) => {
            setDestination(text);
            searchPlaces(text);
          }}
        />
        <FlatList
          data={suggestions}
          keyExtractor={(item, index) => `${item.label}-${index}`} // Ensures unique keys
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.suggestionItem}
              onPress={() => {
                console.log('Selected coords:', item.coords); // Debug selected coordinates
                setDestination(item.label);
                setDestinationCoords({ latitude: item.coords[1], longitude: item.coords[0] }); // [lng, lat] -> {lat, lng}
                setSuggestions([]);
              }}
            >
              <Text>{item.label}</Text>
            </TouchableOpacity>
          )}
          style={styles.suggestionsList}
        />
        {!tracking && (
          <TouchableOpacity style={styles.button} onPress={startTracking}>
            <Text style={styles.buttonText}>Start Route</Text>
          </TouchableOpacity>
        )}
      </View>
      <Modal visible={deviated} transparent animationType="fade">
        <View style={styles.alertModal}>
          <Text style={styles.alertText}>SOS: Deviation Detected!</Text>
          <TouchableOpacity onPress={() => setDeviated(false)}>
            <Text style={styles.buttonText}>Dismiss</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </View>
  );
};

export default RouteTrackingScreen;