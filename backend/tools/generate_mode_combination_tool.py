# app/tools/generate_mode_combinations_tool.py
 
from strands import tool
from backend.core.bedrock_llm import get_claude_sonnet_llm
import logging

# Set up logging
logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)
 
# Define valid transport modes that match your CSV/DynamoDB data
# 🔧 FIX: Removed Air from default modes to discourage high-emission transport
VALID_MODES = ["Rail", "EV", "Walk", "Truck", "Ship", "Bus", "Bike"]

# Air transport will only be added for specific urgent scenarios
HIGH_EMISSION_MODES = ["Air"]  # Keep track of high-emission modes separately

# Define coastal/port cities that can support ship transport
COASTAL_CITIES = [
    "mumbai", "chennai", "kochi", "goa", "vizag", "kolkata", 
    "dubai", "singapore", "sydney", "new york", "los angeles", 
    "miami", "seattle", "tokyo", "shanghai", "hong kong"
]

# Define inland cities that cannot support ship transport
INLAND_CITIES = [
    "delhi", "bangalore", "hyderabad", "jaipur", "agra", "pune", 
    "ahmedabad", "lucknow", "bhopal", "indore", "chandigarh", 
    "nagpur", "amritsar", "kanpur", "jodhpur", "varanasi"
]

# Define Indian cities for geographical validation
INDIAN_CITIES = [
    "mumbai", "delhi", "bangalore", "chennai", "kolkata", "hyderabad",
    "pune", "ahmedabad", "jaipur", "surat", "lucknow", "kanpur",
    "nagpur", "indore", "bhopal", "visakhapatnam", "patna", "vadodara",
    "ghaziabad", "ludhiana", "agra", "nashik", "faridabad", "meerut",
    "rajkot", "varanasi", "srinagar", "aurangabad", "dhanbad", "amritsar",
    "allahabad", "ranchi", "guwahati", "kochi", "goa", "bhubaneswar"
]

def is_water_route_viable(from_city: str, to_city: str) -> bool:
    """
    Determine if a water route (ship) is viable between two cities.
    This checks if both cities are inland or if a water route makes geographical sense.
    
    Args:
        from_city: Origin city
        to_city: Destination city
        
    Returns:
        bool: True if a ship route is viable, False otherwise
    """
    # Normalize city names
    from_city_lower = from_city.lower()
    to_city_lower = to_city.lower()
    
    # For routes where both cities are inland, ship is definitely not viable
    if from_city_lower in INLAND_CITIES and to_city_lower in INLAND_CITIES:
        logger.info(f"Ship route not viable between inland cities: {from_city} and {to_city}")
        return False
    
    # If at least one city is coastal, ship might be viable
    if from_city_lower in COASTAL_CITIES or to_city_lower in COASTAL_CITIES:
        # Special case: Both cities are in India
        if from_city_lower in INDIAN_CITIES and to_city_lower in INDIAN_CITIES:
            # For domestic routes within India, only allow ship between coastal cities
            if from_city_lower in COASTAL_CITIES and to_city_lower in COASTAL_CITIES:
                return True
            else:
                logger.info(f"Ship route not viable for domestic India route with inland city: {from_city} to {to_city}")
                return False
        else:
            # For international routes with at least one coastal city, ship is viable
            logger.info(f"Ship route viable for international route: {from_city} to {to_city}")
            return True
            
    # Default: If we're not sure, be conservative and say it's not viable
    return False

def is_international_route(from_city: str, to_city: str) -> bool:
    """
    Determine if a route between two cities is likely international and crosses oceans.
    
    Args:
        from_city: Origin city
        to_city: Destination city
        
    Returns:
        bool: True if likely an international route crossing oceans, False otherwise
    """
    from_city_lower = from_city.lower()
    to_city_lower = to_city.lower()
    
    # Check if both cities are in India (domestic route)
    both_in_india = from_city_lower in INDIAN_CITIES and to_city_lower in INDIAN_CITIES
    return not both_in_india
 
@tool
def generate_multimodal_routes(from_city: str, to_city: str, preferences: dict) -> list:
    """
    Use Claude Sonnet to generate 3 optimized multimodal transport combinations
    based on cities and user preferences.
    """
    # Check if this is an international route
    international_route = is_international_route(from_city, to_city)
    
    # Check if a ship route is viable between these cities
    ship_viable = is_water_route_viable(from_city, to_city)
    
    # Using the LLM function directly from bedrock_llm to avoid circular imports
    preference_text = []
    if preferences.get("low_co2"):
        preference_text.append("prioritize low carbon emissions")
    if preferences.get("share_load"):
        preference_text.append("opt for shared transport modes")
    if preferences.get("flexible_eta"):
        preference_text.append("ETA can be flexible")
    
    # Create a list of valid modes, removing Ship if not viable
    available_modes = VALID_MODES.copy()
    if not ship_viable:
        available_modes.remove("Ship")
        logger.info(f"Removed Ship from available modes for {from_city} to {to_city} route")
    
    # Add geographical constraints to the prompt
    geo_constraints = ""
    if international_route:
        if ship_viable:
            geo_constraints = f"""
            GEOGRAPHICAL CONSTRAINTS:
            - This is an INTERNATIONAL ROUTE between {from_city} and {to_city}
            - For international routes crossing oceans, PRIORITIZE Ship transport (lowest CO2 emissions)
            - Generate at least one ship-based route option (e.g., "Rail→Ship→Truck")
            - Ship transport is the most eco-friendly option for international shipping
            """
        else:
            geo_constraints = f"""
            GEOGRAPHICAL CONSTRAINTS:
            - This is an INTERNATIONAL ROUTE between {from_city} and {to_city}
            - Focus on land-based eco-friendly transport modes: Rail, EV, Bus
            - Create multi-modal combinations for efficient international shipping
            """
    else:
        # For domestic routes
        if not ship_viable:
            geo_constraints = f"""
            GEOGRAPHICAL CONSTRAINTS:
            - Both {from_city} and {to_city} are INLAND CITIES
            - DO NOT include Ship transport as there is no viable water route between these cities
            - Focus on land-based transport modes like Rail, Truck, Bus, and EV
            - Prioritize Rail and EV for eco-friendly domestic shipping
            """
 
    prompt = f"""
    You are a smart logistics planner for an eco-friendly AI system called EcoRoute AI.
    Generate 3 optimized multimodal transportation route mode combinations for a shipment from {from_city} to {to_city}.
    The goal is to reduce CO₂ emissions while keeping routes geographically feasible.
 
    User preferences: {', '.join(preference_text) if preference_text else "no strong preferences"}
    
    {geo_constraints}
 
    IMPORTANT: You MUST ONLY use these exact transport mode names: {', '.join(available_modes)}
    
    EMISSION PRIORITY GUIDELINES (ECO-FRIENDLY FOCUS):
    - Ship transport: LOWEST CO2 emissions (best for international routes)
    - Rail transport: LOW CO2 emissions (prioritize for long-distance land transport)
    - EV transport: LOW CO2 emissions (excellent for medium distances)
    - Bike transport: ZERO emissions (perfect for final mile delivery)
    - Walk transport: ZERO emissions (short distance delivery)
    - Bus transport: MEDIUM CO2 emissions (acceptable for shared transport)
    - Truck transport: HIGH CO2 emissions (use only when necessary)
    
    ROUTE GENERATION RULES:
    - ALWAYS prioritize low-emission combinations: Ship, Rail, EV, Bike, Walk
    - Minimize use of high-emission Truck transport
    - Focus on sustainable and eco-friendly shipping solutions
 
    Example format:
    ["Rail→EV→Walk", "Truck→Bike", "Rail→Bus→Walk"]
    """
 
    response = get_claude_sonnet_llm(prompt)
 
    # Safe eval to convert model's list output to Python list
    try:
        routes = eval(response.strip())
        if isinstance(routes, list) and all(isinstance(r, str) for r in routes):
            # Validate the modes in each route
            valid_routes = []
            for route in routes:
                modes = route.split('→')
                # Only include modes from our available modes list (which excludes Ship if not viable)
                valid_modes = [mode for mode in modes if mode in available_modes]
                if valid_modes:
                    valid_route = '→'.join(valid_modes)
                    valid_routes.append(valid_route)
            
            if len(valid_routes) >= 3:
                return valid_routes[:3]
    except Exception as e:
        logger.error(f"Error parsing route combinations: {e}")
 
    # 🔧 FIX: Generate eco-friendly fallback routes without Air transport
    fallback_routes = []
    
    # Generate appropriate fallback routes based on geography - NO AIR TRANSPORT
    if international_route:
        if ship_viable:
            # International routes with ship access - prioritize ship for low emissions
            fallback_routes = ["Rail→Ship→Truck", "Truck→Ship→Rail", "Ship→Rail→EV"]
        else:
            # International routes without ship access - use land-based eco options
            fallback_routes = ["Rail→EV→Truck", "Truck→Rail→EV", "EV→Rail→Bus"]
    else:
        # Domestic routes - focus on land-based eco-friendly transport
        if ship_viable:
            fallback_routes = ["Rail→EV→Bike", "Ship→Rail→EV", "Rail→Ship→Bike"]
        else:
            fallback_routes = ["Rail→EV→Bike", "Truck→Rail→EV", "Rail→Bus→Bike"]
    
    # If we have some valid routes but fewer than 3, add fallbacks to reach 3
    if valid_routes:
        for route in fallback_routes:
            if route not in valid_routes and len(valid_routes) < 3:
                # Only add fallback routes that don't use Ship if Ship isn't viable
                if not ship_viable and "Ship" not in route:
                    valid_routes.append(route)
                elif ship_viable:
                    valid_routes.append(route)
        return valid_routes[:3]
    else:
        # If we have no valid routes, return appropriate fallbacks
        return fallback_routes
