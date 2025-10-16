// components/AIRecommendations.js
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  FlatList,
  Animated
} from "react-native";
import axios from "axios";
import { GEMINI_API_KEY } from "../constants";
import { Ionicons } from '@expo/vector-icons';
import styles from "../styles/AIStyles";

const AIRecommendations = () => {
  const [budget, setBudget] = useState("");
  const [people, setPeople] = useState("");
  const [days, setDays] = useState("");
  const [transport, setTransport] = useState("");
  const [destination, setDestination] = useState("");
  
  const [recommendations, setRecommendations] = useState([]);
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [itinerary, setItinerary] = useState("");
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(1);
  const [modelName, setModelName] = useState(null);
  const [fadeAnim] = useState(new Animated.Value(0));

  useEffect(() => {
    listGeminiModels();
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 1000,
      useNativeDriver: true,
    }).start();
  }, []);

  const listGeminiModels = async () => {
    try {
      const response = await axios.get(
        "https://generativelanguage.googleapis.com/v1/models?key=" + GEMINI_API_KEY
      );
      if (response.data?.models?.length) {
        const preferred = response.data.models.find((m) => m.name.includes("flash")) || response.data.models[0];
        setModelName(preferred.name);
      }
    } catch (error) {
      Alert.alert("Error", "Failed to fetch Gemini models.");
    }
  };

  // STEP 1: Get location recommendations
  const getLocationRecommendations = async () => {
    if (!budget || !people || !days || !transport) {
      Alert.alert("Missing Info", "Please fill all required fields.");
      return;
    }

    setLoading(true);
    setRecommendations([]);
    setSelectedPlace(null);
    setItinerary("");

    const prompt = `As a travel expert, suggest 3-5 specific travel destinations that match these criteria:
    - Budget: ${budget} (total for ${people} person(s))
    - Trip Duration: ${days} days
    - Group Size: ${people} person(s)
    - Transport Mode: ${transport}
    ${destination ? `- Preferred Location/Region: ${destination}` : "- Location: Anywhere suitable"}
    
    For each destination, provide:
    1. Place Name
    2. Brief description (2-3 sentences) including why it's suitable for the budget and transport mode
    3. Estimated cost range for the trip
    
    Format the response as a JSON array:
    [
      {
        "place": "Destination Name",
        "description": "Brief description here...",
        "costRange": "₹X - ₹Y"
      }
    ]`;

    try {
      const response = await axios.post(
        `https://generativelanguage.googleapis.com/v1/${modelName}:generateContent?key=${GEMINI_API_KEY}`,
        {
          contents: [{ parts: [{ text: prompt }] }],
        },
        {
          headers: { "Content-Type": "application/json" },
        }
      );

      const resultText = response.data.candidates[0]?.content?.parts[0]?.text;
      
      let cleanedText = resultText.replace(/```json|```/g, '').trim();
      cleanedText = cleanedText.replace(/\*\*/g, '').replace(/\*/g, '');
      
      try {
        const parsedRecommendations = JSON.parse(cleanedText);
        setRecommendations(parsedRecommendations);
        setStep(2);
      } catch (parseError) {
        const jsonMatch = cleanedText.match(/\[.*\]/s);
        if (jsonMatch) {
          const parsedRecommendations = JSON.parse(jsonMatch[0]);
          setRecommendations(parsedRecommendations);
          setStep(2);
        } else {
          throw new Error("Could not parse AI response");
        }
      }
    } catch (error) {
      Alert.alert("Error", "Failed to get recommendations. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // STEP 2: Generate detailed itinerary for selected place
  const generateItineraryForPlace = async (place) => {
    setLoading(true);
    setSelectedPlace(place);
    setItinerary("");

    const prompt = `Create a detailed itinerary for ${place.place} with:
    - Budget: ${budget}
    - Travelers: ${people} person(s)
    - Duration: ${days} days
    - Transport: ${transport}
    
    Provide day-by-day activities, costs, and safety tips. Keep it simple and clear.`;

    try {
      const response = await axios.post(
        `https://generativelanguage.googleapis.com/v1/${modelName}:generateContent?key=${GEMINI_API_KEY}`,
        {
          contents: [{ parts: [{ text: prompt }] }],
        },
        {
          headers: { "Content-Type": "application/json" },
        }
      );

      const itineraryText = response.data.candidates[0]?.content?.parts[0]?.text;
      
      if (itineraryText && itineraryText.trim().length > 0) {
        const cleanItinerary = itineraryText
          .replace(/```/g, '')
          .replace(/\*\*/g, '')
          .replace(/\*/g, '')
          .trim();
        
        setItinerary(cleanItinerary);
      } else {
        throw new Error("Empty itinerary response");
      }
    } catch (error) {
      console.error("Itinerary error:", error);
      Alert.alert("Error", "Failed to generate itinerary. Please try again.");
      setItinerary("Sorry, I couldn't generate an itinerary for this destination. Please try another one.");
    } finally {
      setLoading(false);
    }
  };

  // Reset to step 1
  const goBackToRecommendations = () => {
    setStep(1);
    setItinerary("");
    setSelectedPlace(null);
  };

  return (
    <Animated.View style={[styles.container, { opacity: fadeAnim }]}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        
        {/* Header */}
        <View style={styles.header}>
          <Ionicons name="compass" size={32} color="#1E90FF" />
          <Text style={styles.title}>AI Travel Planner</Text>
          <Text style={styles.subtitle}>Your personalized travel assistant</Text>
        </View>

        {/* Input Section */}
        <View style={styles.inputSection}>
          <Text style={styles.sectionLabel}>Trip Details</Text>
          
          <View style={styles.inputRow}>
            <View style={styles.inputContainer}>
              <Ionicons name="wallet" size={20} color="#666" style={styles.inputIcon} />
              <TextInput
                placeholder="Budget (₹)"
                value={budget}
                onChangeText={setBudget}
                style={styles.input}
                keyboardType="numeric"
                placeholderTextColor="#999"
              />
            </View>
            
            <View style={styles.inputContainer}>
              <Ionicons name="people" size={20} color="#666" style={styles.inputIcon} />
              <TextInput
                placeholder="People"
                value={people}
                onChangeText={setPeople}
                style={styles.input}
                keyboardType="numeric"
                placeholderTextColor="#999"
              />
            </View>
          </View>

          <View style={styles.inputRow}>
            <View style={styles.inputContainer}>
              <Ionicons name="calendar" size={20} color="#666" style={styles.inputIcon} />
              <TextInput
                placeholder="Days"
                value={days}
                onChangeText={setDays}
                style={styles.input}
                keyboardType="numeric"
                placeholderTextColor="#999"
              />
            </View>
            
            <View style={styles.inputContainer}>
              <Ionicons name="car" size={20} color="#666" style={styles.inputIcon} />
              <TextInput
                placeholder="Transport"
                value={transport}
                onChangeText={setTransport}
                style={styles.input}
                placeholderTextColor="#999"
              />
            </View>
          </View>

          <View style={styles.inputContainer}>
            <Ionicons name="location" size={20} color="#666" style={styles.inputIcon} />
            <TextInput
              placeholder="Preferred Region (Optional)"
              value={destination}
              onChangeText={setDestination}
              style={styles.input}
              placeholderTextColor="#999"
            />
          </View>
        </View>

        {/* Action Button */}
        {step === 1 && (
          <TouchableOpacity
            style={[styles.primaryButton, loading && styles.buttonDisabled]}
            onPress={getLocationRecommendations}
            disabled={loading || !modelName}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <View style={styles.buttonContent}>
                <Ionicons name="search" size={20} color="#fff" />
                <Text style={styles.buttonText}>
                  {modelName ? "Discover Destinations" : "Loading..."}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        )}

        {/* Recommendations */}
        {step === 2 && recommendations.length > 0 && (
          <View style={styles.recommendationsSection}>
            <Text style={styles.sectionTitle}>✨ Recommended Destinations</Text>
            <Text style={styles.sectionSubtitle}>Choose your next adventure</Text>
            
            {recommendations.map((rec, index) => (
              <TouchableOpacity
                key={index}
                style={[
                  styles.placeCard,
                  selectedPlace?.place === rec.place && styles.selectedCard
                ]}
                onPress={() => generateItineraryForPlace(rec)}
                disabled={loading}
              >
                <View style={styles.cardHeader}>
                  <Text style={styles.placeName}>{rec.place}</Text>
                  <Text style={styles.costRange}>{rec.costRange}</Text>
                </View>
                <Text style={styles.placeDescription}>{rec.description}</Text>
                {loading && selectedPlace?.place === rec.place && (
                  <ActivityIndicator size="small" color="#1E90FF" style={styles.cardLoader} />
                )}
              </TouchableOpacity>
            ))}
            
            <TouchableOpacity style={styles.secondaryButton} onPress={goBackToRecommendations}>
              <Ionicons name="arrow-back" size={16} color="#fff" />
              <Text style={styles.secondaryButtonText}>Back to Search</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Itinerary */}
        {itinerary && (
          <View style={styles.itinerarySection}>
            <View style={styles.itineraryHeader}>
              <Text style={styles.sectionTitle}>📅 Itinerary for {selectedPlace?.place}</Text>
              <View style={styles.budgetBadge}>
                <Text style={styles.budgetText}>Budget: {budget}</Text>
              </View>
            </View>
            
            <View style={styles.itineraryCard}>
              <ScrollView 
                style={styles.itineraryScroll}
                contentContainerStyle={styles.itineraryContent}
                showsVerticalScrollIndicator={true}
                nestedScrollEnabled={true}
              >
                <Text style={styles.rawItineraryText}>
                  {itinerary}
                </Text>
              </ScrollView>
            </View>
            
            <TouchableOpacity style={styles.secondaryButton} onPress={goBackToRecommendations}>
              <Ionicons name="compass" size={16} color="#fff" />
              <Text style={styles.secondaryButtonText}>Explore More Destinations</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Loading Overlay */}
        {loading && (
          <View style={styles.loadingOverlay}>
            <View style={styles.loadingContent}>
              <ActivityIndicator size="large" color="#1E90FF" />
              <Text style={styles.loadingText}>
                {selectedPlace ? `Planning ${selectedPlace.place}...` : "Finding amazing destinations..."}
              </Text>
            </View>
          </View>
        )}
      </ScrollView>
    </Animated.View>
  );
};

export default AIRecommendations;