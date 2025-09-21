import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Observable, Subscription, interval, BehaviorSubject, of } from 'rxjs';
import { switchMap, delay, take, tap, filter } from 'rxjs/operators';
import { RouteService } from '../../services/route.service';
import { Route, TransportMode } from '../../models/route.model';
import { ShipmentService, AguiMessage, AguiResponse, ShipmentResponse } from '../../services/shipment.service';

interface AgentStep {
  id: number;
  agent: string;
  action: string;
  detail: string;
  status: 'pending' | 'active' | 'completed' | 'failed';
  startTime?: Date;
  endTime?: Date;
}

interface AgentVisualizationState {
  currentStep: number;
  steps: AgentStep[];
  progress: number;
  overallStatus: 'initializing' | 'processing' | 'completed' | 'failed';
  routeOptions: any[];
  messages: AguiMessage[];
}

@Component({
  selector: 'app-agui-visualization',
  templateUrl: './agui-visualization.component.html',
  styleUrls: ['./agui-visualization.component.scss'],
  standalone: true,
  imports: [CommonModule]
})
export class AguiVisualizationComponent implements OnInit, OnDestroy {
  private subscriptions: Subscription[] = [];
  
  // Track the current state of the agent visualization
  state: AgentVisualizationState = {
    currentStep: 0,
    steps: [
      { 
        id: 1, 
        agent: 'Scenario Agent',
        action: 'Generating route options',
        detail: 'Analyzing possible transportation modes for your shipment...',
        status: 'pending'
      },
      { 
        id: 2, 
        agent: 'Decision Agent',
        action: 'Evaluating and optimizing routes',
        detail: 'Calculating emissions impact and ranking routes based on your preferences...',
        status: 'pending'
      },
      {
        id: 3,
        agent: 'Discount Agent',
        action: 'Checking for applicable discounts',
        detail: 'Searching for eco-discounts that match your routes...',
        status: 'pending'
      },
      {
        id: 4,
        agent: 'Communication Agent',
        action: 'Finalizing recommendation',
        detail: 'Preparing final route recommendations with Claude 3.5...',
        status: 'pending'
      }
    ],
    progress: 0,
    overallStatus: 'initializing',
    routeOptions: [],
    messages: []
  };

  // Animation timing (milliseconds)
  private stepDuration = 2500;  // How long each step takes to "process" in fallback mode
  
  // Track route data and loading state
  shipmentParams: any;
  routeData$: Observable<any> = of(null);
  aguiResponse$: Observable<AguiResponse | null>;
  routes$: Observable<Route[]>; // Added missing routes$ property

  // Flag to determine if we're using real AGUI data or fallback
  usingRealAguiData = false;

  constructor(
    public router: Router,
    private routeService: RouteService,
    private shipmentService: ShipmentService
  ) {
    this.aguiResponse$ = this.shipmentService.aguiResponse$;
    this.routes$ = this.routeService.routes$; // Initialize the routes$ property
  }

  ngOnInit(): void {
    // Get the stored shipment parameters from service
    this.shipmentParams = this.shipmentService.getLatestShipmentParams();
    
    if (!this.shipmentParams) {
      // If no params, redirect back to shipment form
      this.router.navigate(['/shipment']);
      return;
    }

    // Subscribe to AGUI responses
    this.subscriptions.push(
      this.aguiResponse$.pipe(
        filter(response => !!response)
      ).subscribe(response => {
        if (response) {
          this.usingRealAguiData = true;
          this.updateStateFromAguiResponse(response);
        }
      })
    );

    // Start the actual planning process with AGUI
    this.startShipmentPlanning();
    
    // If we don't get real AGUI data within a timeout, fall back to simulated visualization
    setTimeout(() => {
      if (!this.usingRealAguiData) {
        console.log('Using fallback AGUI visualization mode');
        this.startVisualization();
      }
    }, 3000);
  }

  ngOnDestroy(): void {
    // Clean up all subscriptions
    this.subscriptions.forEach(sub => sub.unsubscribe());
  }

  private startShipmentPlanning(): void {
    if (!this.shipmentParams) return;
    
    // Start the shipment planning process using the AGUI protocol
    this.subscriptions.push(
      this.shipmentService.startAguiPlanningWithProtocol(this.shipmentParams)
        .subscribe({
          error: (error) => {
            console.error('Error in AGUI protocol:', error);
            this.state.overallStatus = 'failed';
            
            // If AGUI fails, fall back to standard endpoint
            if (!this.usingRealAguiData) {
              this.fallbackToStandardEndpoint();
            }
          }
        })
    );
  }

  private fallbackToStandardEndpoint(): void {
    console.log('Falling back to standard endpoint...');
    
    if (!this.shipmentParams) {
      this.router.navigate(['/shipment']);
      return;
    }
    
    // Update UI to show we're falling back
    this.state.steps.forEach(step => {
      if (step.status === 'pending') {
        step.status = 'active';
      }
    });
    
    // Call the standard shipment planning endpoint
    this.subscriptions.push(
      this.shipmentService.planShipment(this.shipmentParams).subscribe({
        next: (response) => {
          console.log('Standard endpoint returned:', response);
          
          // Prepare route data and update state
          this.prepareRouteData(response);
          this.state.overallStatus = 'completed';
          this.state.progress = 100;
          
          // IMPORTANT: Do not auto-redirect, wait for user interaction
          console.log('Standard endpoint complete - waiting for user to proceed manually');
          // No timeout to redirect anymore
        },
        error: (err) => {
          console.error('Error with standard endpoint:', err);
          this.state.overallStatus = 'failed';
        }
      })
    );
  }

  // Update the visualization state based on the AGUI protocol response
  private updateStateFromAguiResponse(response: AguiResponse): void {
    console.log('Received AGUI response:', response);
    
    // Update messages
    this.state.messages = response.messages || [];
    
    // Update progress
    this.state.progress = response.progress || 0;
    
    // Update overall status
    if (response.status === 'completed') {
      console.log('AGUI processing complete, preparing route data');
      this.state.overallStatus = 'completed';
      
      // If we have route results, store them but don't auto-redirect
      if (response.result) {
        this.prepareRouteData(response.result);
        
        // IMPORTANT: We're completely disabling automatic redirection
        // Users must click the "View Route Options" button to proceed
        // This ensures they can see the full AGUI visualization
        console.log('Route data prepared, waiting for user to proceed manually');
        
        // No auto-redirect setTimeout here anymore
      }
    } else if (response.status === 'failed') {
      this.state.overallStatus = 'failed';
    } else {
      this.state.overallStatus = 'processing';
    }
    
    // Update steps based on messages
    if (response.messages && response.messages.length > 0) {
      this.updateStepsFromMessages(response.messages);
    }
  }
  
  // Map AGUI protocol messages to agent steps
  private updateStepsFromMessages(messages: AguiMessage[]): void {
    const agentStatusMap: Record<string, 'pending' | 'active' | 'completed' | 'failed'> = {
      'Scenario Agent': 'pending',
      'Decision Agent': 'pending',
      'Discount Agent': 'pending',
      'Communication Agent': 'pending'
    };
    
    // Process messages to determine agent statuses
    messages.forEach(msg => {
      const agentName = msg.agent_name;
      if (!agentName) return;
      
      if (msg.message_type === 'status') {
        if (msg.content.includes('started')) {
          agentStatusMap[agentName] = 'active';
        } else if (msg.content.includes('completed')) {
          agentStatusMap[agentName] = 'completed';
        } else if (msg.content.includes('failed')) {
          agentStatusMap[agentName] = 'failed';
        }
      }
    });
    
    // Update step statuses
    this.state.steps.forEach((step, index) => {
      if (step.agent in agentStatusMap) {
        step.status = agentStatusMap[step.agent];
        
        // Set start/end times for active/completed steps
        if (step.status === 'active' && !step.startTime) {
          step.startTime = new Date();
        } else if (step.status === 'completed' && !step.endTime) {
          step.endTime = new Date();
        }
      }
    });
    
    // Determine current active step
    const activeStepIndex = this.state.steps.findIndex(step => step.status === 'active');
    if (activeStepIndex >= 0) {
      this.state.currentStep = activeStepIndex;
    } else {
      // If no active step, find the last completed step
      const completedSteps = this.state.steps.filter(step => step.status === 'completed');
      this.state.currentStep = completedSteps.length > 0 ? 
        this.state.steps.indexOf(completedSteps[completedSteps.length - 1]) + 1 : 0;
    }
  }

  // Fallback method to use when real AGUI data is not available
  private startVisualization(): void {
    this.state.overallStatus = 'processing';
    
    // Process each step sequentially with delays to simulate agent work
    const simulation$ = of(this.state.steps[0]).pipe(
      // Simulate the first step starting
      tap(step => {
        this.state.currentStep = 0;
        this.state.steps[0].status = 'active';
        this.state.steps[0].startTime = new Date();
        this.updateProgress();
      }),
      delay(this.stepDuration),
      // Complete first step and move to next steps
      switchMap(() => {
        this.completeStep(0);
        // Process remaining steps sequentially
        return interval(this.stepDuration).pipe(
          take(this.state.steps.length - 1),
          tap(i => {
            const stepIndex = i + 1;
            this.state.currentStep = stepIndex;
            this.state.steps[stepIndex].status = 'active';
            this.state.steps[stepIndex].startTime = new Date();
            this.updateProgress();
          }),
          delay(this.stepDuration),
          tap(i => {
            const stepIndex = i + 1;
            this.completeStep(stepIndex);
          })
        );
      }),
      // Finalize visualization but don't redirect
      tap({
        complete: () => {
          this.state.overallStatus = 'completed';
          this.state.progress = 100;
          
          // Generate simulated routes if we have no real data
          this.routes$.pipe(take(1)).subscribe((routes: Route[]) => {
            // Check if routes array exists and has length without using getValue()
            if (!routes || routes.length === 0) {
              const simulatedRoutes = this.generateSimulatedRoutes();
              this.routeService.setRoutes(simulatedRoutes);
              console.log('Simulated routes generated, waiting for user to proceed manually');
            }
          });
          
          // No automatic navigation - user must click the button to proceed
        }
      })
    );

    // Only start simulation if we're not using real AGUI data
    if (!this.usingRealAguiData) {
      this.subscriptions.push(simulation$.subscribe());
    }
  }

  private completeStep(stepIndex: number): void {
    this.state.steps[stepIndex].status = 'completed';
    this.state.steps[stepIndex].endTime = new Date();
    this.updateProgress();
  }

  private updateProgress(): void {
    const completedSteps = this.state.steps.filter(step => step.status === 'completed').length;
    this.state.progress = Math.round((completedSteps / this.state.steps.length) * 100);
  }

  // Helper method to format timestamp (for UI display)
  formatTime(date?: Date): string {
    if (!date) return '';
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  // Helper method to get time elapsed in seconds
  getElapsedTime(start?: Date, end?: Date): string {
    if (!start) return '';
    const endTime = end || new Date();
    const seconds = (endTime.getTime() - start.getTime()) / 1000;
    return seconds.toFixed(2) + 's';
  }

  // Public method to navigate to shipment page
  goBackToShipment(): void {
    this.router.navigate(['/shipment']);
  }
  
  // Helper to get thinking content for a specific agent
  getThinkingContentForAgent(agentName: string): string {
    if (!this.usingRealAguiData || !this.state.messages.length) {
      return this.getFallbackThinkingContent(agentName);
    }
    
    // Find the latest thinking message for the agent
    const messages = this.state.messages
      .filter(msg => msg.agent_name === agentName && msg.message_type === 'thinking')
      .sort((a, b) => b.timestamp - a.timestamp);
      
    if (messages.length > 0) {
      return messages[0].content;
    }
    
    return this.getFallbackThinkingContent(agentName);
  }
  
  // Fallback thinking content for when no real messages are available
  private getFallbackThinkingContent(agentName: string): string {
    switch(agentName) {
      case 'Scenario Agent':
        return "I'm exploring multimodal transport combinations for this route. Evaluating rail, EV trucks, ships, and other eco-friendly options based on your preferences.";
      case 'Decision Agent':
        return "Calculating CO₂ emissions for each transport mode. Rail produces approximately 0.015 kg/ton-km while trucks produce 0.092 kg/ton-km. For your shipment, I'm identifying the optimal balance.";
      case 'Discount Agent':
        return "Checking for green shipping incentives and eco-friendly route discounts. Companies choosing routes with 30% lower emissions qualify for our eco-discount program.";
      case 'Communication Agent':
        return "I've identified the optimal routes based on all factors. Preparing a detailed explanation of why each route was selected and the environmental impact of your choices.";
      default:
        return "Processing your shipment request...";
    }
  }

  // Helper method to generate simulated routes when no real data is available
  private generateSimulatedRoutes(): any[] {
    // Create some simulated routes based on the shipment parameters
    const origin = this.shipmentParams?.origin || 'Unknown Origin';
    const destination = this.shipmentParams?.destination || 'Unknown Destination';
    
    return [
      {
        id: '1',
        is_recommended: true,
        transport_modes: ['Rail', 'EV'],
        eta_hours: 18.75,
        total_cost: 7200,
        co2_kg: 1.15,
        eco_score: {
          score: 95,
        },
        description: `Eco-optimized route from ${origin} to ${destination}`
      },
      {
        id: '2',
        transport_modes: ['Highway', 'EV'],
        eta_hours: 12.5,
        total_cost: 8950,
        co2_kg: 2.34,
        eco_score: {
          score: 45,
        },
        description: `Fast route from ${origin} to ${destination}`
      },
      {
        id: '3',
        transport_modes: ['Ship', 'Rail', 'EV'],
        eta_hours: 28.25,
        total_cost: 5680,
        co2_kg: 1.68,
        eco_score: {
          score: 70,
        },
        description: `Cost-effective route from ${origin} to ${destination}`
      }
    ];
  }

  // Prepare route data without immediately navigating
  private prepareRouteData(response: ShipmentResponse): void {
    if (!response || !response.scenarios || response.scenarios.length === 0) {
      console.error('No route scenarios found in response');
      return;
    }

    // Map the backend route DTOs to frontend Route model objects
    const routes = response.scenarios.map((route: any) => 
      this.routeService.mapBackendToFrontendRoute(route)
    );
    
    // Mark the selected route as recommended if provided
    if (response.selected) {
      const selectedId = response.selected.route_mode || '';
      const selectedRoute = routes.find((r: Route) => 
        r.transportModes.map((m: TransportMode) => m.type).join(',') === selectedId
      );
      
      if (selectedRoute) {
        selectedRoute.isRecommended = true;
      } else if (routes.length > 0) {
        // If no selected route found, mark the first one
        routes[0].isRecommended = true;
      }
    } else if (routes.length > 0) {
      // If no selected route provided, mark the first one
      routes[0].isRecommended = true;
    }
    
    // Set the routes in the route service
    this.routeService.setRoutes(routes);
  }
  
  // Public method to manually navigate to route simulation
  proceedToResults(): void {
    // Set flag to allow navigation through the guard
    sessionStorage.setItem('manualAguiNavigation', 'true');
    console.log('User clicked to view results - setting manual navigation flag');
    this.router.navigate(['/route-simulation']);
  }
}