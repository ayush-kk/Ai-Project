export interface Shipment {
  id: string;
  date: string;
  origin: string;
  destination: string;
  transportType: string;
  weight: number;
  cost: number;
  co2Emissions: number;
  co2Unit: string;
  ecoScore: number;
  status: string;
  estimatedDelivery?: string;
  trackingNumber?: string; // Added missing property
}