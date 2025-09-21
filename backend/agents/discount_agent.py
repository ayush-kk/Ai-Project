from backend.core.custom_agent import Agent
from backend.tools.discounts_tool import fetch_user_discounts

class DiscountAgent(Agent):
    """
    Fetch discount history and eco-impact score for a user.
    Returns current coupon status, total CO₂ saved, and shipment count.
    """
    
    def __init__(self):
        super().__init__(
            name="Discount Agent",
            goal="Track user eco-impact and manage discount eligibility",
            tools=[]  # Tools can be added as needed
        )
    
    async def run(self, user_email: str) -> dict:
        # Add AGUI message to make the discount agent visible in the interface
        self.add_agui_message("thinking", "Analyzing your eco-impact score and discount eligibility...")
        
        discount_data = fetch_user_discounts(user_email)
        
        # Add completion message to show results in AGUI
        self.add_agui_message("complete", 
            f"Eco-Impact Analysis Complete! " +
            f"CO₂ saved: {discount_data.get('co2_saved', 0)} kg. " +
            f"Green shipping streak: {discount_data.get('green_streak', 0)} shipments.")
        
        # Add any custom analytics logic here if needed
        return discount_data