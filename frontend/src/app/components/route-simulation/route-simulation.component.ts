import { Component, OnInit, OnDestroy } from '@angular/core';
import { RouteService } from '../../services/route.service';
import { ShipmentService } from '../../services/shipment.service';
import { Route, RouteFilter } from '../../models/route.model';
import { Observable, Subscription, take } from 'rxjs';
import { CommonModule } from '@angular/common';
import { RouteCardComponent } from '../route-card/route-card.component';
import { Router } from '@angular/router';

@Component({
  selector: 'app-route-simulation',
  templateUrl: './route-simulation.component.html',
  styleUrls: ['./route-simulation.component.scss'],
  standalone: true,
  imports: [
    CommonModule,
    RouteCardComponent
  ]
})
export class RouteSimulationComponent implements OnInit, OnDestroy {
  routes$: Observable<Route[]>;
  filter$: Observable<RouteFilter>;
  sortBy: string = 'recommended';
  activeTab: string = 'cost';
  isLoading = false;
  summary: string = '';
  selectedRoute: Route | null = null;
  shipmentParams: any = null;

  // Subscriptions to clean up
  private subscriptions: Subscription[] = [];
  
  // Chart scaling factors - now dynamic based on actual data
  private maxValues = {
    cost: 10000,
    time: 48,
    emissions: 3000
  };
  
  // Minimum percentage width for visible bars
  private minBarWidth = 15;
  
  // 🔧 NEW: Dynamic max values calculated from actual route data
  private dynamicMaxValues = {
    cost: 0,
    time: 0,
    emissions: 0
  };
  
  // Emission data for chart
  emissionData: any[] = [];

  constructor(
    private routeService: RouteService,
    private shipmentService: ShipmentService,
    private router: Router
  ) {
    this.routes$ = this.routeService.routes$;
    this.filter$ = this.routeService.filter$;
  }

  ngOnInit(): void {
    console.log('[RouteSimulation] Component initializing...');
    // Try to get shipment params (useful for display and fallbacks)
    this.shipmentParams = this.shipmentService.getLatestShipmentParams();
    console.log('[RouteSimulation] Retrieved shipment params:', this.shipmentParams);
    
    // Subscribe to loading state
    this.subscriptions.push(
      this.routeService.isLoading$.subscribe(loading => {
        this.isLoading = loading;
      })
    );
    
    // Subscribe to AI-generated summary from Claude
    this.subscriptions.push(
      this.routeService.summary$.subscribe(summary => {
        console.log('[RouteSimulation] Received summary:', summary);
        if (summary) {
          // Ensure summary is a string, not an object
          if (typeof summary === 'object' && summary !== null) {
            // TypeScript-safe property access
            const summaryObj = summary as any;
            this.summary = summaryObj.summary || summaryObj.content || JSON.stringify(summary);
          } else {
            this.summary = summary as string;
          }
        }
      })
    );
    
    // Check if we have routes on component initialization
    this.routes$.pipe(take(1)).subscribe(routes => {
      console.log('[RouteSimulation] Initial routes check:', routes);
      
      if (routes && routes.length > 0) {
        // Routes already available (likely from AGUI visualization)
        console.log('[RouteSimulation] Routes already available:', routes);
        this.isLoading = false;
        
        // Find recommended route or use first one
        this.selectedRoute = routes.find(route => route.isRecommended) || routes[0];
        this.prepareChartData(routes);
        
        // Generate summaries for all routes
        this.generateRouteSummaries(routes);
        
        // If no route is recommended, mark the one with best eco score
        if (!routes.some(route => route.isRecommended)) {
          const sortedRoutes = [...routes].sort((a, b) => b.ecoScore.score - a.ecoScore.score);
          if (sortedRoutes[0]) {
            console.log('[RouteSimulation] Setting recommended route automatically:', sortedRoutes[0]);
            this.routeService.selectRoute(sortedRoutes[0].id);
          }
        } else {
          // If a route is already recommended, ensure we have a summary for it
          const recommendedRoute = routes.find(route => route.isRecommended);
          if (recommendedRoute && !this.summary) {
            console.log('[RouteSimulation] Generating summary for pre-selected recommended route:', recommendedRoute);
            this.generateMainSummary(recommendedRoute);
          }
        }
        
        // Apply the default sorting
        this.setSortBy(this.sortBy);
      } else {
        console.log('[RouteSimulation] No routes available on initialization - attempting to fetch');
        this.isLoading = true; // Show loading state until routes are available
        
        // Check if we have shipment parameters and try to fetch routes
        if (this.shipmentParams) {
          console.log('[RouteSimulation] Found shipment parameters, fetching routes:', this.shipmentParams);
          
          // Try to get routes from the shipment service
          this.subscriptions.push(
            this.shipmentService.planShipment(this.shipmentParams).subscribe({
              next: (response) => {
                console.log('[RouteSimulation] Routes fetched successfully:', response);
                // The routes should be set through the RouteService
                if (response && response.scenarios) {
                  const frontendRoutes = response.scenarios.map(route => 
                    this.routeService.mapBackendToFrontendRoute(route)
                  );
                  
                  // Mark the first route as recommended if none are already marked
                  if (!frontendRoutes.some(route => route.isRecommended) && frontendRoutes.length > 0) {
                    // Sort by eco score and mark the best one
                    frontendRoutes.sort((a, b) => b.ecoScore.score - a.ecoScore.score);
                    frontendRoutes[0].isRecommended = true;
                  }
                  
                  // Set routes in the service
                  this.routeService.setRoutes(frontendRoutes);
                  this.isLoading = false;
                  
                  // Update the selected route reference
                  this.selectedRoute = frontendRoutes.find(route => route.isRecommended) || frontendRoutes[0];
                  // Prepare chart data with the new routes
                  this.prepareChartData(frontendRoutes);
                }
              },
              error: (error) => {
                console.error('[RouteSimulation] Error fetching routes:', error);
                this.isLoading = false;
              }
            })
          );
        } else {
          console.warn('[RouteSimulation] No shipment parameters available to fetch routes');
          this.isLoading = false;
          // Redirect back to shipment page since we don't have data
          this.router.navigate(['/shipment']);
        }
      }
    });
  }
  
  ngOnDestroy(): void {
    // Clean up subscriptions to prevent memory leaks
    this.subscriptions.forEach(sub => sub.unsubscribe());
  }

  setSortBy(sortType: string): void {
    this.sortBy = sortType;
    
    // Implement actual sorting logic based on sortType
    this.routes$.pipe(take(1)).subscribe(routes => {
      if (!routes || routes.length === 0) return;
      
      const sortedRoutes = [...routes];
      
      switch (sortType) {
        case 'eco':
          sortedRoutes.sort((a, b) => b.ecoScore.score - a.ecoScore.score);
          break;
        case 'cost':
          sortedRoutes.sort((a, b) => a.totalCost - b.totalCost);
          break;
        case 'time':
          sortedRoutes.sort((a, b) => a.duration - b.duration);
          break;
        default:
          // 'recommended' - put recommended route first, then by eco score
          sortedRoutes.sort((a, b) => {
            if (a.isRecommended) return -1;
            if (b.isRecommended) return 1;
            return b.ecoScore.score - a.ecoScore.score;
          });
      }
      
      this.routeService.setRoutes(sortedRoutes);
    });
  }

  setActiveTab(tab: string): void {
    this.activeTab = tab;
  }

  planAnotherShipment(): void {
    // Navigate back to shipment form
    this.router.navigate(['/shipment']);
  }

  bookSelectedRoute(): void {
    console.log('Booking selected route');
    // Get the recommended route
    this.routes$.pipe(take(1)).subscribe(routes => {
      const selectedRoute = routes.find(route => route.isRecommended);
      if (selectedRoute) {
        console.log('Selected route for booking:', selectedRoute);
        
        // Create a booking ID based on current route and shipment data
        const bookingId = this.generateBookingId(selectedRoute);
        
        // FIXED: Get the actual logged-in user's email
        const currentUserEmail = this.getCurrentUserEmail();
        console.log('👤 Using user email for booking:', currentUserEmail);
        
        // Store booking data in localStorage for frontend use
        const bookingData = {
          booking_id: bookingId,
          selected_route: selectedRoute,
          shipment_params: this.shipmentParams,
          user_email: currentUserEmail, // FIXED: Use actual user email
          created_at: new Date().toISOString()
        };
        localStorage.setItem('current_booking', JSON.stringify(bookingData));
        
        // Send booking data to backend for storage
        this.shipmentService.storeBooking(bookingData).subscribe({
          next: (response) => {
            console.log('✅ Booking stored in backend:', response);
            // Navigate to booking-confirmed page with booking ID
            this.router.navigate(['/booking-confirmed', bookingId]);
          },
          error: (error) => {
            console.error('❌ Error storing booking in backend:', error);
            // Still navigate even if backend storage fails - frontend has the data
            this.router.navigate(['/booking-confirmed', bookingId]);
          }
        });
      }
    });
  }

  /**
   * Get the current logged-in user's email from various sources
   */
  private getCurrentUserEmail(): string {
    // Try to get user email from multiple sources
    
    // 1. Try currentUser in localStorage
    try {
      const currentUser = localStorage.getItem('currentUser');
      if (currentUser) {
        const userData = JSON.parse(currentUser);
        if (userData.email) {
          console.log('📧 Found user email from currentUser:', userData.email);
          return userData.email;
        }
      }
    } catch (error) {
      console.warn('Error parsing currentUser:', error);
    }
    
    // 2. Try user data from localStorage
    try {
      const user = localStorage.getItem('user');
      if (user) {
        const userData = JSON.parse(user);
        if (userData.email) {
          console.log('📧 Found user email from user:', userData.email);
          return userData.email;
        }
      }
    } catch (error) {
      console.warn('Error parsing user:', error);
    }
    
    // 3. Try to decode JWT token to get user email
    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token');
      if (token) {
        // Decode JWT token (basic decode, not verification)
        const payload = JSON.parse(atob(token.split('.')[1]));
        if (payload.sub) {
          console.log('📧 Found user email from token:', payload.sub);
          return payload.sub;
        }
      }
    } catch (error) {
      console.warn('Error decoding token:', error);
    }
    
    // 4. Fallback to a default email if none found
    console.warn('⚠️ No user email found, using fallback');
    return 'user@example.com';
  }
  
  private generateBookingId(route: Route): string {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    const timestamp = Date.now().toString(36).slice(-4).toUpperCase();
    return `SHP-${year}${month}${day}-${timestamp}`;
  }
  
  calculateBarWidth(value: number, metric: string): number {
    // 🔧 FIX: Use dynamic max values based on actual data for better scaling
    let maxValue: number;
    
    this.routes$.pipe(take(1)).subscribe(routes => {
      if (routes && routes.length > 0) {
        // Calculate dynamic max values from actual route data
        const costs = routes.map(r => r.totalCost);
        const times = routes.map(r => r.duration);
        const emissions = routes.map(r => r.emissions.amount);
        
        this.dynamicMaxValues = {
          cost: Math.max(...costs) * 1.1, // Add 10% padding for better visualization
          time: Math.max(...times) * 1.1,
          emissions: Math.max(...emissions) * 1.1
        };
      }
    });
    
    // Use dynamic max value if available, otherwise fallback to static
    switch(metric) {
      case 'cost':
        maxValue = this.dynamicMaxValues.cost || this.maxValues.cost;
        break;
      case 'time':
        maxValue = this.dynamicMaxValues.time || this.maxValues.time;
        break;
      case 'emissions':
        maxValue = this.dynamicMaxValues.emissions || this.maxValues.emissions;
        break;
      default:
        maxValue = 100;
    }
    
    // Calculate percentage with improved scaling
    let percentage = (value / maxValue) * 100;
    
    // Ensure minimum visibility (15%) and maximum of 100%
    return Math.min(Math.max(percentage, this.minBarWidth), 100);
  }
  
  // 🔧 NEW: Get proper route label for charts (full transport mode combination)
  getRouteChartLabel(route: Route): string {
    return route.transportModes.map(mode => mode.type).join(' → ');
  }
  
  // 🔧 NEW: Format emissions value properly (kg instead of g)
  formatEmissionsValue(route: Route): string {
    const value = route.emissions.amount;
    // If value is very small (likely already in kg), show as kg
    if (value < 10) {
      return `${value.toFixed(2)}kg`;
    }
    // If value is large (likely in grams), convert to kg
    else if (value > 100) {
      return `${(value / 1000).toFixed(2)}kg`;
    }
    // For medium values, show as-is with kg
    else {
      return `${value.toFixed(1)}kg`;
    }
  }
  
  getRouteLabel(route: Route, routes: Route[]): string {
    if (route.isRecommended) {
      return 'Recommended Route';
    } else if (route.emissions.impact === 'Excellent') {
      return 'Eco-Friendly Route';
    } else {
      // Calculate averages
      const avgCost = routes.reduce((sum, r) => sum + r.totalCost, 0) / routes.length;
      const avgDuration = routes.reduce((sum, r) => sum + r.duration, 0) / routes.length;
      if (route.totalCost < avgCost) {
        return 'Budget Route';
      } else if (route.duration < avgDuration) {
        return 'Fast Route';
      } else {
        return 'Alternative Route';
      }
    }
  }
  
  selectRoute(routeId: string): void {
    // Update the route service - this will trigger the AI summary generation
    this.routeService.selectRoute(routeId);
  }
  
  getImpactClass(impact: string): string {
    switch (impact) {
      case 'Excellent': return 'excellent';
      case 'Good': return 'good';
      case 'High': return 'high';
      default: return '';
    }
  }
  
  private prepareChartData(routes: Route[]): void {
    // Format data for CO2 emissions chart comparison
    this.emissionData = routes.map(route => {
      const label = route.transportModes.map(mode => mode.type).join(' + ');
      return {
        label: label,
        value: route.emissions.amount,
        color: this.getColorForEmission(route.emissions.amount),
        isRecommended: route.isRecommended
      };
    });
  }

  private getColorForEmission(amount: number): string {
    // Return color based on impact level using relative emissions
    // This is more reliable than fixed thresholds
    
    // Get routes through take(1) and subscribe instead of getValue()
    let color = '#FFC107'; // Default amber color
    
    this.routes$.pipe(take(1)).subscribe((routes: Route[]) => {
      if (routes && routes.length > 0) {
        // Find the route with this emission amount
        const route = routes.find((r: Route) => r.emissions.amount === amount);
        if (route) {
          // Use the impact level that was calculated using relative values
          switch (route.emissions.impact) {
            case 'Excellent': color = '#4CAF50'; break; // Green
            case 'Good': color = '#8BC34A'; break; // Light green
            case 'High': color = '#F44336'; break; // Red
            default: color = '#FFC107'; break; // Amber (fallback)
          }
        }
      }
    });
    
    // Fallback to simple threshold-based coloring
    if (color === '#FFC107') { // If we didn't find a matching route above
      if (amount < 1.0) return '#4CAF50';  // Green for very low
      if (amount < 2.0) return '#8BC34A';  // Light green for low
      if (amount < 3.0) return '#FFC107';  // Amber for medium
      return '#F44336';  // Red for high emissions
    }
    
    return color;
  }

  goToShipment(): void {
    this.router.navigate(['/shipment']);
  }

  proceedToBooking(): void {
    this.router.navigate(['/payment'], { 
      state: { 
        selectedRoute: this.selectedRoute,
        shipmentParams: this.shipmentParams
      } 
    });
  }

  // Add method to generate route summaries
  private generateRouteSummaries(routes: Route[]): void {
    routes.forEach((route, index) => {
      // 🔧 FIX: Check for temporary descriptions that need AI summaries
      if (!route.description || 
          route.description === 'Route Option' || 
          route.description.includes('generating AI summary...') ||
          route.description.includes('Eco-optimized') || 
          route.description.includes('Fast route') || 
          route.description.includes('Alternative route')) {
        
        // Determine route type for tailored summaries
        let routeType = 'standard';
        if (route.isRecommended) {
          routeType = 'recommended';
        } else if (route.ecoScore.score > 85) {
          routeType = 'eco';
        } else if (route.totalCost < 6000) {
          routeType = 'budget';
        } else if (route.duration < 15) {
          routeType = 'fast';
        } else {
          routeType = 'alternative';
        }

        console.log(`[RouteSimulation] Generating summary for route ${index} (${routeType}):`, route);

        // 🔧 IMMEDIATE: Set a better temporary description right away
        const transportModeString = route.transportModes.map(m => m.type).join(' → ');
        const immediateDescription = this.getImmediateDescription(routeType, transportModeString, route);
        
        // Update the route immediately with better description
        route.description = immediateDescription;

        // Generate Claude summary for this route
        const routeData = {
          from_city: this.shipmentParams?.from_city || 'Origin',
          to_city: this.shipmentParams?.to_city || 'Destination',
          selected_mode: route.transportModes.map(m => m.type).join(' → '),
          eta_hours: route.duration,
          cost: route.totalCost,
          co2_kg: route.emissions.amount,
          eco_score: route.ecoScore.score,
          route_type: routeType,
          detailed_analysis: false // Individual route cards get concise summaries
        };

        this.subscriptions.push(
          this.shipmentService.generateSummary(routeData).subscribe({
            next: (response) => {
              console.log(`[RouteSimulation] Generated summary for ${routeType} route ${index}:`, response);
              if (response && response.summary) {
                // 🔧 FIX: Update the route description directly and force UI update
                this.routes$.pipe(take(1)).subscribe(currentRoutes => {
                  const updatedRoutes = currentRoutes.map(r => 
                    r.id === route.id ? { ...r, description: response.summary } : r
                  );
                  this.routeService.setRoutes(updatedRoutes);
                });
              }
            },
            error: (error) => {
              console.error(`[RouteSimulation] Error generating summary for route ${index}:`, error);
              // Keep the immediate description if Claude fails
              console.log(`[RouteSimulation] Keeping immediate description for route ${index}`);
            }
          })
        );
      }
    });
  }

  // 🔧 NEW: Get immediate description for routes while waiting for AI
  private getImmediateDescription(routeType: string, transportModes: string, route: Route): string {
    const descriptions = {
      'recommended': `This ${transportModes} route offers the optimal balance of sustainability, cost-efficiency at $${route.totalCost.toLocaleString()}, and reliable delivery time. Recommended by our AI with an excellent eco-score of ${route.ecoScore.score}/100.`,
      'eco': `This environmentally conscious ${transportModes} route minimizes CO₂ emissions with an outstanding eco-score of ${route.ecoScore.score}/100, making it the perfect choice for sustainable logistics while maintaining cost-effectiveness.`,
      'budget': `This cost-effective ${transportModes} route delivers exceptional value at just $${route.totalCost.toLocaleString()}, offering significant savings while maintaining reliable service standards and reasonable delivery times.`,
      'fast': `This express ${transportModes} route ensures rapid delivery in just ${route.estimatedTime.hours}h ${route.estimatedTime.minutes}m, making it ideal for time-critical shipments that require urgent logistics solutions.`,
      'alternative': `This reliable ${transportModes} route provides a solid alternative option with well-balanced performance across cost ($${route.totalCost.toLocaleString()}), delivery time, and environmental impact (eco-score: ${route.ecoScore.score}/100).`
    };
    
    return descriptions[routeType as keyof typeof descriptions] || 
           `${transportModes} route optimized for balanced performance across all key logistics metrics including cost, timing, and sustainability.`;
  }

  // Add method to generate main summary
  private generateMainSummary(recommendedRoute: Route): void {
    const routeData = {
      from_city: this.shipmentParams?.from_city || 'Origin',
      to_city: this.shipmentParams?.to_city || 'Destination',
      selected_mode: recommendedRoute.transportModes.map(m => m.type).join(' → '),
      eta_hours: recommendedRoute.duration,
      cost: recommendedRoute.totalCost,
      co2_kg: recommendedRoute.emissions.amount,
      eco_score: recommendedRoute.ecoScore.score,
      route_type: 'recommended',
      detailed_analysis: true // Main AI recommendation gets detailed analysis
    };

    this.subscriptions.push(
      this.shipmentService.generateSummary(routeData).subscribe({
        next: (response) => {
          console.log('[RouteSimulation] Generated detailed main summary:', response);
          if (response && response.summary) {
            this.summary = response.summary;
          }
        },
        error: (error) => {
          console.error('[RouteSimulation] Error generating main summary:', error);
          // Enhanced fallback summary for main recommendation
          this.summary = `After analyzing multiple multimodal transport combinations for your ${this.shipmentParams?.from_city || 'origin'} to ${this.shipmentParams?.to_city || 'destination'} shipment, I've selected the ${recommendedRoute.transportModes.map(m => m.type).join(' → ')} route as the optimal choice. This route achieves an outstanding eco-score of ${recommendedRoute.ecoScore.score}/100 while maintaining cost-efficiency at $${recommendedRoute.totalCost.toLocaleString()}. The ${recommendedRoute.duration}-hour delivery timeline ensures reliable service, and with only ${recommendedRoute.emissions.amount}kg of CO₂ emissions, this represents the ideal balance of sustainability, cost-effectiveness, and operational excellence for your logistics requirements.`;
        }
      })
    );
  }
}
