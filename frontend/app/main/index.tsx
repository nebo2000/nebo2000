import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import Constants from 'expo-constants';
import { router } from 'expo-router';

const API_URL = Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;

interface UserData {
  id: string;
  email: string;
  username: string;
  nutredits: number;
  profile: any;
}

interface FoodLog {
  id: string;
  food_name: string;
  calories: number;
  meal_type: string;
  timestamp: string;
}

export default function DashboardScreen() {
  const [userData, setUserData] = useState<UserData | null>(null);
  const [recentFoods, setRecentFoods] = useState<FoodLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    loadDashboardData();
  }, []);

  const getAuthHeaders = async () => {
    const token = await AsyncStorage.getItem('auth_token');
    return {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    };
  };

  const loadDashboardData = async () => {
    try {
      const authHeaders = await getAuthHeaders();
      
      // Load user data
      const userResponse = await axios.get(`${API_URL}/api/auth/me`, authHeaders);
      setUserData(userResponse.data);

      // Load recent food logs
      const foodResponse = await axios.get(`${API_URL}/api/food/logs?limit=5`, authHeaders);
      setRecentFoods(foodResponse.data);
    } catch (error: any) {
      console.error('Dashboard load error:', error);
      if (error.response?.status === 401) {
        await AsyncStorage.removeItem('auth_token');
        router.replace('/');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadDashboardData();
  };

  const earnNutredits = async (action: string) => {
    try {
      const authHeaders = await getAuthHeaders();
      await axios.post(`${API_URL}/api/nutredits/earn`, { action }, authHeaders);
      await loadDashboardData(); // Refresh data
      Alert.alert('Nutredits Earned!', `You earned credits for ${action}!`);
    } catch (error) {
      console.error('Earn nutredits error:', error);
    }
  };

  const getTodayCalories = () => {
    const today = new Date().toDateString();
    return recentFoods
      .filter(food => new Date(food.timestamp).toDateString() === today)
      .reduce((total, food) => total + food.calories, 0);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Loading...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />
      <ScrollView
        style={styles.scrollView}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Hello, {userData?.username}!</Text>
            <Text style={styles.subGreeting}>Ready to fuel your day?</Text>
          </View>
          <View style={styles.nutreditsContainer}>
            <Ionicons name="star" size={20} color="#FFD700" />
            <Text style={styles.nutreditsText}>{userData?.nutredits || 0}</Text>
          </View>
        </View>

        {/* Today's Summary */}
        <View style={styles.summaryCard}>
          <Text style={styles.cardTitle}>Today's Summary</Text>
          <View style={styles.summaryGrid}>
            <View style={styles.summaryItem}>
              <Ionicons name="flame" size={24} color="#FF6B6B" />
              <Text style={styles.summaryValue}>{getTodayCalories()}</Text>
              <Text style={styles.summaryLabel}>Calories</Text>
            </View>
            <View style={styles.summaryItem}>
              <Ionicons name="restaurant" size={24} color="#4CAF50" />
              <Text style={styles.summaryValue}>{recentFoods.length}</Text>
              <Text style={styles.summaryLabel}>Meals Logged</Text>
            </View>
            <View style={styles.summaryItem}>
              <Ionicons name="trophy" size={24} color="#FFD700" />
              <Text style={styles.summaryValue}>5</Text>
              <Text style={styles.summaryLabel}>Streak Days</Text>
            </View>
          </View>
        </View>

        {/* Quick Actions */}
        <View style={styles.actionsCard}>
          <Text style={styles.cardTitle}>Quick Actions</Text>
          <View style={styles.actionsGrid}>
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => router.push('/main/nutricam')}
            >
              <Ionicons name="camera" size={32} color="#4CAF50" />
              <Text style={styles.actionText}>Scan Food</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => router.push('/main/nutribot')}
            >
              <Ionicons name="chatbubble-ellipses" size={32} color="#2196F3" />
              <Text style={styles.actionText}>Ask NutriBot</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => earnNutredits('daily_checkin')}
            >
              <Ionicons name="checkmark-circle" size={32} color="#FF9800" />
              <Text style={styles.actionText}>Daily Check-in</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => earnNutredits('workout_log')}
            >
              <Ionicons name="fitness" size={32} color="#E91E63" />
              <Text style={styles.actionText}>Log Workout</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Recent Food Logs */}
        <View style={styles.recentCard}>
          <Text style={styles.cardTitle}>Recent Food Logs</Text>
          {recentFoods.length > 0 ? (
            recentFoods.map((food) => (
              <View key={food.id} style={styles.foodItem}>
                <View style={styles.foodInfo}>
                  <Text style={styles.foodName}>{food.food_name}</Text>
                  <Text style={styles.foodDetails}>
                    {food.calories} cal • {food.meal_type}
                  </Text>
                </View>
                <Text style={styles.foodTime}>
                  {new Date(food.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </Text>
              </View>
            ))
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="restaurant-outline" size={48} color="#666" />
              <Text style={styles.emptyText}>No food logs yet</Text>
              <Text style={styles.emptySubtext}>Start by scanning your first meal!</Text>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a1a',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#fff',
    fontSize: 18,
  },
  scrollView: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 20,
  },
  greeting: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
  subGreeting: {
    fontSize: 16,
    color: '#888',
    marginTop: 4,
  },
  nutreditsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2a2a2a',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  nutreditsText: {
    color: '#FFD700',
    fontWeight: 'bold',
    marginLeft: 4,
  },
  summaryCard: {
    backgroundColor: '#2a2a2a',
    marginHorizontal: 24,
    marginBottom: 16,
    borderRadius: 16,
    padding: 20,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 16,
  },
  summaryGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  summaryItem: {
    alignItems: 'center',
  },
  summaryValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginTop: 8,
  },
  summaryLabel: {
    fontSize: 12,
    color: '#888',
    marginTop: 4,
  },
  actionsCard: {
    backgroundColor: '#2a2a2a',
    marginHorizontal: 24,
    marginBottom: 16,
    borderRadius: 16,
    padding: 20,
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  actionButton: {
    width: '48%',
    backgroundColor: '#333',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginBottom: 12,
  },
  actionText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 8,
    textAlign: 'center',
  },
  recentCard: {
    backgroundColor: '#2a2a2a',
    marginHorizontal: 24,
    marginBottom: 24,
    borderRadius: 16,
    padding: 20,
  },
  foodItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  foodInfo: {
    flex: 1,
  },
  foodName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  foodDetails: {
    fontSize: 14,
    color: '#888',
    marginTop: 2,
  },
  foodTime: {
    fontSize: 14,
    color: '#4CAF50',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  emptyText: {
    fontSize: 18,
    color: '#888',
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
  },
});