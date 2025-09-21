from pydantic import BaseModel, Field
from typing import Optional

class UserRegister(BaseModel):
    name: str
    company_name: Optional[str] = ""  # Make company_name optional with default
    email: str  # Use regular str instead of EmailStr to avoid import issues
    password: str
    ConfirmPassword: Optional[str] = None  # Make optional since we don't store it
    
    class Config:
        # Allow population by field name for flexibility in request handling
        populate_by_name = True
        # Make validation a bit more lenient to handle common data issues
        extra = "ignore"

class UserLogin(BaseModel):
    email: str
    password: str