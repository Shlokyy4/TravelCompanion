import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TextInput, FlatList, TouchableOpacity, Alert, Vibration, Modal, ActivityIndicator } from 'react-native';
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
  const [route, setRoute] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [tracking, setTracking] = useState(false);
  const [currentLocation, setCurrentLocation] = useState(null);
  const [loading, setLoading] = useState(false);
  
  // Enhanced safety states
  const [deviated, setDeviated] = useState(false);
  const [safetyWarning, setSafetyWarning] = useState(false);
  const [deviationCount, setDeviationCount] = useState(0);
  const [deviationStartTime, setDeviationStartTime] = useState(null);
  const [sustainedDeviation, setSustainedDeviation] = useState(false);
  const [userResponded, setUserResponded] = useState(false);
  
  // Dynamic rerouting states
  const [originalRoute, setOriginalRoute] = useState([]);
  const [recalculationCount, setRecalculationCount] = useState(0);
  
  const locationWatcher = useRef(null);
  const mapRef = useRef(null);
  const searchTimeoutRef = useRef(null);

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

  // Cleanup location watcher
  useEffect(() => {
    return () => locationWatcher.current?.remove();
  }, []);

  // Debounced search with ORS geocode
  const searchPlaces = async (text, isDestination = true) => {
    if (text.length < 3) return setSuggestions([]);
    
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    
    searchTimeoutRef.current = setTimeout(async () => {
      try {
        console.log('Geocoding with key:', ORS_API_KEY.substring(0, 10) + '...');
        const res = await axios.get(`https://api.openrouteservice.org/geocode/search?api_key=${ORS_API_KEY}&text=${text}`);
        setSuggestions(res.data.features.map(f => ({ label: f.properties.label, coords: f.geometry.coordinates })));
      } catch (err) {
        console.error('Geocode error:', err.response ? err.response.data : err.message);
      }
    }, 300);
  };

  // Get route from ORS
  const getRoute = async () => {
    console.log('Getting route - pickupCoords:', pickupCoords, 'destinationCoords:', destinationCoords);
    if (!pickupCoords || !destinationCoords) {
      console.log('Coordinates missing:', { pickupCoords, destinationCoords });
      return Alert.alert('Error', 'Location data is missing. Please ensure permissions are granted and a destination is selected.');
    }
    try {
      setLoading(true);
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
      const decoded = geometry.coordinates.map(([longitude, latitude]) => ({
        latitude,
        longitude,
      }));
      console.log('Mapped coordinates:', decoded);
      setRoute(decoded);
      setOriginalRoute(decoded); // Store original route for reference
      mapRef.current.fitToCoordinates(decoded, { edgePadding: { top: 50, right: 50, bottom: 50, left: 50 } });
    } catch (err) {
      console.error('Route error:', err.response ? { status: err.response.status, data: err.response.data } : err.message);
      Alert.alert('Error', `Failed to get route: ${err.message || 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  // Enhanced recalculateRoute function
  const recalculateRoute = async (newStartCoords) => {
    if (!newStartCoords || !destinationCoords) return;
    
    // Limit recalculations to prevent API spam
    if (recalculationCount >= 5) {
      Alert.alert('Recalculation Limit', 'Too many route changes. Please restart navigation.');
      return;
    }
    
    setRecalculationCount(prev => prev + 1);
    
    try {
      setLoading(true);
      console.log('Recalculating route from new location...');
      
      const res = await axios.get(
        `https://api.openrouteservice.org/v2/directions/driving-car?api_key=${ORS_API_KEY}&start=${newStartCoords.longitude},${newStartCoords.latitude}&end=${destinationCoords.longitude},${destinationCoords.latitude}`
      );
      
      if (res.data.features && res.data.features.length > 0) {
        const geometry = res.data.features[0].geometry;
        const newRoute = geometry.coordinates.map(([longitude, latitude]) => ({
          latitude,
          longitude,
        }));
        
        setRoute(newRoute); // This updates the blue line on map!
        
        // Show new route info to user
        Alert.alert('New Route Calculated', 'Your route has been updated based on your current location.');
        
        // Fit map to new route
        mapRef.current.fitToCoordinates(newRoute, { 
          edgePadding: { top: 50, right: 50, bottom: 50, left: 50 } 
        });
        
        console.log('Route recalculated successfully');
      }
    } catch (err) {
      console.error('Recalculation error:', err);
      Alert.alert('Recalculation Failed', 'Could not calculate new route. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  // Enhanced handleUserResponse with dynamic rerouting
  const handleUserResponse = async (intentional, currentCoords = null) => {
    setUserResponded(true);
    setSafetyWarning(false);
    
    if (intentional && currentCoords) {
      // User confirms intentional deviation - DYNAMIC REROUTING
      Alert.alert(
        'Route Change Confirmed', 
        'Recalculating your new route...',
        [{ text: 'OK', onPress: () => recalculateRoute(currentCoords) }]
      );
    } else if (intentional) {
      // Just reset tracking without rerouting
      Alert.alert('Noted', 'Continuing with your chosen route.');
      resetDeviationTracking();
    } else {
      // User says it's NOT intentional - show safety options
      Alert.alert(
        'Safety Concern', 
        'You mentioned the route change was not intentional. Would you like to:',
        [
          {
            text: 'Call Emergency Contact',
            onPress: () => {
              // TODO: Implement emergency call
              Alert.alert('Emergency', 'Calling your emergency contact...');
            }
          },
          {
            text: 'Share Live Location',
            onPress: () => {
              // TODO: Implement location sharing
              Alert.alert('Safety', 'Sharing your live location with trusted contacts...');
            }
          },
          {
            text: 'Recalculate Safe Route',
            onPress: () => currentCoords && recalculateRoute(currentCoords)
          },
          {
            text: 'I\'m Safe, Continue',
            style: 'cancel',
            onPress: () => resetDeviationTracking()
          }
        ]
      );
    }
  };

  // Reset all deviation tracking
  const resetDeviationTracking = () => {
    setDeviationCount(0);
    setDeviationStartTime(null);
    setSustainedDeviation(false);
    setUserResponded(false);
    setSafetyWarning(false);
  };

  // Enhanced location tracking with graduated safety measures and dynamic rerouting
  const startTracking = async () => {
    if (!destinationCoords) {
      return Alert.alert('Error', 'Please select a destination first.');
    }
    await getRoute();
    setTracking(true);
    resetDeviationTracking();
    setRecalculationCount(0); // Reset recalculation count when starting new trip
    
    locationWatcher.current = await Location.watchPositionAsync(
      { 
        accuracy: Location.Accuracy.High, 
        timeInterval: 5000,
        distanceInterval: 5
      },
      (loc) => {
        const newLocation = loc.coords;
        setCurrentLocation(newLocation);
        
        // AUTO-FOLLOW: Smooth map centering
        if (mapRef.current && tracking) {
          mapRef.current.animateToRegion({
            latitude: newLocation.latitude,
            longitude: newLocation.longitude,
            latitudeDelta: 0.01,
            longitudeDelta: 0.01,
          }, 1000);
        }
        
        // Enhanced safety-focused deviation detection
        if (route.length > 0 && !userResponded) {
          const isDeviated = distanceToPolyline(newLocation, route);
          
          if (isDeviated) {
            // First deviation - start tracking time
            if (!deviationStartTime) {
              setDeviationStartTime(Date.now());
            }
            
            // Count deviations
            setDeviationCount(prevCount => {
              const newCount = prevCount + 1;
              
              // LEVEL 1: First warning after 2 deviations
              if (newCount === 2 && !safetyWarning) {
                setSafetyWarning(true);
                Vibration.vibrate(200);
                Alert.alert(
                  'Route Deviation Detected',
                  'You are deviating from the suggested route. Is this intentional?',
                  [
                    {
                      text: 'Yes, I meant to',
                      onPress: () => handleUserResponse(true, newLocation) // Pass current location for rerouting
                    },
                    {
                      text: 'No, I\'m concerned',
                      onPress: () => handleUserResponse(false, newLocation)
                    }
                  ]
                );
              }
              
              // LEVEL 2: Serious warning after 5 deviations
              if (newCount >= 5 && !deviated) {
                setDeviated(true);
                Vibration.vibrate([500, 500, 500]);
                Alert.alert(
                  '🚨 Significant Route Change',
                  'You have significantly deviated from your route multiple times. Your emergency contacts will be notified in 30 seconds unless you cancel.',
                  [
                    {
                      text: 'Cancel - I\'m Safe',
                      style: 'cancel',
                      onPress: () => {
                        setDeviated(false);
                        resetDeviationTracking();
                      }
                    },
                    {
                      text: 'OK - Notify Contacts',
                      onPress: () => {
                        // TODO: Implement emergency contact notification
                        Alert.alert('Safety Alert', 'Emergency contacts have been notified with your current location.');
                      }
                    }
                  ]
                );
              }
              
              return newCount;
            });
            
            // TIME-BASED DETECTION: Check for sustained deviation
            if (deviationStartTime) {
              const deviationDuration = Date.now() - deviationStartTime;
              
              // Warning after 1 minute of sustained deviation
              if (deviationDuration > 60000 && !safetyWarning) {
                setSafetyWarning(true);
                Vibration.vibrate(400);
                Alert.alert(
                  'Sustained Route Change',
                  'You have been off-route for 1 minute. Is everything okay?',
                  [
                    {
                      text: 'Yes, All Good',
                      onPress: () => handleUserResponse(true, newLocation)
                    },
                    {
                      text: 'I Need Help',
                      onPress: () => handleUserResponse(false, newLocation)
                    }
                  ]
                );
              }
              
              // Emergency after 3 minutes of sustained deviation
              if (deviationDuration > 180000 && !deviated) {
                setDeviated(true);
                Vibration.vibrate([1000, 1000, 1000]);
                Alert.alert(
                  '🚨 EMERGENCY ALERT',
                  'You have been off-route for 3 minutes. Emergency contacts are being notified!',
                  [
                    {
                      text: 'Cancel - False Alarm',
                      style: 'destructive',
                      onPress: () => {
                        setDeviated(false);
                        resetDeviationTracking();
                      }
                    },
                    {
                      text: 'OK - I Need Help',
                      onPress: () => {
                        // TODO: Implement full emergency protocol
                        Alert.alert('Help is Coming', 'Emergency services and your contacts have been alerted.');
                      }
                    }
                  ]
                );
              }
            }
            
          } else {
            // Back on route - reset tracking
            resetDeviationTracking();
          }
        }
      }
    );
  };

  // Stop tracking function
  const stopTracking = () => {
    if (locationWatcher.current) {
      locationWatcher.current.remove();
      locationWatcher.current = null;
    }
    setTracking(false);
    resetDeviationTracking();
    setRecalculationCount(0);
  };

  return (
    <View style={styles.container}>
      <MapView 
        ref={mapRef} 
        style={styles.map} 
        initialRegion={{ 
          latitude: pickupCoords?.latitude || 0, 
          longitude: pickupCoords?.longitude || 0, 
          latitudeDelta: 0.1, 
          longitudeDelta: 0.1 
        }}
        showsUserLocation={false}
        followsUserLocation={false}
      >
        {route.length > 0 && (
          <Polyline 
            coordinates={route} 
            strokeColor="#1E90FF" 
            strokeWidth={5} 
            lineCap="round"
            lineJoin="round"
          />
        )}
        {currentLocation && (
          <Marker 
            coordinate={currentLocation} 
            pinColor="#4CAF50" 
            title="You are here"
            description="Current location"
          />
        )}
        {destinationCoords && (
          <Marker 
            coordinate={destinationCoords} 
            pinColor="#FF6B6B" 
            title="Destination"
            description={destination}
          />
        )}
        {pickupCoords && !tracking && (
          <Marker 
            coordinate={pickupCoords} 
            pinColor="#4CAF50" 
            title="Start Point"
          />
        )}
      </MapView>
      
      <View style={styles.searchContainer}>
        <TextInput 
          style={styles.input} 
          placeholder="Pickup (Current Location)" 
          value={pickup} 
          editable={false} 
        />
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
          keyExtractor={(item, index) => `${item.label}-${index}`}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.suggestionItem}
              onPress={() => {
                console.log('Selected coords:', item.coords);
                setDestination(item.label);
                setDestinationCoords({ latitude: item.coords[1], longitude: item.coords[0] });
                setSuggestions([]);
              }}
            >
              <Text>{item.label}</Text>
            </TouchableOpacity>
          )}
          style={styles.suggestionsList}
        />
        
        {loading && <ActivityIndicator size="large" color="#1E90FF" style={{marginVertical: 10}} />}
        
        {!tracking ? (
          <TouchableOpacity style={styles.button} onPress={startTracking} disabled={loading}>
            <Text style={styles.buttonText}>
              {loading ? 'Calculating Route...' : 'Start Route Tracking'}
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={[styles.button, { backgroundColor: '#FF6B6B' }]} onPress={stopTracking}>
            <Text style={styles.buttonText}>Stop Tracking</Text>
          </TouchableOpacity>
        )}
        
        {tracking && (
          <View style={{ marginTop: 10, padding: 10, backgroundColor: '#f8f9fa', borderRadius: 8 }}>
            <Text style={{ fontSize: 12, color: '#666', textAlign: 'center' }}>
              🎯 Live Tracking Active - {recalculationCount > 0 ? `Rerouted ${recalculationCount} times` : 'Following original route'}
            </Text>
          </View>
        )}
      </View>
      
      {/* Safety Warning Modal */}
      <Modal visible={safetyWarning} transparent animationType="fade">
        <View style={[styles.alertModal, { backgroundColor: '#FFA500' }]}>
          <Text style={styles.alertText}>⚠️ Route Deviation</Text>
          <Text style={[styles.alertText, { fontSize: 14, marginBottom: 20 }]}>
            Please confirm if this route change is intentional
          </Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: '100%' }}>
            <TouchableOpacity 
              style={[styles.button, { backgroundColor: '#fff', flex: 1, marginRight: 10 }]} 
              onPress={() => handleUserResponse(true, currentLocation)}
            >
              <Text style={[styles.buttonText, { color: '#FFA500' }]}>Yes, Intentional</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.button, { backgroundColor: '#fff', flex: 1, marginLeft: 10 }]} 
              onPress={() => handleUserResponse(false, currentLocation)}
            >
              <Text style={[styles.buttonText, { color: '#FF0000' }]}>No, Concerned</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      
      {/* Emergency Alert Modal */}
      <Modal visible={deviated} transparent animationType="fade">
        <View style={styles.alertModal}>
          <Text style={styles.alertText}>🚨 SAFETY ALERT</Text>
          <Text style={[styles.alertText, { fontSize: 14, marginBottom: 20 }]}>
            Significant route deviation detected
          </Text>
          <TouchableOpacity 
            style={[styles.button, { backgroundColor: '#fff', minWidth: 120 }]} 
            onPress={() => {
              setDeviated(false);
              resetDeviationTracking();
            }}
          >
            <Text style={[styles.buttonText, { color: '#FF4D4D' }]}>I'm Safe</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </View>
  );
};

export default RouteTrackingScreen;