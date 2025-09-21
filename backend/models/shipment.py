from pydantic import BaseModel, Field
from typing import List, Optional
from uuid import uuid4
from datetime import datetime
 
class ShipmentRecord(BaseModel):
    shipment_id: str = Field(default_factory=lambda: str(uuid4()))
    user_email: str
    from_city: str
    to_city: str
    shipment_type: str
    weight: float
    start_date: Optional[str] = None  # Start date for shipment
    end_date: Optional[str] = None    # End date for shipment
    selected_mode: str
    route_path: List[str]  # e.g., ["Train", "EV", "Walk"]
    eta: float             # in hours
    cost: float            # in INR
    co2_kg: float          # emissions
    discount_applied: Optional[dict] = {}
    timestamp: str = Field(default_factory=lambda: datetime.utcnow().isoformat())