import { Injectable } from '@angular/core';
import { Route, RouteFilter, TransportMode } from '../models/route.model';
import { BehaviorSubject, Observable } from 'rxjs';
import { HttpClient } from '@angular/common/http';

@Injectable({
  providedIn: 'root'
})
export class RouteService {
  private readonly API_URL = 'http://localhost:8000';
  private routesSubject = new BehaviorSubject<Route[]>([]);
  routes$ = this.routesSubject.asObservable();

  private filterSubject = new BehaviorSubject<RouteFilter>({
    origin: 'New York',
    destination: 'Los Angeles',
    weight: 2.5,
    type: 'Electronics'
  });
  filter$ = this.filterSubject.asObservable();
  
  // Loading state observable
  private isLoadingSubject = new BehaviorSubject<boolean>(false);
  isLoading$ = this.isLoadingSubject.asObservable();
  
  // Store the AI-generated summary
  private summarySubject = new BehaviorSubject<string>('');
  summary$ = this.summarySubject.asObservable();
  
  // Store the AI-generated eco comparison insight for recommended routes
  private ecoInsightSubject = new BehaviorSubject<string>('');
  ecoInsight$ = this.ecoInsightSubject.asObservable();

  constructor(private http: HttpClient) {
    // Removed mock data loading to ensure only real backend data is used
    // this.loadRoutes();
  }

  private loadRoutes(): void {
    this.isLoadingSubject.next(true);
    
    // Mock data based on the image - this will be replaced by real backend data
    const routes: Route[] = [
      {
        id: '1',
        isRecommended: true,
        transportModes: [
          { type: 'Rail', icon: 'train' },
          { type: 'EV', icon: 'electric_car' },
          { type: 'Walk', icon: 'directions_walk' }
        ],
        estimatedTime: { hours: 18, minutes: 45 },
        duration: 18.75, // hours in decimal format
        totalCost: 7200,
        emissions: {
          amount: 1150,
          impact: 'Excellent'
        },
        ecoScore: {
          score: 95,
          reliability: 92
        },
        description: 'Low emission balanced with reasonable cost and time'
      },
      {
        id: '2',
        isRecommended: false,
        transportModes: [
          { type: 'Highway', icon: 'directions_bus' },
          { type: 'EV', icon: 'electric_car' }
        ],
        estimatedTime: { hours: 12, minutes: 30 },
        duration: 12.5,
        totalCost: 8950,
        emissions: {
          amount: 2340,
          impact: 'High'
        },
        ecoScore: {
          score: 45,
          reliability: 88
        },
        description: 'Fastest delivery but higher carbon footprint'
      },
      {
        id: '3',
        isRecommended: false,
        transportModes: [
          { type: 'Ship', icon: 'directions_boat' },
          { type: 'Rail', icon: 'train' },
          { type: 'EV', icon: 'electric_car' }
        ],
        estimatedTime: { hours: 28, minutes: 15 },
        duration: 28.25,
        totalCost: 5680,
        emissions: {
          amount: 1680,
          impact: 'Good'
        },
        ecoScore: {
          score: 70,
          reliability: 85
        },
        description: 'Most cost-effective with moderate emissions'
      }
    ];

    // Simulate API delay
    setTimeout(() => {
      this.routesSubject.next(routes);
      this.isLoadingSubject.next(false);
    }, 1000);
  }

  updateFilter(filter: Partial<RouteFilter>): void {
    this.filterSubject.next({ ...this.filterSubject.value, ...filter });
  }

  selectRoute(routeId: string): void {
    console.log(`Route ${routeId} selected`);
    // Update all routes to mark the selected one as recommended
    const currentRoutes = this.routesSubject.getValue();
    const updatedRoutes = currentRoutes.map(route => ({
      ...route,
      isRecommended: route.id === routeId
    }));
    this.routesSubject.next(updatedRoutes);
    
    // Generate a new AI summary for the selected route
    const selectedRoute = updatedRoutes.find(r => r.id === routeId);
    if (selectedRoute) {
      this.generateAISummary(selectedRoute);
    }
  }
  
  setRoutes(routes: Route[]): void {
    // Calculate relative CO2 impact levels before setting routes
    this.calculateRelativeCO2Impact(routes);
    
    this.routesSubject.next(routes);
    console.log('[RouteService] setRoutes called with', routes);
    // Generate AI summary for the recommended route
    const recommendedRoute = routes.find(r => r.isRecommended) || routes[0];
    if (recommendedRoute) {
      console.log('[RouteService] Generating AI summary for', recommendedRoute);
      this.generateAISummary(recommendedRoute);
    }
    // Generate eco insight for the current set of routes
    console.log('[RouteService] Generating AI eco insight for routes');
    this.generateAIEcoInsight(routes);
  }
  
  refreshRoutes(filter?: Partial<RouteFilter>): void {
    // In a real app, this would make an API call with the filter parameters
    if (filter) {
      this.updateFilter(filter);
    }
    
    this.loadRoutes();
  }
  
  // Generate AI summary using backend Communication Agent (Claude)
  generateAISummary(route: Route): void {
    this.isLoadingSubject.next(true);

    // Map frontend route back to backend format for the AI summary generation
    const backendRouteFormat = {
      from_city: this.filterSubject.value.origin,
      to_city: this.filterSubject.value.destination,
      selected_mode: route.transportModes.map(m => m.type).join(' → '),
      eta_hours: route.duration,
      cost: route.totalCost,
      co2_kg: route.emissions.amount, // Keep the amount as-is since backend expects different units
      eco_score: route.ecoScore.score
    };

    // 🔧 FIX: More flexible validation - only check for essential fields and allow zero values
    const hasValidOrigin = backendRouteFormat.from_city && backendRouteFormat.from_city.trim() !== '';
    const hasValidDestination = backendRouteFormat.to_city && backendRouteFormat.to_city.trim() !== '';
    const hasValidMode = backendRouteFormat.selected_mode && backendRouteFormat.selected_mode.trim() !== '';
    const hasValidDuration = typeof backendRouteFormat.eta_hours === 'number' && backendRouteFormat.eta_hours >= 0;
    const hasValidCost = typeof backendRouteFormat.cost === 'number' && backendRouteFormat.cost >= 0;
    const hasValidCO2 = typeof backendRouteFormat.co2_kg === 'number' && backendRouteFormat.co2_kg >= 0;

    if (!hasValidOrigin || !hasValidDestination || !hasValidMode || !hasValidDuration || !hasValidCost || !hasValidCO2) {
      console.warn('[WARNING] Some route data fields are missing, using fallback description:', {
        origin: hasValidOrigin,
        destination: hasValidDestination,
        mode: hasValidMode,
        duration: hasValidDuration,
        cost: hasValidCost,
        co2: hasValidCO2,
        data: backendRouteFormat
      });
      
      // Instead of showing an error, provide a fallback description
      const fallbackDescription = `${route.transportModes.map(m => m.type).join(' → ')} route with ${route.estimatedTime.hours}h ${route.estimatedTime.minutes}m delivery time, $${route.totalCost.toLocaleString()} cost, and ${route.emissions.amount}kg CO₂ emissions. Eco-score: ${route.ecoScore.score}/100.`;
      this.summarySubject.next(fallbackDescription);
      this.isLoadingSubject.next(false);
      return;
    }

    // Debug log to verify payload
    console.log('[DEBUG] Sending to /generate_summary:', backendRouteFormat);

    this.http.post<{summary: string}>(`${this.API_URL}/generate_summary`, backendRouteFormat)
      .subscribe({
        next: (response) => {
          this.summarySubject.next(response.summary);
          this.isLoadingSubject.next(false);
        },
        error: (error) => {
          console.error('Error generating AI summary:', error);
          // Enhanced fallback description
          const fallbackDescription = `${route.transportModes.map(m => m.type).join(' → ')} route optimized for your shipment with ${route.estimatedTime.hours}h ${route.estimatedTime.minutes}m delivery time, $${route.totalCost.toLocaleString()} total cost, and ${route.emissions.amount}kg CO₂ emissions. This route achieves an eco-score of ${route.ecoScore.score}/100.`;
          this.summarySubject.next(fallbackDescription);
          this.isLoadingSubject.next(false);
        }
      });
  }

  // Generate AI eco comparison insight using backend Communication Agent (Claude)
  generateAIEcoInsight(routes: Route[]): void {
    this.isLoadingSubject.next(true);
    const recommendedRoute = routes.find(route => route.isRecommended);
    if (!recommendedRoute) {
      this.ecoInsightSubject.next('');
      this.isLoadingSubject.next(false);
      return;
    }
    // Find the highest emission route for comparison
    let highestEmissionRoute = routes.reduce((prev, current) =>
      (prev.emissions.amount > current.emissions.amount) ? prev : current);
    // Map frontend routes to backend format for the AI eco comparison insight generation
    const backendData = {
      recommended_route: {
        from_city: this.filterSubject.value.origin,
        to_city: this.filterSubject.value.destination,
        selected_mode: recommendedRoute.transportModes.map(m => m.type).join(' → '),
        eta_hours: recommendedRoute.duration,
        cost: recommendedRoute.totalCost,
        co2_kg: recommendedRoute.emissions.amount / 1000, // Convert grams to kg
        eco_score: recommendedRoute.ecoScore.score
      },
      highest_emission: {
        co2_kg: highestEmissionRoute.emissions.amount / 1000
      },
      insight_type: "eco_comparison"
    };
    this.http.post<{insight: string}>(`${this.API_URL}/generate_eco_insight`, backendData)
      .subscribe({
        next: (response) => {
          this.ecoInsightSubject.next(response.insight);
          this.isLoadingSubject.next(false);
        },
        error: (error) => {
          console.error('Error generating AI eco insight:', error);
          this.ecoInsightSubject.next('');
          this.isLoadingSubject.next(false);
        }
      });
  }

  // Map backend route DTO to frontend Route model - unified implementation
  mapBackendToFrontendRoute(backendRoute: any): Route {
    // Map transport modes
    let transportModes: TransportMode[] = [];
    
    // Handle both transport_modes array and route_mode string format
    if (Array.isArray(backendRoute.transport_modes)) {
      transportModes = backendRoute.transport_modes.map((mode: string) => 
        this.parseTransportMode(mode));
    } else if (typeof backendRoute.route_mode === 'string') {
      // Parse transport modes from the route_mode string (comma separated)
      const transportModesList = backendRoute.route_mode.split(/[→,]/).map((mode: string) => mode.trim());
      transportModes = transportModesList.map((mode: string) => 
        this.parseTransportMode(mode));
    } else {
      // Default if no modes provided
      transportModes = [{ type: 'EV', icon: 'electric_car' }];
    }

    // Calculate hours and minutes for estimated time
    const totalHours = backendRoute.eta_hours || 0;
    const hours = Math.floor(totalHours);
    const minutes = Math.round((totalHours - hours) * 60);
    
    // Calculate impact level based on co2 amount
    // We'll leave a placeholder for now as we'll apply the relative calculation later
    const co2Amount = backendRoute.co2_kg || 0;

    // 🔧 FIX: Create a temporary description that will trigger summary generation
    let description = backendRoute.description;
    if (!description || description === 'Route Option' || description.includes('route from')) {
      // Create a temporary description that will be replaced by AI summary
      description = `${transportModes.map(m => m.type).join(' → ')} route - generating AI summary...`;
    }

    // Convert backend route to frontend Route model
    return {
      id: backendRoute.id || `route-${Math.random().toString(36).substring(2, 9)}`,
      description: description,
      isRecommended: backendRoute.is_recommended || false,
      transportModes: transportModes,
      estimatedTime: { hours, minutes },
      duration: totalHours,
      totalCost: backendRoute.total_cost || 0,
      emissions: {
        amount: co2Amount,
        unit: 'kg',
        impact: 'Pending' as 'Excellent' | 'Good' | 'High' // We'll set this with calculateRelativeCO2Impact
      },
      ecoScore: {
        score: backendRoute.eco_score?.score || 0,
        reliability: backendRoute.eco_score?.reliability || 85
      },
      benefits: backendRoute.benefits || [],
      discount: backendRoute.discount || null
    };
  }

  // Helper to get the appropriate icon for a transport mode
  private getTransportModeIcon(mode: string): string {
    mode = mode.toLowerCase();
    if (mode.includes('rail')) return 'train';
    if (mode.includes('ship') || mode.includes('sea')) return 'directions_boat';
    if (mode.includes('air') || mode.includes('plane')) return 'flight';
    if (mode.includes('ev') || mode.includes('electric')) return 'electric_car';
    if (mode.includes('truck') || mode.includes('road')) return 'local_shipping';
    if (mode.includes('walk')) return 'directions_walk';
    if (mode.includes('highway')) return 'directions_bus';
    return 'directions';
  }

  // Helper to parse string mode into TransportMode object
  private parseTransportMode(mode: string): TransportMode {
    mode = mode.trim().toLowerCase();
    
    if (mode.includes('rail')) {
      return { type: 'Rail', icon: 'train' };
    } else if (mode.includes('road') || mode.includes('truck') || mode.includes('highway')) {
      return { type: 'Highway', icon: 'local_shipping' };
    } else if (mode.includes('river') || mode.includes('water') || mode.includes('ship') || mode.includes('sea')) {
      return { type: 'Ship', icon: 'directions_boat' };
    } else if (mode.includes('bike') || mode.includes('bicycle') || mode.includes('cycle')) {
      return { type: 'Walk', icon: 'directions_walk' }; // Map bike to Walk since Bike isn't in the model
    } else if (mode.includes('ev') || mode.includes('electric')) {
      return { type: 'EV', icon: 'electric_car' };
    } else if (mode.includes('walk')) {
      return { type: 'Walk', icon: 'directions_walk' };
    } else {
      // Default fallback to Highway if unknown mode
      return { type: 'Highway', icon: 'local_shipping' };
    }
  }

  // Helper to get a user-friendly name for a transport mode
  private getTransportModeName(mode: string): string {
    mode = mode.toLowerCase();
    if (mode.includes('rail')) return 'Rail';
    if (mode.includes('ship')) return 'Sea Freight';
    if (mode.includes('air')) return 'Air Freight';
    if (mode.includes('ev')) return 'Electric Truck';
    if (mode.includes('truck')) return 'Truck';
    if (mode.includes('highway')) return 'Highway';
    return mode.charAt(0).toUpperCase() + mode.slice(1);
  }

  // Helper to get a label for an eco-score
  private getEcoScoreLabel(score: number): string {
    if (score >= 80) return 'Excellent';
    if (score >= 60) return 'Good';
    if (score >= 40) return 'Average';
    if (score >= 20) return 'Poor';
    return 'Bad';
  }
  
  // Helper to determine emission impact based on CO2 amount
  private getEmissionImpact(co2Amount: number): string {
    // Using a more nuanced approach based on typical CO2 emissions for freight
    // These thresholds are adjusted to be more appropriate regardless of units
    if (co2Amount <= 0) return 'Excellent'; // Handle zero or negative (should not occur)
    
    // For values below 0.5, always excellent (very low emissions)
    if (co2Amount < 0.5) return 'Excellent';
    
    // For very large values (over 10), always high impact
    if (co2Amount > 10) return 'High';
    
    // For moderate values, be more lenient with thresholds
    // This handles cases whether the value is in kg or other units
    if (co2Amount < 1.5) return 'Excellent';
    if (co2Amount < 3.0) return 'Good';
    return 'High';
  }
  
  // New method to calculate relative CO2 impact levels
  private calculateRelativeCO2Impact(routes: Route[]): void {
    if (!routes || routes.length === 0) return;
    
    // Find min and max emissions
    const emissionsValues = routes.map(route => route.emissions.amount);
    const minEmissions = Math.min(...emissionsValues);
    const maxEmissions = Math.max(...emissionsValues);
    
    // Calculate thresholds based on the range
    const range = maxEmissions - minEmissions;
    const lowThreshold = minEmissions + (range * 0.33); // Bottom 33% = Excellent
    const highThreshold = minEmissions + (range * 0.66); // Top 33% = High
    
    // Apply impact levels based on relative position
    routes.forEach(route => {
      if (route.emissions.amount <= lowThreshold) {
        route.emissions.impact = 'Excellent';
      } else if (route.emissions.amount <= highThreshold) {
        route.emissions.impact = 'Good';
      } else {
        route.emissions.impact = 'High';
      }
    });
  }
}