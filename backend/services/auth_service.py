import boto3
from botocore.exceptions import ClientError
import bcrypt
import warnings

# Suppress any warnings
warnings.filterwarnings("ignore")

dynamodb = boto3.resource("dynamodb", region_name="us-east-1")
user_table = dynamodb.Table("Users")

def hash_password(password: str) -> str:
    """Hash password using bcrypt directly"""
    try:
        # Convert password to bytes and hash it
        salt = bcrypt.gensalt()
        hashed = bcrypt.hashpw(password.encode('utf-8'), salt)
        return hashed.decode('utf-8')
    except Exception as e:
        print(f"Password hashing error: {e}")
        raise Exception(f"Failed to hash password: {str(e)}")

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify password using bcrypt directly"""
    try:
        # Convert both to bytes and verify
        return bcrypt.checkpw(plain_password.encode('utf-8'), hashed_password.encode('utf-8'))
    except Exception as e:
        print(f"Password verification error: {e}")
        return False

def register_user(name: str, email: str, password: str) -> bool:
    try:
        hashed = hash_password(password)
        user_table.put_item(Item={"email": email, "name": name, "password": hashed})
        return True
    except ClientError as e:
        print("Error registering user:", e)
        return False

def login_user(email: str, password: str) -> bool:
    try:
        response = user_table.get_item(Key={"email": email})
        user = response.get("Item")
        if user and verify_password(password, user["password"]):
            return True
        return False
    except ClientError as e:
        print("Login error:", e)
        return False