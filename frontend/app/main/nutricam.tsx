import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ScrollView,
  TextInput,
  Modal,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { Camera, CameraType, CameraView } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import Constants from 'expo-constants';

const API_URL = Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;

interface NutritionData {
  name: string;
  calories: number;
  nutrients: {
    protein: string;
    carbs: string;
    fat: string;
    fiber: string;
    sugar: string;
  };
}

export default function NutriCamScreen() {
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [showCamera, setShowCamera] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [nutritionData, setNutritionData] = useState<NutritionData | null>(null);
  const [showNutritionModal, setShowNutritionModal] = useState(false);
  const [selectedMealType, setSelectedMealType] = useState('breakfast');
  const [loading, setLoading] = useState(false);
  const cameraRef = useRef<CameraView>(null);

  const requestCameraPermission = async () => {
    const { status } = await Camera.requestCameraPermissionsAsync();
    setHasPermission(status === 'granted');
    if (status === 'granted') {
      setShowCamera(true);
    } else {
      Alert.alert('Permission needed', 'Camera permission is required to scan food.');
    }
  };

  const takePicture = async () => {
    if (cameraRef.current) {
      try {
        const photo = await cameraRef.current.takePictureAsync({
          quality: 0.8,
          base64: true,
        });
        
        if (photo?.base64) {
          setCapturedImage(`data:image/jpeg;base64,${photo.base64}`);
          setShowCamera(false);
          await analyzeFoodImage(`data:image/jpeg;base64,${photo.base64}`);
        }
      } catch (error) {
        console.error('Take picture error:', error);
        Alert.alert('Error', 'Failed to take picture. Please try again.');
      }
    }
  };

  const pickImageFromGallery = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Gallery permission is required to select images.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
      base64: true,
    });

    if (!result.canceled && result.assets[0]?.base64) {
      const imageUri = `data:image/jpeg;base64,${result.assets[0].base64}`;
      setCapturedImage(imageUri);
      await analyzeFoodImage(imageUri);
    }
  };

  const analyzeFoodImage = async (imageBase64: string) => {
    setLoading(true);
    try {
      // Mock food analysis - In real app, this would call Google Vision API + Spoonacular
      await new Promise(resolve => setTimeout(resolve, 2000)); // Simulate API delay
      
      const mockFoods = [
        {
          name: 'Grilled Chicken Breast',
          calories: 231,
          nutrients: {
            protein: '43.5g',
            carbs: '0g',
            fat: '5g',
            fiber: '0g',
            sugar: '0g',
          },
        },
        {
          name: 'Caesar Salad',
          calories: 470,
          nutrients: {
            protein: '37g',
            carbs: '7g',
            fat: '40g',
            fiber: '4g',
            sugar: '4g',
          },
        },
        {
          name: 'Banana',
          calories: 105,
          nutrients: {
            protein: '1.3g',
            carbs: '27g',
            fat: '0.4g',
            fiber: '3.1g',
            sugar: '14g',
          },
        },
      ];

      const randomFood = mockFoods[Math.floor(Math.random() * mockFoods.length)];
      setNutritionData(randomFood);
      setShowNutritionModal(true);
    } catch (error) {
      console.error('Food analysis error:', error);
      Alert.alert('Error', 'Failed to analyze food. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const logFood = async () => {
    if (!nutritionData) return;

    try {
      const authHeaders = await getAuthHeaders();
      await axios.post(
        `${API_URL}/api/food/log`,
        {
          food_name: nutritionData.name,
          calories: nutritionData.calories,
          nutrients: nutritionData.nutrients,
          image_base64: capturedImage,
          meal_type: selectedMealType,
        },
        authHeaders
      );

      Alert.alert(
        'Food Logged!',
        `${nutritionData.name} has been added to your ${selectedMealType} log. You earned 5 Nutredits!`,
        [{ text: 'OK', onPress: () => resetScanner() }]
      );
    } catch (error) {
      console.error('Log food error:', error);
      Alert.alert('Error', 'Failed to log food. Please try again.');
    }
  };

  const getAuthHeaders = async () => {
    const token = await AsyncStorage.getItem('auth_token');
    return {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    };
  };

  const resetScanner = () => {
    setCapturedImage(null);
    setNutritionData(null);
    setShowNutritionModal(false);
    setSelectedMealType('breakfast');
  };

  const mealTypes = [
    { key: 'breakfast', label: 'Breakfast', icon: 'sunny' },
    { key: 'lunch', label: 'Lunch', icon: 'partly-sunny' },
    { key: 'dinner', label: 'Dinner', icon: 'moon' },
    { key: 'snack', label: 'Snack', icon: 'fast-food' },
  ];

  if (showCamera) {
    return (
      <View style={styles.cameraContainer}>
        <CameraView
          ref={cameraRef}
          style={styles.camera}
          facing={CameraType.back}
        >
          <View style={styles.cameraOverlay}>
            <View style={styles.cameraHeader}>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setShowCamera(false)}
              >
                <Ionicons name="close" size={24} color="#fff" />
              </TouchableOpacity>
              <Text style={styles.cameraTitle}>Position food in frame</Text>
            </View>

            <View style={styles.cameraFooter}>
              <TouchableOpacity
                style={styles.captureButton}
                onPress={takePicture}
              >
                <View style={styles.captureButtonInner} />
              </TouchableOpacity>
            </View>
          </View>
        </CameraView>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />
      
      <ScrollView style={styles.scrollView}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>NutriCam</Text>
          <Text style={styles.subtitle}>Scan food to track nutrition</Text>
        </View>

        {/* Capture Options */}
        <View style={styles.captureSection}>
          <TouchableOpacity
            style={styles.captureOption}
            onPress={requestCameraPermission}
          >
            <View style={styles.captureIcon}>
              <Ionicons name="camera" size={48} color="#4CAF50" />
            </View>
            <Text style={styles.captureText}>Take Photo</Text>
            <Text style={styles.captureSubtext}>Scan food with camera</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.captureOption}
            onPress={pickImageFromGallery}
          >
            <View style={styles.captureIcon}>
              <Ionicons name="images" size={48} color="#2196F3" />
            </View>
            <Text style={styles.captureText}>Choose from Gallery</Text>
            <Text style={styles.captureSubtext}>Select existing photo</Text>
          </TouchableOpacity>
        </View>

        {/* Captured Image & Analysis */}
        {capturedImage && (
          <View style={styles.analysisSection}>
            <Text style={styles.sectionTitle}>Captured Image</Text>
            <View style={styles.imageContainer}>
              <Image source={{ uri: capturedImage }} style={styles.capturedImagePreview} />
              {loading && (
                <View style={styles.loadingOverlay}>
                  <Text style={styles.loadingText}>Analyzing food...</Text>
                </View>
              )}
            </View>
          </View>
        )}

        {/* How it works */}
        <View style={styles.howItWorksSection}>
          <Text style={styles.sectionTitle}>How NutriCam Works</Text>
          <View style={styles.stepContainer}>
            <View style={styles.step}>
              <View style={styles.stepNumber}>
                <Text style={styles.stepNumberText}>1</Text>
              </View>
              <Text style={styles.stepText}>Take a photo or select from gallery</Text>
            </View>
            <View style={styles.step}>
              <View style={styles.stepNumber}>
                <Text style={styles.stepNumberText}>2</Text>
              </View>
              <Text style={styles.stepText}>AI analyzes and identifies the food</Text>
            </View>
            <View style={styles.step}>
              <View style={styles.stepNumber}>
                <Text style={styles.stepNumberText}>3</Text>
              </View>
              <Text style={styles.stepText}>Get nutrition info and log to your diary</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Nutrition Modal */}
      <Modal
        visible={showNutritionModal}
        animationType="slide"
        transparent={true}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Food Detected!</Text>
              <TouchableOpacity
                onPress={() => setShowNutritionModal(false)}
              >
                <Ionicons name="close" size={24} color="#fff" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {nutritionData && (
                <>
                  <Text style={styles.foodName}>{nutritionData.name}</Text>
                  
                  <View style={styles.nutritionCard}>
                    <View style={styles.caloriesContainer}>
                      <Text style={styles.caloriesValue}>{nutritionData.calories}</Text>
                      <Text style={styles.caloriesLabel}>calories</Text>
                    </View>
                    
                    <View style={styles.nutrientsGrid}>
                      {Object.entries(nutritionData.nutrients).map(([key, value]) => (
                        <View key={key} style={styles.nutrientItem}>
                          <Text style={styles.nutrientValue}>{value}</Text>
                          <Text style={styles.nutrientLabel}>
                            {key.charAt(0).toUpperCase() + key.slice(1)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>

                  <View style={styles.mealTypeSection}>
                    <Text style={styles.mealTypeTitle}>Select meal type:</Text>
                    <View style={styles.mealTypeGrid}>
                      {mealTypes.map((meal) => (
                        <TouchableOpacity
                          key={meal.key}
                          style={[
                            styles.mealTypeButton,
                            selectedMealType === meal.key && styles.mealTypeButtonActive,
                          ]}
                          onPress={() => setSelectedMealType(meal.key)}
                        >
                          <Ionicons
                            name={meal.icon as any}
                            size={20}
                            color={selectedMealType === meal.key ? '#fff' : '#4CAF50'}
                          />
                          <Text
                            style={[
                              styles.mealTypeText,
                              selectedMealType === meal.key && styles.mealTypeTextActive,
                            ]}
                          >
                            {meal.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  <TouchableOpacity style={styles.logButton} onPress={logFood}>
                    <Text style={styles.logButtonText}>Log Food</Text>
                  </TouchableOpacity>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a1a',
  },
  scrollView: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 24,
    paddingVertical: 20,
    alignItems: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#888',
    textAlign: 'center',
  },
  captureSection: {
    paddingHorizontal: 24,
    marginBottom: 32,
  },
  captureOption: {
    backgroundColor: '#2a2a2a',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#333',
  },
  captureIcon: {
    marginBottom: 12,
  },
  captureText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 4,
  },
  captureSubtext: {
    fontSize: 14,
    color: '#888',
  },
  analysisSection: {
    paddingHorizontal: 24,
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 16,
  },
  imageContainer: {
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
  },
  capturedImagePreview: {
    width: '100%',
    height: 200,
    borderRadius: 12,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  howItWorksSection: {
    paddingHorizontal: 24,
    marginBottom: 32,
  },
  stepContainer: {
    marginTop: 8,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  stepNumber: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#4CAF50',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  stepNumberText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  stepText: {
    color: '#fff',
    fontSize: 16,
    flex: 1,
  },
  cameraContainer: {
    flex: 1,
  },
  camera: {
    flex: 1,
  },
  cameraOverlay: {
    flex: 1,
    justifyContent: 'space-between',
  },
  cameraHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    paddingTop: 60,
  },
  closeButton: {
    padding: 8,
  },
  cameraTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
    marginLeft: 16,
  },
  cameraFooter: {
    alignItems: 'center',
    paddingBottom: 40,
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureButtonInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#fff',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#1a1a1a',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
  },
  modalBody: {
    padding: 20,
  },
  foodName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#4CAF50',
    textAlign: 'center',
    marginBottom: 20,
  },
  nutritionCard: {
    backgroundColor: '#2a2a2a',
    borderRadius: 12,
    padding: 20,
    marginBottom: 20,
  },
  caloriesContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  caloriesValue: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#FF6B6B',
  },
  caloriesLabel: {
    fontSize: 16,
    color: '#888',
  },
  nutrientsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  nutrientItem: {
    width: '48%',
    alignItems: 'center',
    marginBottom: 12,
  },
  nutrientValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
  },
  nutrientLabel: {
    fontSize: 14,
    color: '#888',
  },
  mealTypeSection: {
    marginBottom: 20,
  },
  mealTypeTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 12,
  },
  mealTypeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  mealTypeButton: {
    width: '48%',
    backgroundColor: '#333',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#4CAF50',
  },
  mealTypeButtonActive: {
    backgroundColor: '#4CAF50',
  },
  mealTypeText: {
    color: '#4CAF50',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 4,
  },
  mealTypeTextActive: {
    color: '#fff',
  },
  logButton: {
    backgroundColor: '#4CAF50',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  logButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
});