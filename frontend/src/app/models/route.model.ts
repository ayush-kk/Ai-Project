export interface Route {
  id: string;
  isRecommended: boolean;
  recommendationType?: string; // Added property for AI recommendation type
  transportModes: TransportMode[];
  estimatedTime: {
    hours: number;
    minutes: number;
  };
  duration: number; // Total hours in decimal format for easier calculations
  totalCost: number;
  emissions: {
    amount: number;
    impact: 'Excellent' | 'Good' | 'High';
    unit?: string; // Added to support unit specification
  };
  ecoScore: {
    score: number;
    reliability: number;
  };
  description: string;
  benefits?: any[]; // Added to support route benefits
  discount?: any;   // Added to support route discount information
}

export interface TransportMode {
  type: 'Rail' | 'EV' | 'Walk' | 'Highway' | 'Ship';
  icon: string;
}

export interface RouteFilter {
  origin: string;
  destination: string;
  weight: number;
  type: string;
}