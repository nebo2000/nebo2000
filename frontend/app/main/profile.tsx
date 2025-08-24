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

export default function ProfileScreen() {
  const [userData, setUserData] = useState<UserData | null>(null);
  const [foodStats, setFoodStats] = useState({
    totalLogs: 0,
    totalCalories: 0,
    avgCaloriesPerDay: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    loadProfileData();
  }, []);

  const getAuthHeaders = async () => {
    const token = await AsyncStorage.getItem('auth_token');
    return {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    };
  };

  const loadProfileData = async () => {
    try {
      const authHeaders = await getAuthHeaders();
      
      // Load user data
      const userResponse = await axios.get(`${API_URL}/api/auth/me`, authHeaders);
      setUserData(userResponse.data);

      // Load food logs for stats
      const foodResponse = await axios.get(`${API_URL}/api/food/logs?limit=100`, authHeaders);
      const logs: FoodLog[] = foodResponse.data;
      
      // Calculate stats
      const totalCalories = logs.reduce((sum, log) => sum + log.calories, 0);
      const uniqueDays = new Set(logs.map(log => 
        new Date(log.timestamp).toDateString()
      )).size;
      
      setFoodStats({
        totalLogs: logs.length,
        totalCalories,
        avgCaloriesPerDay: uniqueDays > 0 ? Math.round(totalCalories / uniqueDays) : 0,
      });
    } catch (error: any) {
      console.error('Profile load error:', error);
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
    await loadProfileData();
  };

  const handleLogout = async () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            await AsyncStorage.removeItem('auth_token');
            router.replace('/');
          },
        },
      ]
    );
  };

  const menuItems = [
    {
      title: 'NutriFit',
      subtitle: 'Connect with gyms & nutritionists',
      icon: 'fitness',
      color: '#FF6B6B',
      onPress: () => Alert.alert('Coming Soon', 'NutriFit feature is under development!'),
    },
    {
      title: 'NutriMart',
      subtitle: 'Shop healthy foods & supplements',
      icon: 'storefront',
      color: '#4ECDC4',
      onPress: () => Alert.alert('Coming Soon', 'NutriMart is coming soon!'),
    },
    {
      title: 'NutriMe Plus',
      subtitle: 'Upgrade to premium features',
      icon: 'star',
      color: '#FFD93D',
      onPress: () => Alert.alert('Coming Soon', 'Premium subscription coming soon!'),
    },
    {
      title: 'Food History',
      subtitle: 'View all your logged meals',
      icon: 'restaurant',
      color: '#6BCF7F',
      onPress: () => Alert.alert('Feature Available', 'Check your dashboard for recent food logs!'),
    },
    {
      title: 'Settings',
      subtitle: 'App preferences & privacy',
      icon: 'settings',
      color: '#95A5A6',
      onPress: () => Alert.alert('Settings', 'Settings panel coming soon!'),
    },
  ];

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Loading profile...</Text>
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
        {/* Profile Header */}
        <View style={styles.profileHeader}>
          <View style={styles.avatarContainer}>
            <View style={styles.avatar}>
              <Ionicons name="person" size={48} color="#4CAF50" />
            </View>
            <View style={styles.onlineIndicator} />
          </View>
          
          <View style={styles.userInfo}>
            <Text style={styles.username}>{userData?.username}</Text>
            <Text style={styles.email}>{userData?.email}</Text>
          </View>

          <View style={styles.nutreditsCard}>
            <Ionicons name="star" size={24} color="#FFD700" />
            <Text style={styles.nutreditsValue}>{userData?.nutredits || 0}</Text>
            <Text style={styles.nutreditsLabel}>Nutredits</Text>
          </View>
        </View>

        {/* Stats Section */}
        <View style={styles.statsSection}>
          <Text style={styles.sectionTitle}>Your Journey</Text>
          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <Ionicons name="restaurant" size={24} color="#4CAF50" />
              <Text style={styles.statValue}>{foodStats.totalLogs}</Text>
              <Text style={styles.statLabel}>Meals Logged</Text>
            </View>
            
            <View style={styles.statCard}>
              <Ionicons name="flame" size={24} color="#FF6B6B" />
              <Text style={styles.statValue}>{foodStats.totalCalories.toLocaleString()}</Text>
              <Text style={styles.statLabel}>Total Calories</Text>
            </View>
            
            <View style={styles.statCard}>
              <Ionicons name="trending-up" size={24} color="#2196F3" />
              <Text style={styles.statValue}>{foodStats.avgCaloriesPerDay}</Text>
              <Text style={styles.statLabel}>Avg/Day</Text>
            </View>
          </View>
        </View>

        {/* Quick Actions */}
        <View style={styles.quickActionsSection}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.quickActionsGrid}>
            <TouchableOpacity
              style={styles.quickAction}
              onPress={() => router.push('/main/nutricam')}
            >
              <Ionicons name="camera" size={24} color="#4CAF50" />
              <Text style={styles.quickActionText}>Scan Food</Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={styles.quickAction}
              onPress={() => router.push('/main/nutribot')}
            >
              <Ionicons name="chatbubble-ellipses" size={24} color="#2196F3" />
              <Text style={styles.quickActionText}>Ask NutriBot</Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={styles.quickAction}
              onPress={() => router.push('/main/community')}
            >
              <Ionicons name="people" size={24} color="#FF9800" />
              <Text style={styles.quickActionText}>Community</Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={styles.quickAction}
              onPress={() => router.push('/main/index')}
            >
              <Ionicons name="home" size={24} color="#E91E63" />
              <Text style={styles.quickActionText}>Dashboard</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Menu Items */}
        <View style={styles.menuSection}>
          <Text style={styles.sectionTitle}>Explore NutriMe</Text>
          {menuItems.map((item, index) => (
            <TouchableOpacity
              key={index}
              style={styles.menuItem}
              onPress={item.onPress}
            >
              <View style={[styles.menuIcon, { backgroundColor: item.color }]}>
                <Ionicons name={item.icon as any} size={20} color="#fff" />
              </View>
              <View style={styles.menuContent}>
                <Text style={styles.menuTitle}>{item.title}</Text>
                <Text style={styles.menuSubtitle}>{item.subtitle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#666" />
            </TouchableOpacity>
          ))}
        </View>

        {/* Account Actions */}
        <View style={styles.accountSection}>
          <TouchableOpacity style={styles.accountAction}>
            <Ionicons name="help-circle" size={20} color="#666" />
            <Text style={styles.accountActionText}>Help & Support</Text>
          </TouchableOpacity>
          
          <TouchableOpacity style={styles.accountAction}>
            <Ionicons name="information-circle" size={20} color="#666" />
            <Text style={styles.accountActionText}>About NutriMe</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.accountAction, styles.logoutAction]}
            onPress={handleLogout}
          >
            <Ionicons name="log-out" size={20} color="#FF6B6B" />
            <Text style={[styles.accountActionText, styles.logoutText]}>Logout</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>NutriMe v1.0.0</Text>
          <Text style={styles.footerText}>Your Personal Nutrition Assistant</Text>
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
  profileHeader: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 24,
  },
  avatarContainer: {
    position: 'relative',
    marginBottom: 16,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#2a2a2a',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#4CAF50',
  },
  onlineIndicator: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#4CAF50',
    borderWidth: 2,
    borderColor: '#1a1a1a',
  },
  userInfo: {
    alignItems: 'center',
    marginBottom: 24,
  },
  username: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 4,
  },
  email: {
    fontSize: 16,
    color: '#888',
  },
  nutreditsCard: {
    backgroundColor: '#2a2a2a',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    minWidth: 120,
  },
  nutreditsValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFD700',
    marginTop: 4,
  },
  nutreditsLabel: {
    fontSize: 12,
    color: '#888',
    marginTop: 2,
  },
  statsSection: {
    paddingHorizontal: 24,
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 16,
  },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statCard: {
    backgroundColor: '#2a2a2a',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    flex: 1,
    marginHorizontal: 4,
  },
  statValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
    marginTop: 8,
  },
  statLabel: {
    fontSize: 12,
    color: '#888',
    marginTop: 4,
    textAlign: 'center',
  },
  quickActionsSection: {
    paddingHorizontal: 24,
    marginBottom: 32,
  },
  quickActionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  quickAction: {
    backgroundColor: '#2a2a2a',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    width: '48%',
    marginBottom: 12,
  },
  quickActionText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 8,
  },
  menuSection: {
    paddingHorizontal: 24,
    marginBottom: 32,
  },
  menuItem: {
    backgroundColor: '#2a2a2a',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  menuIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  menuContent: {
    flex: 1,
  },
  menuTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 2,
  },
  menuSubtitle: {
    fontSize: 14,
    color: '#888',
  },
  accountSection: {
    paddingHorizontal: 24,
    marginBottom: 32,
  },
  accountAction: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  accountActionText: {
    fontSize: 16,
    color: '#fff',
    marginLeft: 12,
  },
  logoutAction: {
    borderBottomWidth: 0,
  },
  logoutText: {
    color: '#FF6B6B',
  },
  footer: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  footerText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
});