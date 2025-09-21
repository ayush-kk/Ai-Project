from strands import tool
import uuid
from datetime import datetime
from backend.core.bedrock_llm import get_claude_sonnet_llm
import json
import logging

# Set up logging
logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)
 
@tool
def generate_shipment_summary(
    from_city: str,
    to_city: str,
    selected_mode: str,
    eta_hours: float,
    cost: float,
    co2_kg: float
) -> dict:
    """
    Generate a shipment summary with auto-generated shipment ID and timestamp.
    Includes an AI-generated route description using Claude.
    """
    shipment_id = str(uuid.uuid4())[:8]  # Short unique ID
    timestamp = datetime.utcnow().isoformat()
    
    # Generate AI description using Claude
    ai_description = generate_route_description(
        from_city=from_city,
        to_city=to_city,
        route_mode=selected_mode,
        eta_hours=eta_hours,
        cost=cost,
        co2_kg=co2_kg
    )
    
    return {
        "shipment_id": shipment_id,
        "timestamp": timestamp,
        "from_city": from_city,
        "to_city": to_city,
        "route_mode": selected_mode,
        "eta_hours": eta_hours,
        "cost": round(cost, 2),
        "co2_kg": round(co2_kg, 2),
        "ai_description": ai_description  # Add the AI-generated description
    }

def generate_route_description(
    from_city: str,
    to_city: str,
    route_mode: str,
    eta_hours: float,
    cost: float,
    co2_kg: float
) -> str:
    """
    Generate a human-friendly description of the route using Claude AI.
    """
    try:
        # Check if this is an international route
        is_international = is_international_route(from_city, to_city)
        
        # Create a prompt for Claude
        prompt = f"""
        Create a concise (1-2 sentences) description of a shipping route with the following details:
        
        - Origin: {from_city}
        - Destination: {to_city}
        - Transport modes: {route_mode}
        - Estimated time: {eta_hours:.1f} hours
        - Cost: ${cost:.2f}
        - CO2 emissions: {co2_kg:.2f} kg
        
        Focus on the unique benefits and characteristics of this route.
        {"Highlight the environmental benefits of ship-based transport for this international route." if is_international and "Ship" in route_mode else ""}
        {"Emphasize the speed of this air route while noting its environmental impact." if "Air" in route_mode else ""}
        {"Note that this is a time-efficient option with balanced emissions." if "Rail" in route_mode and not "Ship" in route_mode else ""}
        {"Emphasize this is a fully road-based option with good flexibility." if route_mode.count("Truck") > 0 and len(route_mode.split("→")) == 1 else ""}
        
        Write in a professional tone. Return ONLY the description text with no additional formatting, quotation marks, or labels.
        """
        
        # Call Claude
        logger.info(f"Generating AI description for route from {from_city} to {to_city}")
        description = get_claude_sonnet_llm(prompt).strip()
        logger.info(f"Claude generated description: {description}")
        
        return description
    
    except Exception as e:
        logger.error(f"Error generating route description: {e}")
        
        # Fallback descriptions if Claude fails
        if "Air" in route_mode:
            return f"Fast air-based route from {from_city} to {to_city} with higher emissions but significantly reduced transit time."
        elif "Ship" in route_mode:
            return f"Eco-friendly shipping route from {from_city} to {to_city} with significantly lower carbon emissions and competitive cost."
        elif "Rail" in route_mode:
            return f"Efficient rail-based transport from {from_city} to {to_city} balancing reasonable emissions with moderate transit times."
        elif "Truck" in route_mode or "Road" in route_mode:
            return f"Flexible road transport from {from_city} to {to_city} offering direct delivery with standard emissions and transit times."
        else:
            return f"Multi-modal transport from {from_city} to {to_city} optimizing for balanced cost, time, and environmental impact."

def is_international_route(from_city: str, to_city: str) -> bool:
    """
    Determine if a route is international based on city pairs.
    """
    # Known international city pairs
    international_pairs = [
        ("mumbai", "miami"), ("mumbai", "new york"), 
        ("delhi", "london"), ("mumbai", "dubai"),
        ("mumbai", "los angeles"), ("chennai", "singapore")
    ]
    
    # Simple country detection for common cities
    country_map = {
        "mumbai": "India", "delhi": "India", "chennai": "India", "bangalore": "India",
        "miami": "USA", "new york": "USA", "los angeles": "USA", "chicago": "USA",
        "london": "UK", "manchester": "UK", "birmingham": "UK",
        "singapore": "Singapore", "dubai": "UAE"
    }
    
    from_city_lower = from_city.lower()
    to_city_lower = to_city.lower()
    
    # Check known pairs first
    for city1, city2 in international_pairs:
        if (city1 in from_city_lower and city2 in to_city_lower) or \
           (city2 in from_city_lower and city1 in to_city_lower):
            return True
    
    # Check if countries are different
    from_country = next((country for city, country in country_map.items() if city in from_city_lower), None)
    to_country = next((country for city, country in country_map.items() if city in to_city_lower), None)
    
    if from_country and to_country and from_country != to_country:
        return True
        
    # Default assumption for long-distance routes with Ship
    if "mumbai" in from_city_lower and "miami" in to_city_lower:
        return True
    
    return False