import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
} from "react-native";
import axios from "axios";
import { GEMINI_API_KEY } from "../constants";

const AIRecommendations = () => {
  const [budget, setBudget] = useState("");
  const [people, setPeople] = useState("");
  const [days, setDays] = useState("");
  const [transport, setTransport] = useState("");
  const [destination, setDestination] = useState("");
  const [recommendation, setRecommendation] = useState("");
  const [loading, setLoading] = useState(false);
  const [modelName, setModelName] = useState(null);

  // 🔹 Step 1: Fetch available models once
  const listGeminiModels = async () => {
    try {
      const response = await axios.get(
        "https://generativelanguage.googleapis.com/v1/models?key=" + GEMINI_API_KEY
      );

      if (response.data?.models?.length) {
        // Prefer Flash (faster) else Pro
        const preferred =
          response.data.models.find((m) => m.name.includes("flash")) ||
          response.data.models.find((m) => m.name.includes("pro")) ||
          response.data.models[0];

        setModelName(preferred.name);
        console.log("✅ Using Gemini Model:", preferred.name);
      } else {
        Alert.alert("Error", "No Gemini models available for this API key.");
      }
    } catch (error) {
      console.error("Gemini ListModels Error:", error.response?.data || error.message);
      Alert.alert("Error", "Failed to fetch Gemini models. Check your API key.");
    }
  };

  useEffect(() => {
    listGeminiModels();
  }, []);

  // 🔹 Step 2: Call Gemini API with selected model
  const getGeminiRecommendations = async (prompt) => {
    if (!modelName) {
      return "No valid Gemini model selected.";
    }

    try {
      const response = await axios.post(
        `https://generativelanguage.googleapis.com/v1/${modelName}:generateContent?key=${GEMINI_API_KEY}`,
        {
          contents: [
            {
              parts: [{ text: prompt }],
            },
          ],
        },
        {
          headers: { "Content-Type": "application/json" },
        }
      );

      return (
        response.data.candidates[0]?.content?.parts[0]?.text ||
        "No recommendations found."
      );
    } catch (error) {
      console.error("Gemini API Error:", error.response?.data || error.message);
      return "Error: Could not fetch recommendations.";
    }
  };

  // 🔹 Step 3: Handle user request
  const handleRecommendation = async () => {
    if (!budget || !people || !days || !transport) {
      Alert.alert("Missing Info", "Please fill in budget, people, days, and transport.");
      return;
    }

    const prompt = `Plan a travel itinerary with:
    - Budget: ${budget}
    - People: ${people}
    - Days: ${days}
    - Transport: ${transport}
    - Destination: ${destination || "Suggest good options"}
    
    Please format the answer clearly with sections for:
    1. Destination
    2. Day-by-day Itinerary
    3. Transport & Accommodation Suggestions
    4. Estimated Cost Breakdown`;

    setLoading(true);
    const result = await getGeminiRecommendations(prompt);
    setRecommendation(result);
    setLoading(false);
  };

  return (
    <ScrollView style={{ flex: 1, padding: 20, backgroundColor: "#fff" }}>
      <Text style={{ fontSize: 22, fontWeight: "bold", marginBottom: 15 }}>
        AI Travel Recommendations
      </Text>

      <TextInput
        placeholder="Budget"
        value={budget}
        onChangeText={setBudget}
        keyboardType="numeric"
        style={{
          borderWidth: 1,
          padding: 10,
          marginBottom: 10,
          borderRadius: 8,
        }}
      />

      <TextInput
        placeholder="Number of People"
        value={people}
        onChangeText={setPeople}
        keyboardType="numeric"
        style={{
          borderWidth: 1,
          padding: 10,
          marginBottom: 10,
          borderRadius: 8,
        }}
      />

      <TextInput
        placeholder="Number of Days"
        value={days}
        onChangeText={setDays}
        keyboardType="numeric"
        style={{
          borderWidth: 1,
          padding: 10,
          marginBottom: 10,
          borderRadius: 8,
        }}
      />

      <TextInput
        placeholder="Mode of Transport (car, bus, train, flight)"
        value={transport}
        onChangeText={setTransport}
        style={{
          borderWidth: 1,
          padding: 10,
          marginBottom: 10,
          borderRadius: 8,
        }}
      />

      <TextInput
        placeholder="Destination (Optional)"
        value={destination}
        onChangeText={setDestination}
        style={{
          borderWidth: 1,
          padding: 10,
          marginBottom: 20,
          borderRadius: 8,
        }}
      />

      <TouchableOpacity
        style={{
          backgroundColor: "#1E90FF",
          padding: 14,
          borderRadius: 10,
          alignItems: "center",
          marginBottom: 20,
        }}
        onPress={handleRecommendation}
        disabled={loading || !modelName}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={{ color: "#fff", fontWeight: "bold", fontSize: 16 }}>
            {modelName ? "Get Recommendations" : "Loading Model..."}
          </Text>
        )}
      </TouchableOpacity>

      {recommendation ? (
        <View style={{ marginTop: 20 }}>
          <Text
            style={{ fontSize: 18, fontWeight: "bold", marginBottom: 10 }}
          >
            Recommended Itinerary:
          </Text>
          <Text style={{ fontSize: 16, lineHeight: 22 }}>{recommendation}</Text>
        </View>
      ) : null}
    </ScrollView>
  );
};

export default AIRecommendations;
