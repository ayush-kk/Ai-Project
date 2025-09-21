import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ShipmentService, ShipmentResponse } from '../../services/shipment.service';
import { RouteService } from '../../services/route.service';
import { Route } from '../../models/route.model';
import { Subject, Subscription } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

@Component({
  selector: 'app-agui-visualization',
  standalone: true,
  imports: [
    CommonModule
  ],
  templateUrl: './agui-visualization.component.html',
  styleUrls: ['./agui-visualization.component.scss']
})
export class AguiVisualizationComponent implements OnInit, OnDestroy {
  // Stream of agent messages
  messages: { role: 'agent' | 'tool' | 'system', content: string }[] = [];
  
  // Animation states
  isLoading = true;
  progressValue = 0;
  progressInterval: any;
  
  // For storing route data when response is received
  routes: Route[] = [];
  shipmentParams: any = null;
  
  // For cleanup
  private destroy$ = new Subject<void>();
  private subscriptions: Subscription[] = [];

  constructor(
    private router: Router,
    private shipmentService: ShipmentService,
    private routeService: RouteService
  ) {}

  ngOnInit(): void {
    console.log('[AGUI Visualization] Component initializing...');
    // Start the progress bar animation
    this.startProgressAnimation();
    
    // Get the latest shipment parameters
    this.shipmentParams = this.shipmentService.getLatestShipmentParams();
    
    if (!this.shipmentParams) {
      console.error('[AGUI Visualization] No shipment parameters found. Redirecting to shipment form.');
      this.router.navigate(['/shipment']);
      return;
    }
    
    // Add initial system message
    this.messages.push({
      role: 'system',
      content: 'Starting route planning with AI Agents...'
    });
    
    // Add thinking message from agent
    setTimeout(() => {
      this.messages.push({
        role: 'agent',
        content: `Planning optimal routes from ${this.shipmentParams.from_city || this.shipmentParams.origin} to ${this.shipmentParams.to_city || this.shipmentParams.destination} for ${this.shipmentParams.weight}kg of ${this.shipmentParams.shipment_type || this.shipmentParams.itemType}...`
      });
    }, 1000);
    
    // Make the API call to plan the shipment
    this.shipmentService.planShipmentWithAgui(this.shipmentParams)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: ShipmentResponse) => {
          console.log('[AGUI Visualization] Received response:', response);
          
          // Process agent messages if available
          if (response.agui_messages && response.agui_messages.length > 0) {
            response.agui_messages.forEach(message => {
              this.messages.push({
                role: message.role || 'agent',
                content: message.content
              });
            });
          } else {
            // Add a default message if none provided
            this.messages.push({
              role: 'agent',
              content: 'I\'ve analyzed your shipment requirements and found several route options based on emissions, cost, and time factors.'
            });
          }
          
          // Process route data
          if (response.scenarios && response.scenarios.length > 0) {
            // Convert backend routes to frontend format
            this.routes = response.scenarios.map(scenario => 
              this.routeService.mapBackendToFrontendRoute(scenario)
            );
            
            // Mark recommended route if specified
            if (response.selected && response.selected.route_mode) {
              const selectedId = response.selected.route_mode;
              const recommendedRoute = this.routes.find(r => 
                r.transportModes.map(m => m.type).join(',') === selectedId
              );
              
              if (recommendedRoute) {
                recommendedRoute.isRecommended = true;
              } else if (this.routes.length > 0) {
                // Default to first route if selected not found
                this.routes[0].isRecommended = true;
              }
            } else if (this.routes.length > 0) {
              // Default to first route if no selection provided
              this.routes[0].isRecommended = true;
            }
            
            // Store routes in service for route-simulation component
            this.routeService.setRoutes(this.routes);
            console.log('[AGUI Visualization] Routes set in service:', this.routes);
            
            // Add final message about completion
            this.messages.push({
              role: 'system',
              content: `Found ${this.routes.length} optimal routes. Click "View Routes" to see the detailed comparison.`
            });
          } else {
            console.error('[AGUI Visualization] No routes returned from backend');
            this.messages.push({
              role: 'system',
              content: 'Unable to find suitable routes. Please try adjusting your shipment parameters.'
            });
          }
          
          // Finish animation
          this.isLoading = false;
          this.stopProgressAnimation();
        },
        error: (error) => {
          console.error('[AGUI Visualization] Error from planning:', error);
          this.messages.push({
            role: 'system',
            content: 'An error occurred while planning routes. Please try again later.'
          });
          
          // Stop animation
          this.isLoading = false;
          this.stopProgressAnimation();
        }
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.stopProgressAnimation();
    this.subscriptions.forEach(sub => sub.unsubscribe());
  }

  // Start the progress bar animation
  private startProgressAnimation(): void {
    this.progressValue = 0;
    this.progressInterval = setInterval(() => {
      // Increase progress, but slow down as it approaches completion
      const remaining = 100 - this.progressValue;
      const increment = Math.max(0.5, remaining / 20);
      
      this.progressValue = Math.min(95, this.progressValue + increment);
    }, 300);
  }

  // Stop the progress animation
  private stopProgressAnimation(): void {
    if (this.progressInterval) {
      clearInterval(this.progressInterval);
      this.progressValue = 100; // Complete the progress bar
    }
  }

  // Navigate to route simulation with the calculated routes
  viewRoutes(): void {
    if (this.routes.length > 0) {
      // Ensure routes are set in the RouteService before navigation
      this.routeService.setRoutes(this.routes);
      console.log('[AGUI Visualization] Routes set in RouteService before navigation:', this.routes);
    } else {
      console.warn('[AGUI Visualization] No routes available to set in RouteService.');
    }
    this.router.navigate(['/route-simulation']);
  }

  // Go back to shipment form
  goBack(): void {
    this.router.navigate(['/shipment']);
  }
}