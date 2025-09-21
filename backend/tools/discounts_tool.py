from strands import tool
from backend.services.dynamodb_services import get_discount_for_user, save_user_discount
 
@tool
def fetch_user_discounts(user_email: str) -> dict:
    """
    Fetch the latest discount or green coupon for the user from DynamoDB.
    """
    return get_discount_for_user(user_email)

@tool
def apply_discount_rules(shipment_data: dict, preferences: dict) -> dict:
    """
    Apply discount based on preferences and CO₂ savings.
    If conditions are met, attach a Green Coupon and log in DynamoDB.
    """
 
    discount_applied = None
 
    if preferences.get("low_co2") and shipment_data["co2_kg"] < 500:
        discount_applied = {
            "coupon": "GREEN50",
            "amount": 50,
            "reason": "Low CO₂ route chosen"
        }
 
        # Get user_email from preferences instead of shipment_data
        user_email = preferences.get("user_email", "unknown@example.com")
 
        # Save to DynamoDB
        save_user_discount(
            user_email=user_email,
            shipment_id=shipment_data["shipment_id"],
            discount=discount_applied
        )
 
        shipment_data["discount"] = discount_applied
 
    return shipment_data