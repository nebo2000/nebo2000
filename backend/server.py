from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timedelta
import bcrypt
import jwt
from emergentintegrations.llm.chat import LlmChat, UserMessage
import requests
import base64
import json

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI(title="NutriMe API", description="Personal Nutrition Assistant API")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Security
security = HTTPBearer()
SECRET_KEY = "nutrime_secret_key_2025"
ALGORITHM = "HS256"

# Models
class User(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    email: EmailStr
    username: str
    password_hash: str
    created_at: datetime = Field(default_factory=datetime.utcnow)
    profile: Optional[Dict[str, Any]] = {}
    nutredits: int = 0

class UserRegister(BaseModel):
    email: EmailStr
    username: str
    password: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: str
    email: str
    username: str
    nutredits: int
    profile: Dict[str, Any]

class ChatMessage(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    message: str
    response: str
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    session_id: str

class ChatRequest(BaseModel):
    message: str
    session_id: Optional[str] = None

class FoodLog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    food_name: str
    calories: float
    nutrients: Dict[str, Any]
    image_base64: Optional[str] = None
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    meal_type: str  # breakfast, lunch, dinner, snack

class FoodLogRequest(BaseModel):
    food_name: str
    calories: float
    nutrients: Dict[str, Any]
    image_base64: Optional[str] = None
    meal_type: str

class CommunityPost(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    username: str
    title: str
    content: str
    image_base64: Optional[str] = None
    likes: int = 0
    comments: List[Dict[str, Any]] = []
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    tags: List[str] = []

class PostRequest(BaseModel):
    title: str
    content: str
    image_base64: Optional[str] = None
    tags: List[str] = []

# Helper functions
def hash_password(password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode('utf-8'), salt).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(hours=24)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        token = credentials.credentials
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_email: str = payload.get("sub")
        if user_email is None:
            raise HTTPException(status_code=401, detail="Invalid authentication credentials")
        
        user = await db.users.find_one({"email": user_email})
        if user is None:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid authentication credentials")

# Routes
@api_router.get("/")
async def root():
    return {"message": "NutriMe API is running"}

# Authentication
@api_router.post("/auth/register", response_model=Dict[str, str])
async def register(user_data: UserRegister):
    # Check if user already exists
    existing_user = await db.users.find_one({"email": user_data.email})
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    existing_username = await db.users.find_one({"username": user_data.username})
    if existing_username:
        raise HTTPException(status_code=400, detail="Username already taken")
    
    # Create new user
    user = User(
        email=user_data.email,
        username=user_data.username,
        password_hash=hash_password(user_data.password),
        nutredits=100  # Welcome bonus
    )
    
    await db.users.insert_one(user.dict())
    
    # Create access token
    access_token = create_access_token(data={"sub": user.email})
    
    return {"access_token": access_token, "token_type": "bearer"}

@api_router.post("/auth/login", response_model=Dict[str, str])
async def login(user_data: UserLogin):
    user = await db.users.find_one({"email": user_data.email})
    if not user or not verify_password(user_data.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    access_token = create_access_token(data={"sub": user["email"]})
    return {"access_token": access_token, "token_type": "bearer"}

@api_router.get("/auth/me", response_model=UserResponse)
async def get_current_user_info(current_user: dict = Depends(get_current_user)):
    return UserResponse(
        id=current_user["id"],
        email=current_user["email"],
        username=current_user["username"],
        nutredits=current_user.get("nutredits", 0),
        profile=current_user.get("profile", {})
    )

# NutriBot Chat
@api_router.post("/chat", response_model=ChatMessage)
async def chat_with_nutribot(
    chat_request: ChatRequest,
    current_user: dict = Depends(get_current_user)
):
    try:
        session_id = chat_request.session_id or str(uuid.uuid4())
        
        # Initialize LLM chat
        chat = LlmChat(
            api_key=os.environ["EMERGENT_LLM_KEY"],
            session_id=session_id,
            system_message="""You are NutriBot, a friendly and knowledgeable personal nutrition assistant. 
            You help users with:
            - Nutrition advice and meal planning
            - Healthy eating recommendations
            - Understanding food labels and ingredients
            - Weight management tips
            - Dietary restrictions and allergies
            - Workout nutrition timing
            
            Always provide practical, evidence-based advice. Be encouraging and supportive.
            Keep responses concise but informative. When discussing specific health conditions,
            remind users to consult healthcare professionals."""
        ).with_model("openai", "gpt-4o-mini")
        
        # Create user message
        user_message = UserMessage(text=chat_request.message)
        
        # Get response from LLM
        response = await chat.send_message(user_message)
        
        # Save chat message to database
        chat_message = ChatMessage(
            user_id=current_user["id"],
            message=chat_request.message,
            response=response,
            session_id=session_id
        )
        
        await db.chat_messages.insert_one(chat_message.dict())
        
        return chat_message
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Chat error: {str(e)}")

@api_router.get("/chat/history/{session_id}", response_model=List[ChatMessage])
async def get_chat_history(
    session_id: str,
    current_user: dict = Depends(get_current_user)
):
    messages = await db.chat_messages.find({
        "user_id": current_user["id"],
        "session_id": session_id
    }).sort("timestamp", 1).to_list(100)
    
    return [ChatMessage(**msg) for msg in messages]

# Food Logging
@api_router.post("/food/log", response_model=FoodLog)
async def log_food(
    food_data: FoodLogRequest,
    current_user: dict = Depends(get_current_user)
):
    food_log = FoodLog(
        user_id=current_user["id"],
        **food_data.dict()
    )
    
    await db.food_logs.insert_one(food_log.dict())
    
    # Award Nutredits for logging food
    await db.users.update_one(
        {"id": current_user["id"]},
        {"$inc": {"nutredits": 5}}
    )
    
    return food_log

@api_router.get("/food/logs", response_model=List[FoodLog])
async def get_food_logs(
    current_user: dict = Depends(get_current_user),
    limit: int = 50
):
    logs = await db.food_logs.find({
        "user_id": current_user["id"]
    }).sort("timestamp", -1).limit(limit).to_list(limit)
    
    return [FoodLog(**log) for log in logs]

@api_router.get("/food/analyze/{food_name}")
async def analyze_food(food_name: str):
    """Mock food analysis - would integrate with Spoonacular API"""
    # This would normally call Spoonacular API
    mock_data = {
        "name": food_name,
        "calories": 150,
        "nutrients": {
            "protein": "8g",
            "carbs": "20g",
            "fat": "6g",
            "fiber": "3g",
            "sugar": "5g"
        }
    }
    return mock_data

# Community Features
@api_router.post("/community/posts", response_model=CommunityPost)
async def create_post(
    post_data: PostRequest,
    current_user: dict = Depends(get_current_user)
):
    post = CommunityPost(
        user_id=current_user["id"],
        username=current_user["username"],
        **post_data.dict()
    )
    
    await db.community_posts.insert_one(post.dict())
    
    # Award Nutredits for community participation
    await db.users.update_one(
        {"id": current_user["id"]},
        {"$inc": {"nutredits": 10}}
    )
    
    return post

@api_router.get("/community/posts", response_model=List[CommunityPost])
async def get_community_posts(limit: int = 20):
    posts = await db.community_posts.find().sort("timestamp", -1).limit(limit).to_list(limit)
    return [CommunityPost(**post) for post in posts]

@api_router.post("/community/posts/{post_id}/like")
async def like_post(
    post_id: str,
    current_user: dict = Depends(get_current_user)
):
    result = await db.community_posts.update_one(
        {"id": post_id},
        {"$inc": {"likes": 1}}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Post not found")
    
    return {"message": "Post liked successfully"}

# Nutredits System
@api_router.get("/nutredits/balance")
async def get_nutredits_balance(current_user: dict = Depends(get_current_user)):
    return {"nutredits": current_user.get("nutredits", 0)}

@api_router.post("/nutredits/earn")
async def earn_nutredits(
    action: str,
    current_user: dict = Depends(get_current_user)
):
    rewards = {
        "workout_log": 20,
        "daily_checkin": 10,
        "food_log": 5,
        "community_post": 10
    }
    
    credits = rewards.get(action, 0)
    if credits > 0:
        await db.users.update_one(
            {"id": current_user["id"]},
            {"$inc": {"nutredits": credits}}
        )
    
    return {"earned": credits, "action": action}

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()