import boto3
from backend.models.shipment import ShipmentRecord
from boto3.dynamodb.conditions import Key
import os
from decimal import Decimal  # Add import for Decimal
from botocore.exceptions import ClientError, NoCredentialsError

# Enhanced DynamoDB client with better error handling
def get_dynamodb_resource():
    """Get DynamoDB resource with proper error handling"""
    try:
        return boto3.resource('dynamodb', region_name='us-east-1')
    except NoCredentialsError:
        print("Warning: AWS credentials not found. DynamoDB features will be disabled.")
        return None
    except Exception as e:
        print(f"Warning: Failed to initialize DynamoDB resource: {e}")
        return None

# Initialize DynamoDB resources with error handling
try:
    dynamodb = get_dynamodb_resource()
    users_table = dynamodb.Table("Users") if dynamodb else None
    shipment_table = dynamodb.Table("ShipmentHistory") if dynamodb else None
    discounts_table = dynamodb.Table("Discounts") if dynamodb else None
except Exception as e:
    print(f"Warning: DynamoDB initialization failed: {e}")
    # Set to None so we can handle gracefully
    dynamodb = None
    users_table = None
    shipment_table = None
    discounts_table = None

def get_realistic_distance(from_city: str, to_city: str) -> float:
    """
    Get realistic distance between city pairs based on actual geography.
    """
    # Common distance pairs (in km)
    distance_map = {
        # India domestic routes
        ("mumbai", "delhi"): 1400,
        ("mumbai", "bangalore"): 980,
        ("mumbai", "chennai"): 1340,
        ("delhi", "bangalore"): 2150,
        ("delhi", "chennai"): 2180,
        ("bangalore", "chennai"): 350,
        ("mumbai", "kolkata"): 2000,
        ("delhi", "kolkata"): 1470,
        ("mumbai", "pune"): 150,
        ("delhi", "jaipur"): 280,
        
        # International routes
        ("mumbai", "dubai"): 1930,
        ("delhi", "dubai"): 2200,
        ("mumbai", "singapore"): 4650,
        ("delhi", "singapore"): 4130,
        ("mumbai", "new york"): 12900,
        ("delhi", "new york"): 11760,
        ("mumbai", "london"): 7200,
        ("delhi", "london"): 6700,
        
        # US domestic routes
        ("new york", "chicago"): 1150,
        ("new york", "los angeles"): 4000,
        ("chicago", "los angeles"): 2800,
        ("new york", "miami"): 1750,
        ("chicago", "miami"): 1900,
        
        # European routes
        ("london", "paris"): 460,
        ("london", "berlin"): 930,
        ("paris", "rome"): 1420,
        ("madrid", "barcelona"): 620,
    }
    
    # Normalize city names for lookup
    from_normalized = from_city.lower().replace(" ", "")
    to_normalized = to_city.lower().replace(" ", "")
    
    # Try direct lookup
    key = (from_normalized, to_normalized)
    if key in distance_map:
        return distance_map[key]
    
    # Try reverse lookup
    reverse_key = (to_normalized, from_normalized)
    if reverse_key in distance_map:
        return distance_map[reverse_key]
    
    # Default distance based on route type
    if any(city in ["dubai", "singapore", "new york", "london", "paris", "moscow"] 
           for city in [from_normalized, to_normalized]):
        return 5000  # International default
    else:
        return 1200  # Domestic default

def get_fallback_route_parameters(mode: str, from_city: str = None, to_city: str = None) -> dict:
    """
    Provide fallback parameters for different transport modes.
    """
    mode = mode.lower()
    
    # Get realistic distance for the route
    if from_city and to_city:
        distance = get_realistic_distance(from_city, to_city)
    else:
        # Default distances by transport mode for unknown routes
        mode_distances = {
            'rail': 1200,
            'ev': 1000,
            'truck': 1000,
            'ship': 2000,
            'air': 1500,
            'bike': 150,
            'bus': 800,
            'walk': 10,
            'highway': 1200
        }
        distance = mode_distances.get(mode, 1000)
    
    # 🌱 Realistic emission factors and parameters
    fallbacks = {
        'rail': {
            'distance_km': Decimal(str(distance)),
            'cost_per_km': Decimal('4.0'),
            'speed_kmph': Decimal('100'),
            'co2_per_km': Decimal('0.15')  # Rail emissions
        },
        'ev': {
            'distance_km': Decimal(str(distance)),
            'cost_per_km': Decimal('6.5'),
            'speed_kmph': Decimal('60'),
            'co2_per_km': Decimal('0.08')  # Low emissions for EV
        },
        'truck': {
            'distance_km': Decimal(str(distance)),
            'cost_per_km': Decimal('6.8'),
            'speed_kmph': Decimal('60'),
            'co2_per_km': Decimal('0.27')  # Truck emissions
        },
        'ship': {
            'distance_km': Decimal(str(distance)),
            'cost_per_km': Decimal('3.5'),
            'speed_kmph': Decimal('30'),
            'co2_per_km': Decimal('0.11')  # Low emissions for ship
        },
        'air': {
            'distance_km': Decimal(str(distance)),
            'cost_per_km': Decimal('15.0'),
            'speed_kmph': Decimal('800'),
            'co2_per_km': Decimal('1.20')  # Very high emissions for air
        },
        'bike': {
            'distance_km': Decimal(str(distance)),
            'cost_per_km': Decimal('1.2'),
            'speed_kmph': Decimal('25'),
            'co2_per_km': Decimal('0.021')  # Very low emissions for bike
        },
        'bus': {
            'distance_km': Decimal(str(distance)),
            'cost_per_km': Decimal('4.0'),
            'speed_kmph': Decimal('62'),
            'co2_per_km': Decimal('0.19')  # Bus emissions
        },
        'walk': {
            'distance_km': Decimal(str(distance)),
            'cost_per_km': Decimal('0.0'),
            'speed_kmph': Decimal('5'),
            'co2_per_km': Decimal('0.0')  # Zero emissions for walking
        },
        'highway': {
            'distance_km': Decimal(str(distance)),
            'cost_per_km': Decimal('7.0'),
            'speed_kmph': Decimal('90'),
            'co2_per_km': Decimal('0.25')  # Highway emissions
        }
    }
    
    # If mode exists in our fallbacks, return those values
    if mode in fallbacks:
        return fallbacks[mode]
    
    # Generic fallback for any unrecognized mode
    return {
        'distance_km': Decimal(str(distance)),
        'cost_per_km': Decimal('5.0'),
        'speed_kmph': Decimal('60'),
        'co2_per_km': Decimal('0.15')
    }

def get_discount_for_user(user_email: str) -> dict:
    """
    Fetch user's latest green discount from the Discounts table.
    """
    if not discounts_table:
        return {"discount_percentage": 0, "reason": "DynamoDB not available"}
    
    try:
        response = discounts_table.query(
            KeyConditionExpression=Key('user_email').eq(user_email),
            ScanIndexForward=False,  # Sort by timestamp in descending order
            Limit=1  # Get the latest discount only
        )
        
        items = response.get('Items', [])
        if items:
            latest_discount = items[0]
            return {
                "discount_percentage": float(latest_discount.get('discount_percentage', 0)),
                "reason": latest_discount.get('reason', 'Green shipping choice'),
                "earned_date": latest_discount.get('timestamp', '')
            }
        else:
            return {"discount_percentage": 0, "reason": "No previous discounts"}
            
    except Exception as e:
        print(f"Error fetching discount for user {user_email}: {e}")
        return {"discount_percentage": 0, "reason": "Error fetching discount"}

def save_user_discount(user_email: str, shipment_id: str, discount: dict):
    """
    Save user discount information to the Discounts table.
    """
    if not discounts_table:
        print("Warning: Cannot save discount - DynamoDB not available")
        return
    
    try:
        from datetime import datetime
        
        item = {
            "user_email": user_email,
            "timestamp": datetime.utcnow().isoformat(),
            "shipment_id": shipment_id,
            "discount_percentage": Decimal(str(discount.get('discount_percentage', 0))),
            "reason": discount.get('reason', 'Green shipping choice'),
            "expires_at": discount.get('expires_at', '')
        }
        
        discounts_table.put_item(Item=item)
        print(f"✅ Saved discount for user {user_email}: {discount['discount_percentage']}%")
        
    except Exception as e:
        print(f"Error saving discount for user {user_email}: {e}")

def store_shipment_record(record: ShipmentRecord) -> None:
    """
    Store a ShipmentRecord in the ShipmentHistory DynamoDB table.
    """
    if not shipment_table:
        print("Warning: Cannot store shipment record - DynamoDB not available")
        return
    
    try:
        # Convert the record to a dictionary
        item = record.dict()
        
        # Convert any float values to Decimal
        for key, value in item.items():
            if isinstance(value, float):
                item[key] = Decimal(str(value))
                
        item["route_path"] = list(record.route_path)  # Ensure it's a list, not a Pydantic obj
        shipment_table.put_item(Item=item)
        print(f"✅ Stored shipment record: {record.shipment_id}")
        
    except Exception as e:
        print(f"Error storing shipment record: {e}")

def add_user_to_dynamo(user: dict):
    """Add a new user to DynamoDB"""
    if not users_table:
        print("Warning: Cannot add user - DynamoDB not available")
        return
    
    try:
        users_table.put_item(Item=user)
        print(f"✅ Added user to DynamoDB: {user.get('email', 'unknown')}")
    except Exception as e:
        print(f"Error adding user to DynamoDB: {e}")

def get_user_by_email(email: str):
    """
    Retrieve a user from DynamoDB by email address
    """
    if not users_table:
        print("Warning: Cannot get user - DynamoDB not available")
        return None
    
    try:
        response = users_table.get_item(Key={'email': email})
        return response.get('Item')
    except Exception as e:
        print(f"Error getting user {email}: {e}")
        return None
