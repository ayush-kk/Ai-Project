# app/agents/decision_agent.py
 
from backend.core.custom_agent import Agent
from backend.tools.discounts_tool import apply_discount_rules
from backend.models.shipment import ShipmentRecord
from backend.services.dynamodb_services import store_shipment_record
from backend.core.bedrock_llm import get_claude_sonnet_llm
import json
 
class DecisionAgent(Agent):
    """
    Select the best route scenario based on preferences using Claude AI:
    - Uses Claude to intelligently rank and select optimal routes
    - Generates AI summaries for all route options
    - Ensures eco-friendly route selection when preferred
 
    Returns the selected route + applied discounts + AI summaries for all routes.
    """
    
    def __init__(self):
        super().__init__(
            name="Decision Agent",
            goal="Select optimal route using Claude AI and generate summaries for all routes",
            tools=[]
        )
    
    async def run(self, routes: list, user_email: str = "unknown@example.com", preferences = None, weight: float = 0.0) -> dict:
        # Create a preferences dict from the user_email for compatibility
        if preferences is None:
            preferences = {
                "user_email": user_email,
                "low_co2": True,  # Default preferences
                "share_load": False,
                "flexible_eta": False
            }
        else:
            # Handle both Pydantic model and dict preferences
            if hasattr(preferences, 'low_co2'):
                # It's a Pydantic model, access attributes directly
                preferences_dict = {
                    "user_email": user_email,
                    "low_co2": preferences.low_co2 or False,
                    "share_load": preferences.share_load or False,
                    "flexible_eta": preferences.flexible_eta or False
                }
                preferences = preferences_dict
            elif isinstance(preferences, dict):
                # It's already a dict, ensure user_email is included
                if "user_email" not in preferences:
                    preferences["user_email"] = user_email
            else:
                # Unknown type, use defaults
                preferences = {
                    "user_email": user_email,
                    "low_co2": False,
                    "share_load": False,
                    "flexible_eta": False
                }
        
        # If routes list is empty, return early
        if not routes:
            return {"selected": {}, "error": "No route scenarios were provided"}
        
        print(f"[DecisionAgent] Processing {len(routes)} routes with preferences: {preferences}")
        
        # **ENHANCED: Use Claude AI for route selection and summary generation**
        try:
            # Format all routes for Claude analysis with enhanced data
            routes_data = []
            for i, route in enumerate(routes):
                routes_data.append({
                    "id": i,
                    "from_city": route.get("from_city", "Unknown"),
                    "to_city": route.get("to_city", "Unknown"),
                    "route_mode": route.get("route_mode", ""),
                    "cost": route.get("cost", route.get("total_cost", 0.0)),
                    "eta_hours": route.get("eta_hours", 0.0),
                    "co2_kg": route.get("co2_kg", 0.0),
                    "eco_score": route.get("eco_score", {}).get("score", 75) if isinstance(route.get("eco_score"), dict) else route.get("eco_score", 75),
                    "reliability": route.get("eco_score", {}).get("reliability", 80) if isinstance(route.get("eco_score"), dict) else 80,
                    "description": route.get("description", f"Route via {route.get('route_mode', 'transport')}")
                })
            
            # Create comprehensive prompt for Claude with better instructions
            prompt = f"""
            You are an expert AI logistics consultant. Your task is to:
            1. **SELECT the BEST route** based on user preferences and shipment requirements
            2. **GENERATE concise, compelling summaries** for ALL routes
            3. **RANK all routes** by overall suitability
            
            USER PREFERENCES & CONTEXT:
            - Eco-Priority (Low CO2): {preferences.get("low_co2", False)}
            - Cost Optimization (Share Load): {preferences.get("share_load", False)}
            - Time Flexibility: {preferences.get("flexible_eta", False)}
            - Shipment Weight: {weight} kg
            
            AVAILABLE ROUTES:
            {json.dumps(routes_data, indent=2)}
            
            SELECTION STRATEGY:
            - If eco-priority is TRUE: PRIORITIZE routes with lowest CO2 emissions (must be in top 50% for CO2)
            - If cost optimization is TRUE: Weight cost heavily in decision
            - If time flexible is TRUE: Longer delivery times are acceptable for eco/cost benefits
            - Always consider eco_score and reliability in final decision
            - Balance all factors for the optimal choice
            
            SUMMARY REQUIREMENTS:
            - Keep summaries to 1-2 sentences maximum
            - Highlight each route's unique competitive advantage
            - Use engaging, professional language
            - Make each route sound appealing for its target use case
            
            Respond with VALID JSON only:
            {{
              "recommended_route_id": <selected_route_id>,
              "selection_reason": "<detailed explanation of why this route was chosen>",
              "confidence_score": <1-100 confidence in this selection>,
              "route_summaries": [
                {{
                  "route_id": 0,
                  "summary": "<compelling 1-2 sentence summary>",
                  "route_type": "<recommended|eco|budget|fast|alternative>",
                  "key_advantage": "<primary selling point>"
                }},
                {{
                  "route_id": 1,
                  "summary": "<compelling 1-2 sentence summary>",
                  "route_type": "<recommended|eco|budget|fast|alternative>",
                  "key_advantage": "<primary selling point>"
                }},
                {{
                  "route_id": 2,
                  "summary": "<compelling 1-2 sentence summary>",
                  "route_type": "<recommended|eco|budget|fast|alternative>",
                  "key_advantage": "<primary selling point>"
                }}
              ],
              "ranking": [<route_ids_in_preference_order>],
              "analysis": {{
                "eco_best": <route_id_with_lowest_co2>,
                "cost_best": <route_id_with_lowest_cost>,
                "speed_best": <route_id_with_fastest_delivery>
              }}
            }}
            
            Ensure ALL routes get summaries that make them sound attractive for their intended use case.
            """
            
            print(f"[DecisionAgent] Requesting enhanced Claude AI route analysis...")
            claude_response = get_claude_sonnet_llm(prompt)
            
            # Parse Claude's response with better error handling
            try:
                ai_analysis = json.loads(claude_response)
            except json.JSONDecodeError as e:
                print(f"[DecisionAgent] JSON parsing failed: {e}")
                print(f"[DecisionAgent] Raw Claude response: {claude_response[:500]}...")
                raise Exception("Claude returned invalid JSON")
            
            # Extract Claude's enhanced recommendations
            recommended_id = ai_analysis.get("recommended_route_id", 0)
            selection_reason = ai_analysis.get("selection_reason", "Selected based on optimal balance of factors")
            confidence_score = ai_analysis.get("confidence_score", 85)
            route_summaries = ai_analysis.get("route_summaries", [])
            ranking = ai_analysis.get("ranking", list(range(len(routes))))
            analysis = ai_analysis.get("analysis", {})
            
            print(f"[DecisionAgent] ✅ Claude selected route {recommended_id} (confidence: {confidence_score}%)")
            print(f"[DecisionAgent] Selection reason: {selection_reason}")
            
            # Apply enhanced summaries to all routes
            for i, route in enumerate(routes):
                # Find the matching summary from Claude's response
                route_summary_data = next((rs for rs in route_summaries if rs.get("route_id") == i), None)
                
                if route_summary_data:
                    route["ai_summary"] = route_summary_data.get("summary", "Efficient logistics solution")
                    route["route_type"] = route_summary_data.get("route_type", "alternative")
                    route["key_advantage"] = route_summary_data.get("key_advantage", "Reliable transport")
                else:
                    # Enhanced fallback summary if Claude didn't provide one for this route
                    route["ai_summary"] = self._generate_fallback_summary(route, i)
                    route["route_type"] = "alternative"
                    route["key_advantage"] = "Reliable service"
            
            # Get the recommended route with validation
            if 0 <= recommended_id < len(routes):
                best_scenario = routes[recommended_id]
                best_scenario["ai_explanation"] = selection_reason
                best_scenario["claude_selected"] = True
                best_scenario["confidence_score"] = confidence_score
                best_scenario["claude_analysis"] = analysis
            else:
                # Fallback if Claude's selection is invalid
                print(f"[DecisionAgent] Invalid route ID {recommended_id} from Claude, using fallback selection")
                best_scenario = self._fallback_route_selection(routes, preferences)
                best_scenario["ai_explanation"] = "Selected using fallback logic due to invalid Claude response"
                best_scenario["claude_selected"] = False
            
        except Exception as e:
            print(f"[DecisionAgent] Claude AI selection failed: {e}")
            print(f"[DecisionAgent] Using enhanced algorithmic fallback selection...")
            
            # **ENHANCED FALLBACK: Better algorithmic selection with summaries**
            best_scenario = self._fallback_route_selection(routes, preferences)
            
            # **Generate enhanced fallback summaries for all routes**
            for i, route in enumerate(routes):
                route["ai_summary"] = self._generate_fallback_summary(route, i, is_recommended=(route == best_scenario))
                route["route_type"] = self._determine_route_type(route, i, is_recommended=(route == best_scenario))
                route["key_advantage"] = self._determine_key_advantage(route)
        
        # **ENHANCED SAFETY CHECKS: Ensure eco preferences are respected**
        if preferences.get("low_co2", False):
            best_scenario = self._validate_eco_selection(routes, best_scenario)
        
        # **Apply discounts to the selected route**
        best_scenario_with_discount = apply_discount_rules(best_scenario, preferences)
        
        # Mark the best scenario as recommended
        best_scenario_with_discount["is_recommended"] = True
        
        # **Ensure all routes have the required summary fields**
        for route in routes:
            if "ai_summary" not in route:
                route["ai_summary"] = "Efficient logistics solution for your shipment"
            if "route_type" not in route:
                route["route_type"] = "alternative"
            if "key_advantage" not in route:
                route["key_advantage"] = "Reliable transport"
        
        # **Store shipment record**
        self._store_shipment_record(best_scenario_with_discount, user_email, weight)
        
        print(f"[DecisionAgent] ✅ Completed enhanced route selection and summary generation for all {len(routes)} routes")
        return {
            "selected": best_scenario_with_discount,
            "all_routes": routes,  # Return all routes with their AI summaries
            "claude_analysis": {
                "used_claude": best_scenario_with_discount.get("claude_selected", False),
                "selection_reason": best_scenario_with_discount.get("ai_explanation", ""),
                "confidence_score": best_scenario_with_discount.get("confidence_score", 0),
                "total_routes_analyzed": len(routes)
            }
        }
    
    def _fallback_route_selection(self, routes: list, preferences: dict) -> dict:
        """Enhanced fallback route selection logic"""
        if preferences.get("low_co2", False):
            # Sort by CO2 and select the lowest
            routes_by_co2 = sorted(routes, key=lambda r: r.get("co2_kg", float('inf')))
            best_scenario = routes_by_co2[0]
            best_scenario["ai_explanation"] = f"Selected for lowest CO2 emissions ({best_scenario.get('co2_kg', 0):.2f}kg) to match your eco-friendly preference"
            print(f"[DecisionAgent] Eco mode: Selected route with {best_scenario.get('co2_kg', 0)}kg CO2")
        else:
            # Use enhanced balanced scoring
            def enhanced_score_route(route):
                score = 0
                # Higher eco score is better (40% weight)
                eco_score = route.get("eco_score", {}).get("score", 75) if isinstance(route.get("eco_score"), dict) else route.get("eco_score", 75)
                score += eco_score * 0.4
                
                # Lower cost is better (30% weight)
                cost = route.get("cost", route.get("total_cost", 1000))
                cost_score = max(0, 100 - (cost / 100))
                score += cost_score * 0.3
                
                # Lower CO2 is better (30% weight)
                co2 = route.get("co2_kg", 5)
                co2_score = max(0, 100 - (co2 * 10))
                score += co2_score * 0.3
                
                return score
            
            best_scenario = max(routes, key=enhanced_score_route)
            best_scenario["ai_explanation"] = "Selected for optimal balance of eco-friendliness, cost efficiency, and reliable delivery performance"
        
        return best_scenario
    
    def _generate_fallback_summary(self, route: dict, index: int, is_recommended: bool = False) -> str:
        """Generate enhanced fallback summaries when Claude is unavailable - ensures at least 2 lines"""
        co2 = route.get("co2_kg", 0)
        cost = route.get("cost", route.get("total_cost", 0))
        eta = route.get("eta_hours", 0)
        mode = route.get("route_mode", "multimodal transport")
        eco_score = route.get("eco_score", {}).get("score", 75) if isinstance(route.get("eco_score"), dict) else route.get("eco_score", 75)
        from_city = route.get("from_city", "Origin")
        to_city = route.get("to_city", "Destination")
        
        if is_recommended:
            return f"⭐ This AI-selected optimal route combines {mode} transport to deliver the perfect balance of environmental sustainability, cost efficiency, and reliable delivery performance. Advanced logistics algorithms have identified this as the superior choice across all critical metrics, ensuring maximum value for your {from_city} to {to_city} shipment while maintaining our commitment to eco-friendly operations."
        elif co2 < 2.0:
            return f"🌱 This eco-champion route achieves exceptional environmental performance with ultra-low emissions of only {co2:.1f}kg CO2 using sustainable {mode} transport methods. By selecting this green logistics solution, you're contributing to carbon footprint reduction while maintaining reliable delivery standards and supporting environmentally responsible shipping practices for your {from_city} to {to_city} journey."
        elif cost < 6000:
            return f"💰 This budget-smart transportation option delivers outstanding economic value at just ${cost:.0f}, utilizing efficient {mode} logistics to maximize cost savings without compromising service quality. Our cost optimization algorithms have configured this route to provide exceptional affordability while ensuring reliable delivery performance and maintaining reasonable environmental standards for your shipment."
        elif eta < 15:
            return f"⚡ This express delivery solution guarantees rapid transit in just {eta:.1f} hours via our most efficient {mode} network, perfect for time-critical shipments requiring urgent delivery. Advanced scheduling optimization and priority routing ensure your cargo reaches {to_city} from {from_city} with maximum speed while maintaining safety standards and delivery reliability."
        elif eco_score >= 85:
            return f"🌿 This high-performance green logistics route achieves an impressive {eco_score}/100 eco-score rating through optimized {mode} transport that prioritizes environmental sustainability. By combining advanced routing algorithms with eco-friendly carrier partnerships, this solution delivers excellent environmental performance while ensuring cost-effective operations and reliable service quality."
        else:
            return f"🚚 This reliable {mode} transport solution offers consistent, dependable service with proven performance across diverse shipping scenarios and conditions. Engineered for operational excellence, this route provides steady delivery performance with balanced cost efficiency and environmental responsibility, making it an ideal choice for standard logistics requirements between {from_city} and {to_city}."
    
    def _determine_route_type(self, route: dict, index: int, is_recommended: bool = False) -> str:
        """Determine the route type based on characteristics"""
        if is_recommended:
            return "recommended"
        
        co2 = route.get("co2_kg", 0)
        cost = route.get("cost", route.get("total_cost", 0))
        eta = route.get("eta_hours", 0)
        eco_score = route.get("eco_score", {}).get("score", 75) if isinstance(route.get("eco_score"), dict) else route.get("eco_score", 75)
        
        if co2 < 2.0 or eco_score >= 90:
            return "eco"
        elif cost < 6000:
            return "budget"
        elif eta < 15:
            return "fast"
        else:
            return "alternative"
    
    def _determine_key_advantage(self, route: dict) -> str:
        """Determine the key advantage of a route"""
        co2 = route.get("co2_kg", 0)
        cost = route.get("cost", route.get("total_cost", 0))
        eta = route.get("eta_hours", 0)
        eco_score = route.get("eco_score", {}).get("score", 75) if isinstance(route.get("eco_score"), dict) else route.get("eco_score", 75)
        
        if co2 < 2.0:
            return "Lowest CO2 emissions"
        elif cost < 6000:
            return "Best value pricing"
        elif eta < 15:
            return "Fastest delivery"
        elif eco_score >= 85:
            return "Superior eco-rating"
        else:
            return "Reliable service"
    
    def _validate_eco_selection(self, routes: list, best_scenario: dict) -> dict:
        """Validate that eco preferences are respected in route selection"""
        all_co2_values = [r.get("co2_kg", float('inf')) for r in routes]
        min_co2 = min(all_co2_values) if all_co2_values else 0
        selected_co2 = best_scenario.get("co2_kg", float('inf'))
        
        # If selected route has >50% more CO2 than the lowest, override
        if selected_co2 > min_co2 * 1.5 and min_co2 > 0:
            print(f"[DecisionAgent] ⚠️ Overriding selection for eco preference: {selected_co2:.2f}kg > {min_co2 * 1.5:.2f}kg")
            lowest_co2_route = min(routes, key=lambda r: r.get("co2_kg", float('inf')))
            lowest_co2_route["ai_explanation"] = f"Overridden to ensure lowest CO2 emissions ({min_co2:.2f}kg) as per your eco preference"
            lowest_co2_route["eco_override"] = True
            return lowest_co2_route
        
        return best_scenario
    
    def _store_shipment_record(self, best_scenario: dict, user_email: str, weight: float):
        """Store shipment record with error handling"""
        record = ShipmentRecord(
            user_email=user_email,
            from_city=best_scenario.get("from_city", "Unknown"),
            to_city=best_scenario.get("to_city", "Unknown"),
            shipment_type="General",
            weight=weight,
            selected_mode=best_scenario.get("route_mode", ""),
            route_path=best_scenario.get("route_mode", "").split("→") if best_scenario.get("route_mode") else [],
            eta=best_scenario.get("eta_hours", 0.0),
            cost=best_scenario.get("cost", best_scenario.get("total_cost", 0.0)),
            co2_kg=best_scenario.get("co2_kg", 0.0),
            discount_applied=best_scenario.get("discount", {})
        )
        
        try:
            store_shipment_record(record)
            print(f"[DecisionAgent] ✅ Stored shipment record for {user_email}")
        except Exception as e:
            print(f"[DecisionAgent] ⚠️ Failed to store shipment record: {e}")
