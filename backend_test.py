#!/usr/bin/env python3
"""
NutriMe Backend API Test Suite
Tests all backend endpoints comprehensively including authentication, chat, food logging, community, and rewards.
"""

import requests
import json
import base64
import uuid
from datetime import datetime
import os
import sys

# Get backend URL from frontend .env file
def get_backend_url():
    try:
        with open('/app/frontend/.env', 'r') as f:
            for line in f:
                if line.startswith('EXPO_PUBLIC_BACKEND_URL='):
                    return line.split('=', 1)[1].strip()
    except:
        pass
    return "https://nutriunity-hub.preview.emergentagent.com"

BASE_URL = get_backend_url() + "/api"
print(f"Testing backend at: {BASE_URL}")

class NutriMeAPITester:
    def __init__(self):
        self.base_url = BASE_URL
        self.session = requests.Session()
        self.auth_token = None
        self.test_user_email = f"testuser_{uuid.uuid4().hex[:8]}@nutritest.com"
        self.test_username = f"testuser_{uuid.uuid4().hex[:8]}"
        self.test_password = "SecurePass123!"
        self.session_id = str(uuid.uuid4())
        self.results = {
            "total_tests": 0,
            "passed": 0,
            "failed": 0,
            "errors": []
        }

    def log_result(self, test_name, success, message="", response=None):
        """Log test results"""
        self.results["total_tests"] += 1
        if success:
            self.results["passed"] += 1
            print(f"✅ {test_name}: {message}")
        else:
            self.results["failed"] += 1
            error_msg = f"❌ {test_name}: {message}"
            if response:
                error_msg += f" | Status: {response.status_code} | Response: {response.text[:200]}"
            print(error_msg)
            self.results["errors"].append(error_msg)

    def test_root_endpoint(self):
        """Test the root API endpoint"""
        try:
            response = self.session.get(f"{self.base_url}/")
            if response.status_code == 200:
                data = response.json()
                if "message" in data:
                    self.log_result("Root Endpoint", True, "API is running")
                    return True
                else:
                    self.log_result("Root Endpoint", False, "Invalid response format", response)
            else:
                self.log_result("Root Endpoint", False, "Non-200 status code", response)
        except Exception as e:
            self.log_result("Root Endpoint", False, f"Exception: {str(e)}")
        return False

    def test_user_registration(self):
        """Test user registration endpoint"""
        try:
            user_data = {
                "email": self.test_user_email,
                "username": self.test_username,
                "password": self.test_password
            }
            
            response = self.session.post(f"{self.base_url}/auth/register", json=user_data)
            
            if response.status_code == 200:
                data = response.json()
                if "access_token" in data and "token_type" in data:
                    self.auth_token = data["access_token"]
                    self.session.headers.update({"Authorization": f"Bearer {self.auth_token}"})
                    self.log_result("User Registration", True, "User registered successfully with JWT token")
                    return True
                else:
                    self.log_result("User Registration", False, "Missing token in response", response)
            else:
                self.log_result("User Registration", False, "Registration failed", response)
        except Exception as e:
            self.log_result("User Registration", False, f"Exception: {str(e)}")
        return False

    def test_user_login(self):
        """Test user login endpoint"""
        try:
            login_data = {
                "email": self.test_user_email,
                "password": self.test_password
            }
            
            response = self.session.post(f"{self.base_url}/auth/login", json=login_data)
            
            if response.status_code == 200:
                data = response.json()
                if "access_token" in data and "token_type" in data:
                    # Update token for subsequent requests
                    self.auth_token = data["access_token"]
                    self.session.headers.update({"Authorization": f"Bearer {self.auth_token}"})
                    self.log_result("User Login", True, "Login successful with JWT token")
                    return True
                else:
                    self.log_result("User Login", False, "Missing token in response", response)
            else:
                self.log_result("User Login", False, "Login failed", response)
        except Exception as e:
            self.log_result("User Login", False, f"Exception: {str(e)}")
        return False

    def test_get_current_user(self):
        """Test get current user info endpoint"""
        try:
            response = self.session.get(f"{self.base_url}/auth/me")
            
            if response.status_code == 200:
                data = response.json()
                required_fields = ["id", "email", "username", "nutredits", "profile"]
                if all(field in data for field in required_fields):
                    self.log_result("Get Current User", True, f"User info retrieved: {data['username']}")
                    return True
                else:
                    self.log_result("Get Current User", False, "Missing required fields in response", response)
            else:
                self.log_result("Get Current User", False, "Failed to get user info", response)
        except Exception as e:
            self.log_result("Get Current User", False, f"Exception: {str(e)}")
        return False

    def test_chat_with_nutribot(self):
        """Test NutriBot chat endpoint with Emergent LLM"""
        try:
            chat_data = {
                "message": "What are some healthy breakfast options for weight loss?",
                "session_id": self.session_id
            }
            
            response = self.session.post(f"{self.base_url}/chat", json=chat_data)
            
            if response.status_code == 200:
                data = response.json()
                required_fields = ["id", "user_id", "message", "response", "timestamp", "session_id"]
                if all(field in data for field in required_fields):
                    if len(data["response"]) > 10:  # Check if we got a meaningful response
                        self.log_result("NutriBot Chat", True, f"Chat response received: {len(data['response'])} chars")
                        return True
                    else:
                        self.log_result("NutriBot Chat", False, "Response too short or empty", response)
                else:
                    self.log_result("NutriBot Chat", False, "Missing required fields in response", response)
            else:
                self.log_result("NutriBot Chat", False, "Chat request failed", response)
        except Exception as e:
            self.log_result("NutriBot Chat", False, f"Exception: {str(e)}")
        return False

    def test_chat_history(self):
        """Test chat history retrieval"""
        try:
            response = self.session.get(f"{self.base_url}/chat/history/{self.session_id}")
            
            if response.status_code == 200:
                data = response.json()
                if isinstance(data, list) and len(data) > 0:
                    self.log_result("Chat History", True, f"Retrieved {len(data)} chat messages")
                    return True
                else:
                    self.log_result("Chat History", True, "No chat history found (expected for new session)")
                    return True
            else:
                self.log_result("Chat History", False, "Failed to get chat history", response)
        except Exception as e:
            self.log_result("Chat History", False, f"Exception: {str(e)}")
        return False

    def test_food_logging(self):
        """Test food logging endpoint"""
        try:
            # Create a simple base64 image (1x1 pixel PNG)
            sample_image = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChAI9jU77zgAAAABJRU5ErkJggg=="
            
            food_data = {
                "food_name": "Grilled Chicken Breast",
                "calories": 231.0,
                "nutrients": {
                    "protein": "43.5g",
                    "carbs": "0g",
                    "fat": "5g",
                    "fiber": "0g",
                    "sodium": "104mg"
                },
                "image_base64": sample_image,
                "meal_type": "lunch"
            }
            
            response = self.session.post(f"{self.base_url}/food/log", json=food_data)
            
            if response.status_code == 200:
                data = response.json()
                required_fields = ["id", "user_id", "food_name", "calories", "nutrients", "meal_type", "timestamp"]
                if all(field in data for field in required_fields):
                    self.log_result("Food Logging", True, f"Food logged: {data['food_name']}")
                    return True
                else:
                    self.log_result("Food Logging", False, "Missing required fields in response", response)
            else:
                self.log_result("Food Logging", False, "Food logging failed", response)
        except Exception as e:
            self.log_result("Food Logging", False, f"Exception: {str(e)}")
        return False

    def test_get_food_logs(self):
        """Test retrieving food logs"""
        try:
            response = self.session.get(f"{self.base_url}/food/logs")
            
            if response.status_code == 200:
                data = response.json()
                if isinstance(data, list):
                    self.log_result("Get Food Logs", True, f"Retrieved {len(data)} food logs")
                    return True
                else:
                    self.log_result("Get Food Logs", False, "Response is not a list", response)
            else:
                self.log_result("Get Food Logs", False, "Failed to get food logs", response)
        except Exception as e:
            self.log_result("Get Food Logs", False, f"Exception: {str(e)}")
        return False

    def test_food_analysis(self):
        """Test food analysis endpoint"""
        try:
            response = self.session.get(f"{self.base_url}/food/analyze/apple")
            
            if response.status_code == 200:
                data = response.json()
                required_fields = ["name", "calories", "nutrients"]
                if all(field in data for field in required_fields):
                    self.log_result("Food Analysis", True, f"Food analyzed: {data['name']}")
                    return True
                else:
                    self.log_result("Food Analysis", False, "Missing required fields in response", response)
            else:
                self.log_result("Food Analysis", False, "Food analysis failed", response)
        except Exception as e:
            self.log_result("Food Analysis", False, f"Exception: {str(e)}")
        return False

    def test_create_community_post(self):
        """Test creating community posts"""
        try:
            # Create a simple base64 image
            sample_image = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChAI9jU77zgAAAABJRU5ErkJggg=="
            
            post_data = {
                "title": "My Healthy Meal Prep Sunday",
                "content": "Just finished preparing healthy meals for the week! Grilled chicken, quinoa, and lots of vegetables. Feeling motivated to stick to my nutrition goals!",
                "image_base64": sample_image,
                "tags": ["meal-prep", "healthy-eating", "motivation"]
            }
            
            response = self.session.post(f"{self.base_url}/community/posts", json=post_data)
            
            if response.status_code == 200:
                data = response.json()
                required_fields = ["id", "user_id", "username", "title", "content", "likes", "timestamp"]
                if all(field in data for field in required_fields):
                    self.post_id = data["id"]  # Store for like test
                    self.log_result("Create Community Post", True, f"Post created: {data['title']}")
                    return True
                else:
                    self.log_result("Create Community Post", False, "Missing required fields in response", response)
            else:
                self.log_result("Create Community Post", False, "Post creation failed", response)
        except Exception as e:
            self.log_result("Create Community Post", False, f"Exception: {str(e)}")
        return False

    def test_get_community_posts(self):
        """Test retrieving community posts"""
        try:
            response = self.session.get(f"{self.base_url}/community/posts")
            
            if response.status_code == 200:
                data = response.json()
                if isinstance(data, list):
                    self.log_result("Get Community Posts", True, f"Retrieved {len(data)} community posts")
                    return True
                else:
                    self.log_result("Get Community Posts", False, "Response is not a list", response)
            else:
                self.log_result("Get Community Posts", False, "Failed to get community posts", response)
        except Exception as e:
            self.log_result("Get Community Posts", False, f"Exception: {str(e)}")
        return False

    def test_like_post(self):
        """Test liking a community post"""
        try:
            if not hasattr(self, 'post_id'):
                self.log_result("Like Post", False, "No post ID available (create post test may have failed)")
                return False
                
            response = self.session.post(f"{self.base_url}/community/posts/{self.post_id}/like")
            
            if response.status_code == 200:
                data = response.json()
                if "message" in data:
                    self.log_result("Like Post", True, "Post liked successfully")
                    return True
                else:
                    self.log_result("Like Post", False, "Invalid response format", response)
            else:
                self.log_result("Like Post", False, "Failed to like post", response)
        except Exception as e:
            self.log_result("Like Post", False, f"Exception: {str(e)}")
        return False

    def test_nutredits_balance(self):
        """Test getting Nutredits balance"""
        try:
            response = self.session.get(f"{self.base_url}/nutredits/balance")
            
            if response.status_code == 200:
                data = response.json()
                if "nutredits" in data and isinstance(data["nutredits"], int):
                    self.log_result("Nutredits Balance", True, f"Balance: {data['nutredits']} credits")
                    return True
                else:
                    self.log_result("Nutredits Balance", False, "Invalid response format", response)
            else:
                self.log_result("Nutredits Balance", False, "Failed to get balance", response)
        except Exception as e:
            self.log_result("Nutredits Balance", False, f"Exception: {str(e)}")
        return False

    def test_earn_nutredits(self):
        """Test earning Nutredits"""
        try:
            response = self.session.post(f"{self.base_url}/nutredits/earn?action=workout_log")
            
            if response.status_code == 200:
                data = response.json()
                if "earned" in data and "action" in data:
                    self.log_result("Earn Nutredits", True, f"Earned {data['earned']} credits for {data['action']}")
                    return True
                else:
                    self.log_result("Earn Nutredits", False, "Invalid response format", response)
            else:
                self.log_result("Earn Nutredits", False, "Failed to earn credits", response)
        except Exception as e:
            self.log_result("Earn Nutredits", False, f"Exception: {str(e)}")
        return False

    def test_authentication_middleware(self):
        """Test authentication middleware by accessing protected endpoint without token"""
        try:
            # Remove auth header temporarily
            original_headers = self.session.headers.copy()
            if "Authorization" in self.session.headers:
                del self.session.headers["Authorization"]
            
            response = self.session.get(f"{self.base_url}/auth/me")
            
            # Restore headers
            self.session.headers = original_headers
            
            if response.status_code == 401:
                self.log_result("Authentication Middleware", True, "Properly rejected unauthorized request")
                return True
            else:
                self.log_result("Authentication Middleware", False, f"Expected 401, got {response.status_code}", response)
        except Exception as e:
            self.log_result("Authentication Middleware", False, f"Exception: {str(e)}")
        return False

    def run_all_tests(self):
        """Run all API tests"""
        print("🚀 Starting NutriMe Backend API Tests")
        print("=" * 50)
        
        # Test basic connectivity
        if not self.test_root_endpoint():
            print("❌ Root endpoint failed - stopping tests")
            return self.results
        
        # Authentication tests
        print("\n🔐 Testing Authentication System...")
        self.test_user_registration()
        self.test_user_login()
        self.test_get_current_user()
        self.test_authentication_middleware()
        
        # Chat tests
        print("\n🤖 Testing NutriBot Chat API...")
        self.test_chat_with_nutribot()
        self.test_chat_history()
        
        # Food logging tests
        print("\n🍎 Testing Food Logging API...")
        self.test_food_logging()
        self.test_get_food_logs()
        self.test_food_analysis()
        
        # Community tests
        print("\n👥 Testing Community Posts API...")
        self.test_create_community_post()
        self.test_get_community_posts()
        self.test_like_post()
        
        # Nutredits tests
        print("\n💰 Testing Nutredits Reward System...")
        self.test_nutredits_balance()
        self.test_earn_nutredits()
        
        return self.results

    def print_summary(self):
        """Print test summary"""
        print("\n" + "=" * 50)
        print("📊 TEST SUMMARY")
        print("=" * 50)
        print(f"Total Tests: {self.results['total_tests']}")
        print(f"✅ Passed: {self.results['passed']}")
        print(f"❌ Failed: {self.results['failed']}")
        print(f"Success Rate: {(self.results['passed']/self.results['total_tests']*100):.1f}%")
        
        if self.results['errors']:
            print("\n🔍 FAILED TESTS:")
            for error in self.results['errors']:
                print(f"  • {error}")
        
        print("\n" + "=" * 50)

if __name__ == "__main__":
    tester = NutriMeAPITester()
    results = tester.run_all_tests()
    tester.print_summary()
    
    # Exit with error code if tests failed
    if results['failed'] > 0:
        sys.exit(1)
    else:
        print("🎉 All tests passed!")
        sys.exit(0)