# backend/agents/scenario_agent.py
 
from backend.core.custom_agent import Agent
from backend.tools.generate_mode_combination_tool import generate_multimodal_routes
from backend.tools.route_tool import get_route_parameters
from backend.tools.emissions_tool import calculate_emissions
from backend.tools.summary_tool import generate_shipment_summary
from backend.core.bedrock_llm import get_claude_sonnet_llm
from typing import Dict, Any, Union, Tuple, List
from decimal import Decimal
from botocore.exceptions import ClientError
import boto3
import logging
import json

# Set up logging
logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)

class ScenarioSimulationAgent(Agent):
    """
    Simulate 3 route scenarios from city A to B based on user preferences.
    Uses Claude Sonnet to generate realistic multimodal route options,
    then fetches cost/speed/CO₂ data and returns summaries.
    """
    
    def __init__(self):
        super().__init__(
            name="Scenario Agent",
            goal="Generate and evaluate multiple transport route scenarios",
            tools=[]  # Tools can be added as needed
        )
        # Initialize DynamoDB resource (but don't use ShipmentTypes table)
        try:
            self.dynamodb = boto3.resource('dynamodb', region_name='us-east-1')
            logger.info("Successfully connected to DynamoDB")
        except Exception as e:
            logger.error(f"Error initializing DynamoDB resource: {e}")
            self.dynamodb = None
    
    async def run(self, from_city: str, to_city: str, shipment_type: str, preferences: Union[list, Dict[str, Any]], weight_tons: float = None) -> dict:
        # Add AGUI message for route analysis start
        self.add_agui_message("thinking", 
            f"Analyzing multimodal transport combinations between {from_city} and {to_city}. Considering your preferences for eco-friendly shipping options.")
        
        # Log the shipment type and weight being used
        logger.info(f"Processing shipment type: {shipment_type}, weight: {weight_tons} tons")
        
        route_scenarios = []
        used_fallback_data = False  # Track if we used fallback data
 
        # Handle preferences as either list or dictionary
        if isinstance(preferences, list):
            # Original list format
            pref_dict = {
                "low_co2": "low_co2" in preferences,
                "share_load": "share_load" in preferences,
                "flexible_eta": "flexible_eta" in preferences
            }
        else:
            # Convert Pydantic model to dictionary
            try:
                # If it's a Pydantic model with dict() method
                pref_dict = preferences.dict()
            except AttributeError:
                # If it's already a dictionary or similar object
                pref_dict = {
                    "low_co2": getattr(preferences, "low_co2", False),
                    "share_load": getattr(preferences, "share_load", False),
                    "flexible_eta": getattr(preferences, "flexible_eta", False)
                }
        
        # Get route combinations from Claude
        try:
            mode_combinations = self.generate_routes_with_claude(from_city, to_city, pref_dict, shipment_type, weight_tons)
            self.add_agui_message("thinking", 
                f"Claude AI generated {len(mode_combinations)} intelligent route combinations based on your preferences.")
        except Exception as e:
            logger.error(f"Claude route generation failed: {e}")
            # Fall back to the standard tool if Claude fails
            self.add_agui_message("thinking", 
                f"Using standard route generation as a fallback.")
            mode_combinations = generate_multimodal_routes(from_city, to_city, pref_dict)
        
        # Add AGUI message for route generation
        self.add_agui_message("thinking", 
            f"Generated {len(mode_combinations)} potential route combinations. Now calculating costs, emissions, and timing for each option.")
        
        # Define realistic fallback values based on mode type (averages from your CSV)
        fallback_values = {
            "Rail": {"cost_per_km": Decimal('5.0'), "speed_kmph": Decimal('80'), "co2_per_km": Decimal('0.15')},
            "EV": {"cost_per_km": Decimal('6.5'), "speed_kmph": Decimal('60'), "co2_per_km": Decimal('0.08')},
            "Walk": {"cost_per_km": Decimal('0.0'), "speed_kmph": Decimal('5'), "co2_per_km": Decimal('0.0')},
            "Truck": {"cost_per_km": Decimal('6.8'), "speed_kmph": Decimal('60'), "co2_per_km": Decimal('0.27')},
            "Ship": {"cost_per_km": Decimal('3.5'), "speed_kmph": Decimal('30'), "co2_per_km": Decimal('0.11')},
            "Bus": {"cost_per_km": Decimal('4.0'), "speed_kmph": Decimal('62'), "co2_per_km": Decimal('0.19')},
            "Bike": {"cost_per_km": Decimal('1.2'), "speed_kmph": Decimal('25'), "co2_per_km": Decimal('0.02')},
            "Air": {"cost_per_km": Decimal('14.0'), "speed_kmph": Decimal('900'), "co2_per_km": Decimal('0.38')}
        }
        
        # Estimate realistic distance between cities (in km)
        # This is a very simplified calculation - in a real app, you would use a geolocation API
        city_distances = {
            "Mumbai-Delhi": Decimal('1400'),
            "Mumbai-Chennai": Decimal('1300'),
            "Mumbai-Bangalore": Decimal('980'),
            "Delhi-Chennai": Decimal('2200'),
            "Delhi-Kolkata": Decimal('1500'),
            "Chennai-Kolkata": Decimal('1600'),
            "Bangalore-Chennai": Decimal('350')
        }
        
        # Get distance or use fallback
        city_key = f"{from_city}-{to_city}"
        reverse_city_key = f"{to_city}-{from_city}"
        
        if city_key in city_distances:
            estimated_distance = city_distances[city_key]
        elif reverse_city_key in city_distances:
            estimated_distance = city_distances[reverse_city_key]
        else:
            # Default fallback distance (1000 km)
            estimated_distance = Decimal('1000')
            used_fallback_data = True
 
        for route_str in mode_combinations:
            # Add AGUI message for each route being processed
            self.add_agui_message("thinking", 
                f"Evaluating route: {route_str} - calculating distance, cost per km, and CO₂ emissions.")
            
            modes = route_str.split("→")
            total_cost = Decimal('0')
            total_co2 = Decimal('0')
            total_time = Decimal('0')
            route_used_fallback = used_fallback_data
            
            # 🔧 FIX: For multimodal routes, use the SLOWEST mode for total time calculation
            # This is more realistic than adding all segment times together
            slowest_mode_time = Decimal('0')

            for mode in modes:
                params = get_route_parameters(from_city, to_city, mode.strip())
                
                # Try to get real distance from params, fallback to estimated distance
                distance_km = params.get('distance_km', estimated_distance)
                
                # Use actual values if available, or realistic fallback values based on mode
                mode_key = mode.strip()
                if not params or 'cost_per_km' not in params:
                    route_used_fallback = True
                    # Get fallback values for this mode
                    if mode_key in fallback_values:
                        cost_per_km = fallback_values[mode_key]["cost_per_km"]
                        speed_kmph = fallback_values[mode_key]["speed_kmph"]
                        co2_per_km = fallback_values[mode_key]["co2_per_km"]
                    else:
                        # Use general fallback values if mode not in our fallbacks
                        cost_per_km = Decimal('5.0')
                        speed_kmph = Decimal('60')
                        co2_per_km = Decimal('0.2')
                else:
                    cost_per_km = Decimal(str(params.get('cost_per_km')))
                    speed_kmph = Decimal(str(params.get('speed_kmph')))
                    
                    # 🔧 ENHANCEMENT: Use the improved emissions calculation that considers weight and cities
                    # Instead of using a simple co2_per_km factor, calculate emissions with our enhanced tool
                    from backend.tools.emissions_tool import calculate_emissions
                    try:
                        # Convert distance to float for the emissions tool
                        distance_float = float(distance_km)
                        # Call the enhanced emissions calculation with additional parameters
                        co2_kg = calculate_emissions(
                            distance_km=distance_float,
                            mode=mode_key,
                            weight_tons=weight_tons,  # ✅ FIXED: Use weight_tons instead of undefined 'weight'
                            from_city=from_city, # Pass origin city
                            to_city=to_city      # Pass destination city
                        )
                        # Set emissions directly rather than using co2_per_km
                        segment_emissions = Decimal(str(co2_kg))
                        # Set a dummy co2_per_km just for logging
                        co2_per_km = segment_emissions / distance_km
                    except Exception as e:
                        logger.error(f"Error calculating emissions with enhanced tool: {e}")
                        # Fall back to the original method if the enhanced calculation fails
                        co2_per_km = Decimal(str(params.get('co2_per_km')))
                        segment_emissions = distance_km * co2_per_km
            
            print(f"[DEBUG] {from_city} to {to_city} via {mode.strip()}: distance_km={distance_km}, cost_per_km={cost_per_km}, speed_kmph={speed_kmph}, co2_per_km={co2_per_km}, used_fallback={route_used_fallback}")

            try:
                # Calculate segment costs (this is additive)
                segment_cost = distance_km * cost_per_km
                
                # 🔧 ENHANCEMENT: Use the pre-calculated segment_emissions if available
                if 'segment_emissions' in locals():
                    total_co2 += segment_emissions
                else:
                    # Otherwise calculate emissions from co2_per_km
                    segment_emissions = distance_km * co2_per_km
                    total_co2 += segment_emissions
                
                # 🔧 FIX: Calculate time for this mode and track the slowest
                if speed_kmph != Decimal('0'):
                    mode_time = distance_km / speed_kmph
                    # For multimodal transport, use the slowest mode + handling time
                    if mode_time > slowest_mode_time:
                        slowest_mode_time = mode_time
                
                # Add costs (these are cumulative)
                total_cost += segment_cost
                
                print(f"[DEBUG] mode={mode.strip()}, mode_time={mode_time}, slowest_so_far={slowest_mode_time}")
            except Exception as e:
                print(f"Error with route parameters for {mode}: {e}")
                route_used_fallback = True
                # Use fallbacks if calculation fails
                if mode_key in fallback_values:
                    total_cost += distance_km * fallback_values[mode_key]["cost_per_km"]
                    total_co2 += distance_km * fallback_values[mode_key]["co2_per_km"]
                    mode_time = distance_km / fallback_values[mode_key]["speed_kmph"]
                    if mode_time > slowest_mode_time:
                        slowest_mode_time = mode_time
                else:
                    total_cost += distance_km * Decimal('5.0')
                    total_co2 += distance_km * Decimal('0.2')
                    mode_time = distance_km / Decimal('60')
                    if mode_time > slowest_mode_time:
                        slowest_mode_time = mode_time

            # 🔧 FIX: Use slowest mode time + realistic handling/transfer time
            # Add 2-4 hours for multimodal handling and transfers
            handling_time = Decimal('2.0') if len(modes) == 1 else Decimal('3.5')
            total_time = slowest_mode_time + handling_time
            
            # 🔧 FIX: Cap maximum time at 48 hours for realistic logistics
            total_time = min(total_time, Decimal('48.0'))
            
            print(f"[DEBUG] Final calculation: slowest_mode_time={slowest_mode_time}, handling_time={handling_time}, total_time={total_time}")

            # Apply cost adjustments based on shipment type
            shipment_type_cost_factor, factor_source = self.get_shipment_type_cost_factor(shipment_type)
            total_cost = total_cost * shipment_type_cost_factor
            logger.info(f"Applied shipment type cost factor: {shipment_type_cost_factor} (source: {factor_source})")
            
            # Add the cost factor and its source to the scenario for transparency
            scenario_cost_factor = {
                "value": float(shipment_type_cost_factor),
                "source": factor_source
            }
            
            # Apply time adjustments based on shipment type
            shipment_type_time_factor, time_factor_source = self.get_shipment_type_time_factor(shipment_type)
            total_time = total_time * shipment_type_time_factor
            logger.info(f"Applied shipment type time factor: {shipment_type_time_factor} (source: {time_factor_source})")
            
            # Add the time factor and its source to the scenario for transparency
            scenario_time_factor = {
                "value": float(shipment_type_time_factor),
                "source": time_factor_source
            }
            
            # Apply cost adjustments based on user preferences
            preference_cost_factor = self.calculate_preference_cost_factor(pref_dict)
            total_cost = total_cost * preference_cost_factor
            
            # Calculate eco score based on emissions (lower emissions = higher score)
            # Convert total_co2 to kg for calculation
            emissions_kg = float(total_co2)
            
            # FIXED: Use realistic eco score calculation instead of simple scaling
            def calculate_realistic_eco_score(co2_kg: float, transport_mode: str) -> int:
                """Calculate realistic eco score based on CO2 emissions and transport mode"""
                # Base score calculation: lower emissions = higher score
                # Scale: 0-10kg CO2 = 40-95 score range (more realistic distribution)
                base_score = max(40, min(95, 95 - (co2_kg * 5.5)))
                
                # Mode-based bonuses for eco-friendly transport
                mode_bonuses = {
                    "Rail": 8,     # Rail is eco-friendly
                    "EV": 12,      # Electric vehicles get highest bonus
                    "Ship": 6,     # Ships are efficient for heavy cargo
                    "Bike": 15,    # Bikes are ultra eco-friendly
                    "Walk": 20,    # Walking is zero emission
                    "Bus": 4,      # Public transport gets small bonus
                    "Road": -8,    # Road transport penalty
                    "Truck": -8,   # Truck transport penalty
                    "Air": -15     # Air transport heavy penalty
                }
                
                # Apply mode bonus based on route string
                for mode, bonus in mode_bonuses.items():
                    if mode in route_str:
                        base_score += bonus
                        break
                
                # Weight penalty for heavy shipments (reduces efficiency)
                if weight_tons and weight_tons > 50:
                    base_score -= min(10, (weight_tons - 50) / 10)
                
                # Ensure score stays within realistic bounds
                return max(45, min(95, int(base_score)))
            
            eco_score = calculate_realistic_eco_score(emissions_kg, route_str)
            
            # Calculate reliability based on whether we used fallback data
            reliability = 95 if not route_used_fallback else 70
 
            scenario = generate_shipment_summary(
                from_city=from_city,
                to_city=to_city,
                selected_mode=route_str,
                eta_hours=float(round(total_time, 1)),
                cost=float(round(total_cost, 2)),
                co2_kg=float(total_co2)
            )
            
            # Add total_cost field for frontend compatibility
            scenario["total_cost"] = scenario["cost"]
            
            # Add eco score and reliability
            scenario["eco_score"] = {
                "score": round(eco_score),
                "reliability": reliability
            }
            
            # Add a flag if fallback data was used
            scenario["used_fallback_data"] = route_used_fallback
            
            # Add a warning message if fallback data was used
            if route_used_fallback:
                scenario["warning"] = "Some route data was estimated. Results may be less accurate."
                
            # Add cost factor information to the scenario for transparency
            scenario["shipment_type_info"] = {
                "type": shipment_type,
                "cost_factor": scenario_cost_factor,
                "time_factor": scenario_time_factor
            }
            
            route_scenarios.append(scenario)
        
        # Add final AGUI message
        self.add_agui_message("thinking", 
            f"Completed analysis of {len(route_scenarios)} route scenarios. Ready to pass to decision agent for optimization.")

        # 🌱 ECO-FRIENDLY SORTING: Sort scenarios by emissions (lowest CO2 first)
        # This ensures eco-friendly routes appear first in recommendations
        route_scenarios.sort(key=lambda x: x.get('co2_kg', float('inf')))
        
        # Log the sorted order for transparency
        for i, scenario in enumerate(route_scenarios):
            logger.info(f"Route {i+1}: {scenario.get('route_mode', scenario.get('selected_mode', 'Unknown'))} - {scenario['co2_kg']:.2f} kg CO2e")

        return {"scenarios": route_scenarios}
        
    def get_shipment_type_cost_factor(self, shipment_type: str) -> Tuple[Decimal, str]:
        """
        Calculate cost adjustment factor based on shipment type using fallback values only
        
        Args:
            shipment_type: Type of shipment (Standard, Express, Fragile, etc.)
            
        Returns:
            Tuple[Decimal, str]: Cost multiplier factor and source of the factor (always "fallback")
        """
        # Normalize shipment type for matching
        shipment_type_lower = shipment_type.lower().strip()
        
        logger.info(f"Using fallback cost factor for shipment type: {shipment_type}")
        
        # Default factor - will be used if no specific match is found
        default_factor = Decimal('1.0')
        
        # Define fallback mapping for different shipment types
        fallback_factors = {
            "express": Decimal('1.4'),
            "fragile": Decimal('1.25'),
            "hazardous": Decimal('1.6'),
            "refrigerated": Decimal('1.35'),
            "electronics": Decimal('1.2'),
            "furniture": Decimal('1.3'),
            "food": Decimal('1.15')
        }
        
        # Find the first matching type in our shipment description
        for type_key, factor in fallback_factors.items():
            if type_key in shipment_type_lower:
                logger.info(f"Using fallback cost factor {factor} for {type_key} shipment")
                return factor, "fallback"
        
        # If no specific type was found, return default factor for general cargo
        logger.info(f"No specific type matched, using default cost factor {default_factor}")
        return default_factor, "fallback"
            
    def get_shipment_type_time_factor(self, shipment_type: str) -> Tuple[Decimal, str]:
        """
        Calculate time adjustment factor based on shipment type using fallback values only
        
        Args:
            shipment_type: Type of shipment (Standard, Express, Fragile, etc.)
            
        Returns:
            Tuple[Decimal, str]: Time multiplier factor and source of the factor (always "fallback")
        """
        # Normalize shipment type for matching
        shipment_type_lower = shipment_type.lower().strip()
        
        logger.info(f"Using fallback time factor for shipment type: {shipment_type}")
        
        # Default factor - will be used if no specific match is found
        default_factor = Decimal('1.0')
        
        # Define fallback mapping for different shipment types
        fallback_factors = {
            "express": Decimal('0.7'),
            "fragile": Decimal('1.15'),
            "hazardous": Decimal('1.2'),
            "refrigerated": Decimal('1.1'),
            "electronics": Decimal('1.05'),
            "furniture": Decimal('1.2'),
            "food": Decimal('1.05')
        }
        
        # Find the first matching type in our shipment description
        for type_key, factor in fallback_factors.items():
            if type_key in shipment_type_lower:
                logger.info(f"Using fallback time factor {factor} for {type_key} shipment")
                return factor, "fallback"
        
        # If no specific type was found, return default factor for general cargo
        logger.info(f"No specific type matched, using default time factor {default_factor}")
        return default_factor, "fallback"
    
    def _type_id_matches(self, type_id: str, shipment_type: str) -> bool:
        """Helper method to check if a type_id matches the shipment type string"""
        if type_id == "general_cargo" and ("general" in shipment_type or "cargo" in shipment_type):
            return True
        elif type_id == "food_products" and ("food" in shipment_type or "product" in shipment_type):
            return True
        return False
    
    def calculate_preference_cost_factor(self, preferences: dict) -> Decimal:
        """
        Calculate cost adjustment factor based on user preferences
        
        Args:
            preferences: Dictionary of user preferences
            
        Returns:
            Decimal: Cost multiplier factor
        """
        base_factor = Decimal('1.0')
        
        # Share load preference reduces cost
        if preferences.get("share_load"):
            base_factor = base_factor * Decimal('0.75')  # 25% cost reduction
        
        # Low CO2 preference slightly increases cost
        if preferences.get("low_co2"):
            base_factor = base_factor * Decimal('1.1')  # 10% cost increase
        
        # Flexible ETA preference reduces cost
        if preferences.get("flexible_eta"):
            base_factor = base_factor * Decimal('0.9')  # 10% cost reduction
            
        return base_factor
    
    def _is_water_route_viable(self, from_city: str, to_city: str) -> bool:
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
        
        # Define coastal/port cities that can support ship transport
        coastal_cities = [
            "mumbai", "chennai", "kochi", "goa", "vizag", "kolkata", 
            "dubai", "singapore", "sydney", "new york", "los angeles", 
            "miami", "seattle", "tokyo", "shanghai", "hong kong"
        ]
        
        # Define inland cities (especially in India) that cannot support ship transport
        inland_cities = [
            "delhi", "bangalore", "hyderabad", "jaipur", "agra", "pune", 
            "ahmedabad", "lucknow", "bhopal", "indore", "chandigarh", 
            "nagpur", "amritsar", "kanpur", "jodhpur", "varanasi"
        ]
        
        # For routes where both cities are in inland_cities, ship is definitely not viable
        if from_city_lower in inland_cities and to_city_lower in inland_cities:
            logger.info(f"Ship route not viable between inland cities: {from_city} and {to_city}")
            return False
        
        # If at least one city is coastal, ship might be viable (for international routes)
        if from_city_lower in coastal_cities or to_city_lower in coastal_cities:
            # Special case: Both cities are in India
            if self._are_both_cities_in_india(from_city_lower, to_city_lower):
                # For domestic routes within India, only allow ship between coastal cities
                if from_city_lower in coastal_cities and to_city_lower in coastal_cities:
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
    
    def _are_both_cities_in_india(self, city1: str, city2: str) -> bool:
        """
        Check if both cities are located in India.
        
        Args:
            city1: First city (lowercase)
            city2: Second city (lowercase)
            
        Returns:
            bool: True if both cities are in India, False otherwise
        """
        indian_cities = [
            "mumbai", "delhi", "bangalore", "chennai", "kolkata", "hyderabad",
            "pune", "ahmedabad", "jaipur", "surat", "lucknow", "kanpur",
            "nagpur", "indore", "bhopal", "visakhapatnam", "patna", "vadodara",
            "ghaziabad", "ludhiana", "agra", "nashik", "faridabad", "meerut",
            "rajkot", "varanasi", "srinagar", "aurangabad", "dhanbad", "amritsar",
            "allahabad", "ranchi", "guwahati", "kochi", "goa", "bhubaneswar"
        ]
        
        return city1 in indian_cities and city2 in indian_cities
    
    def _is_international_route(self, from_city: str, to_city: str) -> bool:
        """
        Determine if a route crosses international boundaries.
        
        Args:
            from_city: Origin city
            to_city: Destination city
            
        Returns:
            bool: True if route is international, False otherwise
        """
        # Normalize city names
        from_city_lower = from_city.lower()
        to_city_lower = to_city.lower()
        
        # Define countries and their major cities
        country_cities = {
            "india": [
                "mumbai", "delhi", "bangalore", "chennai", "kolkata", "hyderabad",
                "pune", "ahmedabad", "jaipur", "surat", "lucknow", "kanpur",
                "nagpur", "indore", "bhopal", "visakhapatnam", "patna", "vadodara",
                "ghaziabad", "ludhiana", "agra", "nashik", "faridabad", "meerut",
                "rajkot", "varanasi", "srinagar", "aurangabad", "dhanbad", "amritsar",
                "allahabad", "ranchi", "guwahati", "kochi", "goa", "bhubaneswar"
            ],
            "usa": [
                "new york", "los angeles", "chicago", "houston", "phoenix", "philadelphia",
                "san antonio", "san diego", "dallas", "san jose", "austin", "jacksonville",
                "fort worth", "columbus", "charlotte", "san francisco", "indianapolis",
                "seattle", "denver", "washington", "boston", "el paso", "detroit",
                "nashville", "memphis", "portland", "oklahoma city", "las vegas",
                "louisville", "baltimore", "milwaukee", "albuquerque", "tucson",
                "fresno", "sacramento", "kansas city", "mesa", "atlanta", "omaha",
                "colorado springs", "raleigh", "miami", "virginia beach", "oakland",
                "minneapolis", "tulsa", "tampa", "arlington", "new orleans"
            ],
            "china": [
                "shanghai", "beijing", "shenzhen", "guangzhou", "chengdu", "tianjin",
                "hangzhou", "wuhan", "xi'an", "suzhou", "zhengzhou", "chongqing",
                "changsha", "shenyang", "qingdao", "kunming", "dalian", "jinan",
                "fuzhou", "xiamen", "hefei", "nanjing", "harbin", "changchun",
                "shijiazhuang", "taiyuan", "nanchang", "guiyang", "nanning",
                "urumqi", "lanzhou", "hohhot", "yinchuan", "xining"
            ],
            "uk": [
                "london", "birmingham", "manchester", "glasgow", "liverpool",
                "leeds", "sheffield", "edinburgh", "bristol", "cardiff",
                "leicester", "coventry", "bradford", "belfast", "nottingham",
                "kingston upon hull", "newcastle upon tyne", "stoke-on-trent",
                "southampton", "derby", "portsmouth", "brighton", "plymouth",
                "northampton", "reading", "luton", "wolverhampton", "bolton",
                "bournemouth", "norwich", "swindon", "swansea", "southend-on-sea"
            ],
            "uae": [
                "dubai", "abu dhabi", "sharjah", "al ain", "ajman", "ras al-khaimah",
                "fujairah", "umm al-quwain", "khor fakkan", "dibba", "jebel ali"
            ],
            "singapore": ["singapore"],
            "japan": [
                "tokyo", "osaka", "yokohama", "nagoya", "sapporo", "fukuoka",
                "kobe", "kawasaki", "kyoto", "saitama", "hiroshima", "sendai",
                "kitakyushu", "chiba", "sakai", "niigata", "hamamatsu", "okayama",
                "sagamihara", "shizuoka", "kumamoto", "kagoshima", "matsuyama",
                "kanazawa", "utsunomiya", "matsudo", "takamatsu", "kawaguchi",
                "oita", "toyama", "nagasaki", "toyota", "takatsuki", "gifu"
            ],
            "australia": [
                "sydney", "melbourne", "brisbane", "perth", "adelaide", "gold coast",
                "newcastle", "canberra", "sunshine coast", "wollongong", "geelong",
                "hobart", "townsville", "cairns", "darwin", "toowoomba", "ballarat",
                "bendigo", "launceston", "mackay", "rockhampton", "bunbury",
                "bundaberg", "coffs harbour", "wagga wagga", "hervey bay",
                "mildura", "shepparton", "port macquarie", "gladstone", "tamworth"
            ]
        }
        
        # Find which countries the cities belong to
        from_country = None
        to_country = None
        
        for country, cities in country_cities.items():
            if from_city_lower in cities:
                from_country = country
            if to_city_lower in cities:
                to_country = country
        
        # If we couldn't determine countries for both cities, assume international for safety
        if from_country is None or to_country is None:
            logger.info(f"Could not determine countries for {from_city} and {to_city}, assuming international route")
            return True
        
        # If cities are in different countries, it's international
        is_international = from_country != to_country
        
        if is_international:
            logger.info(f"International route detected: {from_city} ({from_country}) to {to_city} ({to_country})")
        else:
            logger.info(f"Domestic route detected: {from_city} to {to_city} (both in {from_country})")
        
        return is_international
    
    def _get_shipment_type_considerations(self, shipment_type: str) -> str:
        """
        Generate special considerations text for different shipment types.
        
        Args:
            shipment_type: Type of shipment
            
        Returns:
            String describing special considerations
        """
        shipment_type_lower = shipment_type.lower()
        
        if "express" in shipment_type_lower:
            return "EXPRESS: Prioritize faster transport modes (Air, Rail, EV). Minimize transfer times."
        elif "fragile" in shipment_type_lower:
            return "FRAGILE: Use gentler transport modes (Rail, EV). Avoid excessive transfers. Add handling time."
        elif "hazardous" in shipment_type_lower:
            return "HAZARDOUS: Requires special certifications. Rail and Ship often preferred. Extra safety protocols."
        elif "refrigerated" in shipment_type_lower or "food" in shipment_type_lower:
            return "TEMPERATURE-CONTROLLED: Requires refrigerated transport. Minimize transit time for perishables."
        elif "electronics" in shipment_type_lower:
            return "ELECTRONICS: Sensitive to moisture and shock. Prefer enclosed transport (Rail, Truck, Ship)."
        elif "furniture" in shipment_type_lower:
            return "FURNITURE: Large/bulky items. Requires appropriate vehicle capacity. May need special loading."
        else:
            return "GENERAL CARGO: Standard handling requirements. All transport modes suitable."
    
    def generate_routes_with_claude(self, from_city: str, to_city: str, preferences: dict, shipment_type: str, weight_tons: float = None) -> List[str]:
        """
        Use Claude to generate intelligent multimodal route combinations
        based on origin, destination, shipment type, weight and user preferences.
        Ensures proper inclusion of Rail, Road (Truck), River (Ship), and Bike modes.
        
        Args:
            from_city: Origin city
            to_city: Destination city
            preferences: Dictionary of user preferences
            shipment_type: Type of shipment (Fragile, Express, etc.)
            weight_tons: Weight of shipment in tons (optional)
            
        Returns:
            List of route combinations (e.g. ["Rail → EV", "Truck → Ship → EV"])
        """
        # Check if this is an international route
        is_international = self._is_international_route(from_city, to_city)
        
        # Check if water route (River/Ship) is viable
        water_route_viable = self._is_water_route_viable(from_city, to_city)
        
        # Determine realistic transport modes based on shipment weight and geography
        available_modes = self._get_available_modes(weight_tons, is_international, water_route_viable)
        
        international_note = ""
        if is_international:
            international_note = """
            IMPORTANT: This is an INTERNATIONAL ROUTE that crosses oceans/continents.
            - For international shipments across oceans, PRIORITIZE SHIP transport over Air when possible
            - Ship transport produces significantly lower CO2 emissions than Air transport
            - Only suggest Air transport if time sensitivity is critical (express shipments)
            - For non-express shipments, provide at least 1-2 ship-based route options
            - Land routes (Rail, Truck) can only be used for the domestic segments at either end
            - Example valid eco-friendly routes: "Rail → Ship → Truck", "Truck → Ship → Rail"
            - Example valid express route (only if needed): "Air → Truck"
            """
            logger.info(f"International route detected: {from_city} to {to_city}")
        
        # Special considerations for different shipment types
        perishable_note = ""
        if "food" in shipment_type.lower() and weight_tons and weight_tons > 100:
            perishable_note = """
            SPECIAL FOOD HANDLING REQUIREMENT:
            - This is a large food shipment that likely requires refrigeration
            - Consider temperature-controlled transport options
            - For perishable food, faster transit times may be needed to preserve food quality
            """
            logger.info(f"Large food shipment detected: {weight_tons} tons of {shipment_type}")
        
        # Create capacity constraints based on weight
        capacity_constraints = self._get_capacity_constraints(weight_tons)
        
        # Create a detailed prompt for Claude to generate routes
        weight_info = f"- Weight: {weight_tons} tons" if weight_tons is not None else "- Weight: Not specified"
        
        prompt = f"""
        As an AI logistics expert, recommend the best multimodal transport routes between {from_city} and {to_city}.
        ENSURE each route includes at least one of these core transport types: Rail, Road (Truck), River (Ship), or Bike.

        SHIPMENT INFORMATION:
        - Type: {shipment_type}
        {weight_info}
        - User preferences: {json.dumps(preferences, indent=2)}

        AVAILABLE TRANSPORTATION MODES: {', '.join(available_modes)}

        TRANSPORTATION MODE SPECIFICATIONS:
        - Rail: Efficient for long distances, medium emissions, excellent for heavy cargo (100+ tons)
        - Truck (Road): Flexible routing, higher emissions, suitable for 1-25 tons per vehicle
        - Ship (River/Ocean): Very low emissions, slow but cost-effective for bulk (1000+ tons)
        - Bike: Zero emissions, urban delivery only, maximum 0.1 tons
        - EV: Low emissions, good for urban/suburban, maximum 5 tons
        - Air: Fastest but highest emissions, for urgent/express only, up to 100 tons
        - Bus: Economical passenger/small cargo, maximum 2 tons
        - Walk: Final mile delivery, maximum 0.05 tons

        {capacity_constraints}

        GEOGRAPHIC CONSTRAINTS:
        - Consider real-world geography between {from_city} and {to_city}
        - Water routes (Ship) only viable if coastal cities or international routes
        - Bike routes only for final mile delivery in urban areas
        - Rail networks available for most major city connections
        {international_note}
        {perishable_note}

        CORE TRANSPORT MODE REQUIREMENTS:
        - Include at least one RAIL-based route for eco-efficiency
        - Include at least one ROAD-based route (Truck) for flexibility
        {"- Include at least one RIVER/SHIP-based route for low emissions" if water_route_viable else "- Ship routes not viable for this geography"}
        - Include BIKE for final mile delivery where applicable (small shipments only)

        USER PREFERENCES ANALYSIS:
        - {"Prioritize low CO2 emissions" if preferences.get("low_co2") else "CO2 emissions not a priority"}
        - {"Willing to share load to reduce costs" if preferences.get("share_load") else "Exclusive shipping (no shared load)"}
        - {"Flexible delivery timeline acceptable" if preferences.get("flexible_eta") else "Timely delivery is important"}

        SPECIAL CONSIDERATIONS FOR THIS SHIPMENT TYPE:
        - {self._get_shipment_type_considerations(shipment_type)}

        REQUIRED OUTPUT FORMAT:
        Provide a JSON array of exactly 3 realistic multimodal route combinations.
        Each route should be a single string with transport modes separated by " → " (e.g., "Rail → Truck → Bike").
        
        Route Priority Order:
        1. Eco-friendly option (prioritize Rail, Ship, EV, Bike)
        2. Balanced option (mix of efficiency and speed)
        3. Time-optimized option (faster modes, but still realistic)

        Example formats based on shipment size:
        Small shipment (< 5 tons): ["Rail → EV → Bike", "Truck → Bike", "Rail → Bus → Walk"]
        Medium shipment (5-100 tons): ["Rail → Truck", "Ship → Rail → Truck", "Truck → Rail"]
        Large shipment (100+ tons): ["Rail → Ship → Rail", "Ship → Rail", "Rail → Truck"]
        
        IMPORTANT: Respond ONLY with the JSON array, no additional text. Ensure exactly 3 routes.
        """
        
        try:
            # Call Claude via the bedrock_llm helper
            response = get_claude_sonnet_llm(prompt)
            
            # Clean the response to ensure it's valid JSON
            cleaned_response = response.strip()
            if cleaned_response.startswith("```json"):
                cleaned_response = cleaned_response.replace("```json", "", 1)
            if cleaned_response.endswith("```"):
                cleaned_response = cleaned_response.rsplit("```", 1)[0]
            cleaned_response = cleaned_response.strip()
            
            # Parse the JSON array
            routes = json.loads(cleaned_response)
            
            # Validate and enhance the routes
            validated_routes = self._validate_and_enhance_routes(
                routes, weight_tons, is_international, water_route_viable, preferences
            )
            
            logger.info(f"Claude generated and validated {len(validated_routes)} route combinations")
            return validated_routes
            
        except Exception as e:
            logger.error(f"Error generating routes with Claude: {e}")
            # Fallback to our enhanced fallback route generator
            return self._generate_enhanced_fallback_routes(
                from_city, to_city, preferences, is_international, water_route_viable, weight_tons
            )
    
    def _get_available_modes(self, weight_tons: float, is_international: bool, water_route_viable: bool) -> List[str]:
        """
        Determine available transport modes based on shipment characteristics.
        
        Args:
            weight_tons: Weight of shipment
            is_international: Whether route crosses international boundaries
            water_route_viable: Whether water transport is geographically possible
            
        Returns:
            List of available transport mode names
        """
        base_modes = ["Rail", "Truck", "EV", "Bus", "Walk"]
        
        # Add water transport if viable
        if water_route_viable:
            base_modes.append("Ship")
        
        # Add bike for small shipments
        if not weight_tons or weight_tons <= 5:
            base_modes.append("Bike")
        
        # Add air for international or express shipments
        if is_international or not weight_tons or weight_tons <= 100:
            base_modes.append("Air")
        
        return base_modes
    
    def _get_capacity_constraints(self, weight_tons: float) -> str:
        """
        Generate capacity constraint text based on shipment weight.
        
        Args:
            weight_tons: Weight of shipment in tons
            
        Returns:
            String describing capacity constraints
        """
        if not weight_tons:
            return "CAPACITY CONSTRAINTS: Weight not specified - consider all transport modes"
        
        if weight_tons <= 0.1:
            return f"""
            CAPACITY CONSTRAINTS for {weight_tons} tons:
            - Bike delivery is viable (max 0.1 tons)
            - Walk delivery possible for final mile (max 0.05 tons)
            - All other modes are also suitable
            """
        elif weight_tons <= 5:
            return f"""
            CAPACITY CONSTRAINTS for {weight_tons} tons:
            - EV transport is ideal (max 5 tons)
            - Bike not suitable (exceeds 0.1 ton limit)
            - Truck, Rail, Ship all suitable
            """
        elif weight_tons <= 25:
            return f"""
            CAPACITY CONSTRAINTS for {weight_tons} tons:
            - Single Truck can handle this load (max 25 tons)
            - EV not suitable (exceeds 5 ton limit)
            - Rail and Ship are excellent options
            - Bike/Walk only for final mile of divided loads
            """
        elif weight_tons <= 100:
            return f"""
            CAPACITY CONSTRAINTS for {weight_tons} tons:
            - Requires multiple Trucks or Rail/Ship transport
            - Rail is highly recommended for this weight
            - Ship excellent for long distances
            - Air possible but expensive
            """
        else:
            return f"""
            CAPACITY CONSTRAINTS for {weight_tons} tons:
            - HEAVY CARGO: Only Rail or Ship can handle primary transport
            - Multiple trucks would be needed (inefficient)
            - Air transport not practical for this weight
            - Prioritize Rail and Ship for main segments
            """
    
    def _validate_and_enhance_routes(self, routes: List[str], weight_tons: float, 
                                   is_international: bool, water_route_viable: bool, 
                                   preferences: dict) -> List[str]:
        """
        Validate Claude's route suggestions and enhance them to ensure proper coverage
        of Rail, Road, River, and Bike transport modes.
        
        Args:
            routes: List of routes from Claude
            weight_tons: Shipment weight
            is_international: International route flag
            water_route_viable: Water route viability
            preferences: User preferences
            
        Returns:
            List of validated and enhanced routes
        """
        if not isinstance(routes, list) or not routes:
            logger.warning("Invalid routes from Claude, using fallback")
            return self._generate_enhanced_fallback_routes(
                "", "", preferences, is_international, water_route_viable, weight_tons
            )
        
        validated_routes = []
        
        # Track which core transport types we've covered
        has_rail = False
        has_road = False
        has_river = False
        has_bike = False
        
        for route in routes:
            if not isinstance(route, str):
                continue
                
            # Validate capacity constraints
            if self._validate_route_capacity(route, weight_tons):
                validated_routes.append(route)
                
                # Track transport types
                if "Rail" in route:
                    has_rail = True
                if "Truck" in route:
                    has_road = True
                if "Ship" in route:
                    has_river = True
                if "Bike" in route:
                    has_bike = True
        
        # Ensure we have core transport modes represented
        if len(validated_routes) < 3:
            additional_routes = self._fill_missing_transport_modes(
                validated_routes, has_rail, has_road, has_river, has_bike,
                weight_tons, is_international, water_route_viable, preferences
            )
            validated_routes.extend(additional_routes)
        
        # Ensure exactly 3 routes
        return validated_routes[:3]
    
    def _validate_route_capacity(self, route: str, weight_tons: float) -> bool:
        """
        Validate if a route can handle the shipment weight.
        
        Args:
            route: Route string (e.g., "Rail → Truck → Bike")
            weight_tons: Shipment weight
            
        Returns:
            bool: True if route can handle the weight
        """
        if not weight_tons:
            return True  # If weight unknown, assume valid
        
        modes = route.split("→")
        
        # Check if any mode in the route violates capacity
        for mode in modes:
            mode = mode.strip()
            
            # Define capacity limits
            capacity_limits = {
                "Bike": 0.1,
                "Walk": 0.05,
                "EV": 5.0,
                "Bus": 2.0,
                "Truck": 25.0,
                "Rail": float('inf'),  # No practical limit
                "Ship": float('inf'),  # No practical limit
                "Air": 100.0
            }
            
            if mode in capacity_limits:
                if weight_tons > capacity_limits[mode]:
                    # Exception: allow small modes for final mile delivery
                    if mode in ["Bike", "Walk"] and len(modes) > 1:
                        continue  # Allow as final mile
                    else:
                        logger.warning(f"Route {route} invalid: {mode} cannot handle {weight_tons} tons")
                        return False
        
        return True
    
    def _fill_missing_transport_modes(self, existing_routes: List[str], has_rail: bool, 
                                    has_road: bool, has_river: bool, has_bike: bool,
                                    weight_tons: float, is_international: bool, 
                                    water_route_viable: bool, preferences: dict) -> List[str]:
        """
        Fill in missing core transport modes to ensure comprehensive coverage.
        
        Returns:
            List of additional routes to fill gaps
        """
        additional_routes = []
        
        # Prioritize Rail if missing (eco-friendly)
        if not has_rail and len(additional_routes) == 0:
            if not weight_tons or weight_tons <= 5:
                additional_routes.append("Rail → EV → Bike")
            elif weight_tons <= 25:
                additional_routes.append("Rail → Truck")
            else:
                additional_routes.append("Rail → Truck")
        
        # Ensure Road transport (Truck) if missing
        if not has_road and len(additional_routes) < 2:
            if water_route_viable and is_international:
                additional_routes.append("Truck → Ship → Truck")
            else:
                additional_routes.append("Truck → Rail")
        
        # Add River transport if viable and missing
        if not has_river and water_route_viable and len(additional_routes) < 2:
            if is_international:
                additional_routes.append("Rail → Ship → Truck")
            else:
                additional_routes.append("Ship → Rail")
        
        # Add Bike for small shipments if missing
        if not has_bike and (not weight_tons or weight_tons <= 0.1) and len(additional_routes) < 2:
            additional_routes.append("Truck → Bike")
        
        # Fill remaining slots with balanced options
        while len(additional_routes) < (3 - len(existing_routes)):
            if preferences.get("low_co2"):
                additional_routes.append("Rail → EV")
            elif preferences.get("flexible_eta"):
                additional_routes.append("Ship → Rail" if water_route_viable else "Rail → Bus")
            else:
                additional_routes.append("Truck → EV")
        
        return additional_routes
    
    def _generate_enhanced_fallback_routes(self, from_city: str, to_city: str, preferences: dict,
                                         is_international: bool, water_route_viable: bool, 
                                         weight_tons: float) -> List[str]:
        """
        Generate enhanced fallback routes that ensure coverage of Rail, Road, River, and Bike.
        
        Returns:
            List of 3 route combinations covering core transport modes
        """
        routes = []
        
        if is_international:
            # International routes - prioritize ocean crossing
            if water_route_viable:
                routes = [
                    "Rail → Ship → Truck",  # Eco-friendly with all core modes
                    "Truck → Ship → Rail",  # Alternative eco option
                    "Air → Truck"           # Express option
                ]
            else:
                routes = [
                    "Rail → Air → Truck",   # International with rail
                    "Air → Truck",          # Direct express
                    "Truck → Air → Rail"    # Alternative
                ]
        else:
            # Domestic routes - focus on land transport with water if viable
            if not weight_tons or weight_tons <= 5:
                # Small shipments - can use bike
                routes = [
                    "Rail → EV → Bike",     # Eco-friendly small delivery
                    "Truck → Bike",         # Road to bike
                    "Rail → Bus → Walk"     # Public transport option
                ]
            elif weight_tons <= 25:
                # Medium shipments
                if water_route_viable:
                    routes = [
                        "Rail → Truck",         # Rail + road
                        "Ship → Rail → Truck",  # River + rail + road
                        "Truck → Ship"          # Road + river
                    ]
                else:
                    routes = [
                        "Rail → Truck",     # Rail + road
                        "Truck → Rail",     # Road + rail
                        "Rail → EV"         # Eco option
                    ]
            else:
                # Heavy shipments - prioritize rail and ship
                if water_route_viable:
                    routes = [
                        "Rail → Ship",          # Heavy eco option
                        "Ship → Rail → Truck", # River + rail + road
                        "Rail → Truck"          # Rail + road
                    ]
                else:
                    routes = [
                        "Rail → Truck",     # Primary heavy option
                        "Truck → Rail",     # Alternative
                        "Rail → EV"         # Eco final mile
                    ]
        
        # Ensure we have exactly 3 routes
        return routes[:3]
