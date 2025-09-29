// components/AIRecommendations.js
import React, { useState } from 'react';
import { View, Text, ScrollView, ActivityIndicator, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { TextInput, Button, Card, Paragraph } from 'react-native-paper';
import { OPENAI_API_KEY } from '../constants'; // ✅ Add your GPT API key here

const AIRecommendations = () => {
  const [budget, setBudget] = useState('');
  const [days, setDays] = useState('');
  const [people, setPeople] = useState('');
  const [transport, setTransport] = useState('');
  const [location, setLocation] = useState('');
  const [recommendations, setRecommendations] = useState([]);
  const [selectedItinerary, setSelectedItinerary] = useState(null);
  const [loading, setLoading] = useState(false);

  // Robust JSON parsing with fallback
  const safeParseJSON = (text) => {
    try {
      const match = text.match(/\[.*\]/s); // Extract JSON array
      if (match) {
        const cleaned = match[0].replace(/'/g, '"'); // Replace single quotes
        return JSON.parse(cleaned);
      }
      return [];
    } catch (err) {
      console.error('JSON parse error:', err, text);
      return [];
    }
  };

  // Generate recommendations
  const generateRecommendations = async () => {
    if (!budget || !days || !people || !transport) {
      return Alert.alert('Error', 'Please fill in all required fields.');
    }

    setLoading(true);
    setRecommendations([]);
    setSelectedItinerary(null);

    const prompt = `
You are a travel AI assistant. Suggest 3-5 places to visit.
Output format: JSON array [{"place":"Place Name","description":"Short description suitable for budget, group size, transport"}].
Trip details:
- Budget: ${budget}
- Days: ${days}
- People: ${people}
- Transport: ${transport}
- Location: ${location || 'Anywhere'}
`;

    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'gpt-3.5-turbo',
          messages: [
            { role: 'system', content: 'You are a travel AI assistant.' },
            { role: 'user', content: prompt },
          ],
          temperature: 0.7,
          max_tokens: 500,
        }),
      });

      const data = await response.json();
      const generatedText = data?.choices?.[0]?.message?.content || '';
      const parsed = safeParseJSON(generatedText);

      if (!parsed.length) {
        console.warn('GPT returned invalid JSON. Using fallback suggestions.');
        return setRecommendations([
          { place: 'Eiffel Tower', description: 'Iconic landmark, suitable for sightseeing within budget.' },
          { place: 'Louvre Museum', description: 'World-famous art museum, good for cultural experience.' },
          { place: 'Montmartre', description: 'Charming neighborhood, easy to explore on foot.' },
        ]);
      }

      setRecommendations(parsed);
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  };

  // Generate itinerary for selected place
  const generateItinerary = async (place) => {
    setLoading(true);
    setSelectedItinerary(null);

    const prompt = `
Create a day-by-day itinerary for visiting ${place}.
Include transport, activities, estimated costs, and safety tips for solo travelers.
Trip details:
- Budget: ${budget}
- Days: ${days}
- People: ${people}
- Transport: ${transport}
- Location: ${location || 'Anywhere'}
Format: Plain text.
`;

    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'gpt-3.5-turbo',
          messages: [
            { role: 'system', content: 'You are a travel AI assistant.' },
            { role: 'user', content: prompt },
          ],
          temperature: 0.7,
          max_tokens: 1000,
        }),
      });

      const data = await response.json();
      const text = data?.choices?.[0]?.message?.content || '';
      setSelectedItinerary({ place, details: text.trim() });
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>Travel Recommendations</Text>

      <TextInput label="Budget (e.g., ₹5000)" value={budget} onChangeText={setBudget} style={styles.input} />
      <TextInput label="Days (e.g., 5)" value={days} onChangeText={setDays} style={styles.input} keyboardType="numeric" />
      <TextInput label="Number of People" value={people} onChangeText={setPeople} style={styles.input} keyboardType="numeric" />
      <TextInput label="Mode of Transport" value={transport} onChangeText={setTransport} style={styles.input} />
      <TextInput label="Desired Location (optional)" value={location} onChangeText={setLocation} style={styles.input} />

      <Button mode="contained" onPress={generateRecommendations} disabled={loading} style={styles.button}>
        Get Recommendations
      </Button>

      {loading && <ActivityIndicator size="large" color="#1E90FF" style={{ marginVertical: 16 }} />}

      {recommendations.length > 0 && (
        <View style={styles.results}>
          <Text style={styles.subtitle}>Suggested Places:</Text>
          {recommendations.map((rec, index) => (
            <TouchableOpacity key={index} onPress={() => generateItinerary(rec.place)}>
              <Card style={styles.card}>
                <Card.Title title={rec.place} />
                <Card.Content>
                  <Paragraph>{rec.description}</Paragraph>
                </Card.Content>
              </Card>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {selectedItinerary && (
        <View style={styles.itinerary}>
          <Text style={styles.subtitle}>Itinerary for {selectedItinerary.place}:</Text>
          <Text>{selectedItinerary.details}</Text>
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#fff' },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 16 },
  input: { marginBottom: 12, backgroundColor: '#f2f2f2' },
  button: { marginVertical: 12 },
  subtitle: { fontSize: 18, fontWeight: 'bold', marginVertical: 8 },
  card: { marginBottom: 12 },
  results: { marginTop: 16 },
  itinerary: { marginTop: 16, padding: 12, borderWidth: 1, borderColor: '#ddd', borderRadius: 10 },
});

export default AIRecommendations;
