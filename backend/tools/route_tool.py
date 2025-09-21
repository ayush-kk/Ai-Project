from strands import tool
from backend.services.dynamodb_services import get_fallback_route_parameters
 
@tool
def get_route_parameters(from_city: str, to_city: str, mode: str) -> dict:
    """
    Retrieve route-specific parameters using fallback calculations.
    No longer uses DynamoDB RouteParameters table.
    """
    return get_fallback_route_parameters(mode, from_city, to_city)
