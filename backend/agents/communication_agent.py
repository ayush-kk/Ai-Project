# app/agents/communication_agent.py
 
from backend.core.custom_agent import Agent
from backend.core.bedrock_llm import get_claude_sonnet_llm
from typing import Dict, Any, Optional
import os
 
class CommunicationAgent(Agent):
    """
    Generate a shipment summary using Claude Sonnet 3.5.
    """
    
    def __init__(self):
        super().__init__(
            name="Communication Agent",
            goal="Generate clear, professional shipment confirmations",
            tools=[]  # Tools can be added as needed
        )
    
    async def run(self, final_shipment: Optional[dict] = None, selected_route: Optional[dict] = None, **kwargs) -> str:
        """
        Generate a shipment summary using Claude Sonnet 3.5.
        
        Args:
            final_shipment: Dictionary containing shipment details (legacy parameter)
            selected_route: Dictionary containing route details (new parameter)
            **kwargs: Additional keyword arguments
            
        Returns:
            A formatted shipment confirmation message as a string
        """
        # Use selected_route if final_shipment is not provided
        shipment_data = final_shipment or selected_route or kwargs
        
        if not shipment_data:
            return "Error: No shipment data provided."
            
        # Handle different key formats - be more flexible with data extraction
        from_city = (
            shipment_data.get("from_city") or 
            shipment_data.get("origin") or 
            "Unknown City"
        )
        
        to_city = (
            shipment_data.get("to_city") or 
            shipment_data.get("destination") or 
            "Unknown City"
        )
        
        # Route mode might be under different keys
        mode = (
            shipment_data.get("selected_mode") or
            shipment_data.get("mode") or 
            shipment_data.get("route_mode") or 
            shipment_data.get("transport_mode") or
            "multimodal transport"
        )
        
        # Handle different field names for ETA
        eta_hours = (
            shipment_data.get("eta_hours") or
            shipment_data.get("eta") or
            shipment_data.get("duration") or
            0
        )
        
        # Cost and CO2 fields with flexible key names
        cost = (
            shipment_data.get("cost") or
            shipment_data.get("total_cost") or
            shipment_data.get("price") or
            0
        )
        
        co2_kg = (
            shipment_data.get("co2_kg") or
            shipment_data.get("emissions") or
            shipment_data.get("co2_emissions") or
            0
        )
        
        # Check if eco_score is available
        eco_score = 0
        if isinstance(shipment_data.get("eco_score"), dict):
            eco_score = shipment_data["eco_score"].get("score", 0)
        elif isinstance(shipment_data.get("eco_score"), (int, float)):
            eco_score = shipment_data.get("eco_score", 0)
        else:
            eco_score = 75  # Default reasonable eco score
            
        # Check if this is for an eco insight comparison
        is_eco_insight = shipment_data.get("insight_type") == "eco_comparison"
        
        # Check if fallback data was used
        used_fallback = shipment_data.get("used_fallback_data", False)
        warning = shipment_data.get("warning", "")
        
        # Debug logging to see what data we received
        print(f"[CommunicationAgent] Processing data: from_city={from_city}, to_city={to_city}, mode={mode}, eta_hours={eta_hours}, cost={cost}, co2_kg={co2_kg}, eco_score={eco_score}")
        print(f"[CommunicationAgent] detailed_analysis={shipment_data.get('detailed_analysis', False)}")
        print(f"[CommunicationAgent] route_type={shipment_data.get('route_type', 'standard')}")
        
        if is_eco_insight and "route_comparison" in shipment_data:
            # This is an eco insight request comparing to the highest emission route
            route_comparison = shipment_data.get("route_comparison", {})
            highest_co2 = route_comparison.get("highest_co2", 0)
            recommended_co2 = route_comparison.get("recommended_co2", 0)
            savings_percentage = route_comparison.get("savings_percentage", 0)
            
            if highest_co2 > 0 and recommended_co2 >= 0:
                prompt = f"""
                Write a clear, professional insight about the environmental benefits of this route choice.
                Focus on CO₂ emission reduction and environmental impact. Keep it concise and engaging.
                
                Route Comparison Data:
                From: {from_city}
                To: {to_city}
                Recommended Mode: {mode}
                Recommended CO₂: {recommended_co2} kg
                Highest Option CO₂: {highest_co2} kg
                Emission Reduction: {savings_percentage:.1f}%
                
                Write one clear sentence about the environmental benefit.
                """
                
                try:
                    response = get_claude_sonnet_llm(prompt)
                    return response.strip()
                except Exception as e:
                    print(f"Error generating eco insight with Claude: {e}")
                    return f"This eco-friendly route reduces CO₂ emissions by {savings_percentage:.1f}% compared to conventional shipping options."
            else:
                return "This route offers environmental benefits compared to alternatives."
        else:
            # Regular shipment summary - ensure we have minimum required data
            if from_city == "Unknown City" or to_city == "Unknown City":
                return "This route provides an optimal balance of eco-friendliness, cost, and delivery time for your shipment."
            
            # Check if this is a detailed analysis request (for main AI recommendation)
            is_detailed_analysis = shipment_data.get("detailed_analysis", False)
            
            if is_detailed_analysis:
                # Generate comprehensive analysis for AI Route Recommendation section
                prompt = f"""
                You are an expert logistics AI assistant. Write a comprehensive analysis in 2-3 sentences about this route selection.
                Provide a detailed, professional analysis with specific metrics and strategic insights.
                Be engaging and authoritative, demonstrating advanced AI decision-making capabilities.
                
                Shipment Analysis:
                Route: {from_city} to {to_city}
                Transport Mode: {mode}
                Duration: {eta_hours} hours
                Total Cost: ${cost}
                CO₂ Emissions: {co2_kg} kg
                Eco Score: {eco_score}/100
                
                REQUIRED STRUCTURE (ensure multiple lines and comprehensive coverage):
                1. Opening statement about AI analysis methodology and route selection process
                2. Detailed transport mode advantages with specific technical benefits and operational efficiency
                3. Comprehensive environmental impact assessment with emissions data and sustainability metrics
                4. Economic analysis including cost optimization strategies and value proposition details
                5. Delivery performance analysis with timing optimization and reliability factors
                6. Concluding confidence statement with strategic advantages and competitive positioning
                
                Format requirements:
                - Minimum 5-6 complete sentences spanning multiple lines
                - Include specific numerical data and percentages where relevant
                - Use professional logistics terminology and analytical language
                - Demonstrate AI's sophisticated decision-making process
                - Highlight unique competitive advantages and strategic value
                - Start directly with the analysis, no introductory phrases like "Here is" or "This is"
                
                Example structure: "Through advanced multimodal logistics analysis, I've identified the optimal {mode} route configuration that maximizes performance across all critical metrics. This strategically selected transport combination leverages {mode} infrastructure advantages and capacity optimization to deliver exceptional operational efficiency while maintaining industry-leading environmental standards. The route achieves remarkable environmental performance with only {co2_kg}kg CO₂ emissions, representing a {eco_score}% eco-efficiency rating that significantly outperforms conventional shipping alternatives. From an economic perspective, the ${cost} total cost provides outstanding value through optimized routing algorithms and strategic carrier partnerships that ensure cost competitiveness without compromising service quality. The {eta_hours}-hour delivery timeline reflects precise scheduling optimization and reliable transit coordination across multiple transport modes. With comprehensive risk assessment and performance validation, this represents the ideal convergence of sustainability, economic efficiency, and operational excellence for your specific shipment requirements."
                """
            else:
                # Generate enhanced summaries for individual route cards - now 2-3 sentences instead of 1-2
                route_type = shipment_data.get("route_type", "standard")
                
                if route_type == "recommended":
                    prompt = f"""
                    You are a logistics AI assistant. Write a comprehensive 2-3 sentence analysis explaining why this is the recommended route.
                    Include specific details about performance advantages, efficiency metrics, and decision factors.
                    Start directly with the analysis, no introductory phrases.
                    
                    Route: {from_city} to {to_city}
                    Transport: {mode}
                    Duration: {eta_hours} hours
                    Cost: ${cost}
                    CO₂: {co2_kg} kg
                    Eco Score: {eco_score}/100
                    
                    Focus on the key advantages that make this the best choice, including environmental benefits, cost efficiency, timing optimization, and overall value proposition. Be detailed, professional, and analytical while highlighting the AI's selection reasoning.
                    """
                elif route_type == "eco":
                    prompt = f"""
                    You are a logistics AI assistant. Write a comprehensive 2-3 sentence analysis about this eco-friendly route.
                    Include specific environmental metrics, sustainability advantages, and ecological impact analysis.
                    Start directly with the analysis, no introductory phrases.
                    
                    Route: {from_city} to {to_city}
                    Transport: {mode}
                    Duration: {eta_hours} hours
                    Cost: ${cost}
                    CO₂: {co2_kg} kg
                    Eco Score: {eco_score}/100
                    
                    Focus on environmental benefits, carbon footprint reduction, sustainable transport methods, and long-term ecological impact. Explain how this route contributes to environmental goals while maintaining operational efficiency and cost-effectiveness.
                    """
                elif route_type == "budget":
                    prompt = f"""
                    You are a logistics AI assistant. Write a comprehensive 2-3 sentence analysis about this cost-effective route.
                    Include specific cost analysis, value proposition, and economic efficiency details.
                    Start directly with the analysis, no introductory phrases.
                    
                    Route: {from_city} to {to_city}
                    Transport: {mode}
                    Duration: {eta_hours} hours
                    Cost: ${cost}
                    CO₂: {co2_kg} kg
                    Eco Score: {eco_score}/100
                    
                    Focus on cost savings, value optimization, economic benefits, and budget efficiency. Explain how this route maximizes cost-effectiveness while maintaining service quality, delivery reliability, and reasonable environmental standards.
                    """
                elif route_type == "fast":
                    prompt = f"""
                    You are a logistics AI assistant. Write a comprehensive 2-3 sentence analysis about this fast delivery route.
                    Include specific timing advantages, speed optimization strategies, and delivery efficiency metrics.
                    Start directly with the analysis, no introductory phrases.
                    
                    Route: {from_city} to {to_city}
                    Transport: {mode}
                    Duration: {eta_hours} hours
                    Cost: ${cost}
                    CO₂: {co2_kg} kg
                    Eco Score: {eco_score}/100
                    
                    Focus on speed advantages, time-critical delivery capabilities, rapid transit methods, and schedule optimization. Explain how this route minimizes delivery time while balancing cost considerations and environmental responsibility.
                    """
                else:
                    # Alternative route
                    prompt = f"""
                    You are a logistics AI assistant. Write a comprehensive 2-3 sentence analysis about this alternative route option.
                    Include specific unique advantages, strategic benefits, and situational use cases.
                    Start directly with the analysis, no introductory phrases like "Here is" or "This is".
                    
                    Route: {from_city} to {to_city}
                    Transport: {mode}
                    Duration: {eta_hours} hours
                    Cost: ${cost}
                    CO₂: {co2_kg} kg
                    Eco Score: {eco_score}/100
                    
                    Focus on what makes this a viable alternative choice, including unique operational advantages, flexibility benefits, risk mitigation factors, and specific scenarios where this route excels. Explain the strategic value and competitive positioning of this transport option.
                    """
            
            if used_fallback:
                prompt += f"\nNote: {warning} Please indicate this is an estimate."
            
            try:
                response = get_claude_sonnet_llm(prompt)
                print(f"[CommunicationAgent] Claude generated response: {response[:100]}...")
                return response.strip()
            except Exception as e:
                print(f"[CommunicationAgent] Error generating summary with Claude: {e}")
                print(f"[CommunicationAgent] AWS credentials available: {os.environ.get('AWS_ACCESS_KEY_ID', 'Not set')}")
                # Fallback to template-based summary
                return f"Your shipment from {from_city} to {to_city} will be transported using {mode}, taking {eta_hours:.1f} hours at a cost of ${cost:.2f}. With {co2_kg:.2f}kg of CO₂ emissions and an eco-score of {eco_score}/100, this is an environmentally conscious choice."
