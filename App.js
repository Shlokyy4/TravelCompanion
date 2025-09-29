import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import RouteTrackingScreen from './screens/RTScreen';
import AIRecommendations from './components/AIRecommendations';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

const Tab = createBottomTabNavigator();

export default function App() {
  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Tab.Navigator
          screenOptions={({ route }) => ({
            tabBarIcon: ({ color, size }) => {
              let iconName;
              if (route.name === 'Map') {
                iconName = 'map-outline';
              } else if (route.name === 'AI') {
                iconName = 'bulb-outline';
              }
              return <Ionicons name={iconName} size={size} color={color} />;
            },
            tabBarActiveTintColor: '#007AFF',
            tabBarInactiveTintColor: 'gray',
          })}
        >
          <Tab.Screen name="Map" component={RouteTrackingScreen} />
          <Tab.Screen name="AI" component={AIRecommendations} />
        </Tab.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
