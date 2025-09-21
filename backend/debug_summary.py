# Test script to debug the generate_summary endpoint
import asyncio
import sys
import os

# Add the parent directory to the path so we can import backend modules
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


from agents.communication_agent import CommunicationAgent

async def test_direct_agent():
    """Test the communication agent directly"""
    print("=== TESTING COMMUNICATION AGENT DIRECTLY ===")
    
    agent = CommunicationAgent()
    test_data = {
        'from_city': 'Mumbai',
        'to_city': 'Delhi',
        'selected_mode': 'Rail → EV',
        'eta_hours': 18.5,
        'cost': 7200,
        'co2_kg': 1.15,
        'eco_score': 95,
        'detailed_analysis': True
    }
    
    try:
        result = await agent.run(**test_data)
        print(f"✅ AGENT SUCCESS: {result[:200]}...")
        return True
    except Exception as e:
        print(f"❌ AGENT ERROR: {e}")
        return False

async def test_endpoint_logic():
    """Test the exact same logic as the generate_summary endpoint"""
    print("\n=== TESTING ENDPOINT LOGIC ===")
    
    # Simulate the exact same data structure as the endpoint
    data = {
        "from_city": "Mumbai",
        "to_city": "Delhi", 
        "selected_mode": "Rail → EV",
        "eta_hours": 18.5,
        "cost": 7200,
        "co2_kg": 1.15,
        "eco_score": 95,
        "detailed_analysis": True,
        "route_type": "standard"
    }
    
    print(f"Input data: {data}")
    
    # Extract data exactly like the endpoint does
    from_city = data.get("from_city", "origin")
    to_city = data.get("to_city", "destination")
    selected_mode = data.get("selected_mode", "multimodal transport")
    eta_hours = data.get("eta_hours", 0)
    cost = data.get("cost", 0)
    co2_kg = data.get("co2_kg", 0)
    eco_score = data.get("eco_score", 0)
    detailed_analysis = data.get("detailed_analysis", False)
    route_type = data.get("route_type", "standard")
    
    print(f"Extracted: from_city={from_city}, to_city={to_city}, detailed_analysis={detailed_analysis}")
    
    # Create agent input exactly like the endpoint does
    agent_input = {
        "from_city": from_city,
        "to_city": to_city,
        "selected_mode": selected_mode,
        "eta_hours": eta_hours,
        "cost": cost,
        "co2_kg": co2_kg,
        "eco_score": eco_score,
        "detailed_analysis": detailed_analysis,
        "route_type": route_type
    }
    
    print(f"Agent input: {agent_input}")
    
    # Call the communication agent exactly like the endpoint does
    try:
        communication_agent = CommunicationAgent()
        summary = await communication_agent.run(**agent_input)
        print(f"✅ ENDPOINT LOGIC SUCCESS: {summary[:200]}...")
        return True
    except Exception as e:
        print(f"❌ ENDPOINT LOGIC ERROR: {e}")
        print(f"❌ Falling back to hardcoded response...")
        
        # This is the exact fallback logic from main.py
        if detailed_analysis:
            fallback_summary = f"After analyzing multiple transport combinations for your {from_city} to {to_city} shipment, I've selected the {selected_mode} route as the optimal choice. This route achieves an eco-score of {eco_score}/100 while maintaining cost-efficiency at ${cost:,.2f}. The {eta_hours}-hour delivery timeline ensures reliable service, and with {co2_kg:.2f}kg of CO₂ emissions, this represents the ideal balance of sustainability, cost-effectiveness, and operational excellence for your logistics requirements."
        else:
            fallback_summary = f"Your shipment from {from_city} to {to_city} will be transported using {selected_mode}, taking {eta_hours:.1f} hours at a cost of ${cost:.2f}. With {co2_kg:.2f}kg of CO₂ emissions and an eco-score of {eco_score}/100, this is an environmentally conscious choice for your logistics needs."
        
        print(f"💡 FALLBACK USED: {fallback_summary[:200]}...")
        return False

async def main():
    print("🔍 DEBUGGING GENERATE_SUMMARY ENDPOINT ISSUE")
    print("=" * 60)
    
    # Test the agent directly first
    agent_works = await test_direct_agent()
    
    # Test the endpoint logic
    endpoint_works = await test_endpoint_logic()
    
    print("\n" + "=" * 60)
    print("📊 SUMMARY:")
    print(f"Communication Agent Works: {'✅ YES' if agent_works else '❌ NO'}")
    print(f"Endpoint Logic Works: {'✅ YES' if endpoint_works else '❌ NO'}")
    
    if agent_works and not endpoint_works:
        print("\n🔍 DIAGNOSIS: The agent works, but endpoint logic fails!")
        print("This suggests there might be an issue with:")
        print("1. How data is being passed to the agent in the endpoint")
        print("2. Import issues in the main.py context")
        print("3. Different execution environment")
    elif agent_works and endpoint_works:
        print("\n🎉 DIAGNOSIS: Both work! The issue might be with:")
        print("1. The actual HTTP request parsing")
        print("2. FastAPI request handling")
        print("3. Async context in the web server")

if __name__ == "__main__":
    asyncio.run(main())