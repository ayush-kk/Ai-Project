import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Route } from '../../models/route.model';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-route-details',
  templateUrl: './route-details.component.html',
  styleUrls: ['./route-details.component.scss'],
  standalone: true,
  imports: [CommonModule]
})
export class RouteDetailsComponent implements OnInit {
  route: Route | null = null;
  fromPage: string = '';

  constructor(private router: Router) {
    // Get route data from navigation state
    const navigation = this.router.getCurrentNavigation();
    if (navigation?.extras.state) {
      this.route = navigation.extras.state['route'];
      this.fromPage = navigation.extras.state['fromPage'] || 'route-simulation';
    }
  }

  ngOnInit(): void {
    // If no route data, redirect back
    if (!this.route) {
      this.goBack();
    }
  }

  goBack(): void {
    if (this.fromPage === 'route-simulation') {
      this.router.navigate(['/route-simulation']);
    } else {
      this.router.navigate(['/shipment']);
    }
  }

  selectThisRoute(): void {
    // Navigate back and select this route
    this.router.navigate(['/route-simulation'], {
      state: { selectRouteId: this.route?.id }
    });
  }

  proceedToBooking(): void {
    this.router.navigate(['/payment'], {
      state: { selectedRoute: this.route }
    });
  }

  // Helper methods
  getImpactClass(impact: string): string {
    switch (impact) {
      case 'Excellent': return 'excellent';
      case 'Good': return 'good';
      case 'High': return 'high';
      default: return '';
    }
  }

  getScoreClass(score: number): string {
    if (score >= 80) return 'excellent';
    if (score >= 60) return 'good';
    return 'high';
  }

  formatEmissions(amount: number): string {
    if (amount >= 1000) {
      return `${(amount / 1000).toFixed(2)} kg`;
    }
    return `${amount}g`;
  }

  // 🔧 NEW: Helper method to check if route has a specific transport mode
  hasTransportMode(modeType: string): boolean {
    if (!this.route) return false;
    return this.route.transportModes.some(mode => mode.type === modeType);
  }

  getTransportModeDescription(mode: string): string {
    const descriptions = {
      'Rail': 'Eco-friendly rail transport with low emissions and reliable scheduling',
      'EV': 'Electric vehicle delivery for zero-emission logistics',
      'Walk': 'Final mile walking delivery for urban accessibility',
      'Highway': 'Fast highway transport for time-critical deliveries',
      'Ship': 'Cost-effective sea freight for long-distance bulk transportation'
    };
    return descriptions[mode as keyof typeof descriptions] || 'Optimized transport solution';
  }

  getCostBreakdown(): Array<{mode: string, cost: number, percentage: number}> {
    if (!this.route) return [];
    
    // Simulate cost breakdown based on transport modes
    const totalCost = this.route.totalCost;
    const modes = this.route.transportModes;
    
    return modes.map((mode, index) => {
      // Distribute costs based on mode type (updated for your actual transport modes)
      let percentage: number;
      switch (mode.type) {
        case 'Ship': percentage = 0.4; break;  // Cost-effective for long distance
        case 'Rail': percentage = 0.35; break;  // Moderate cost, good efficiency
        case 'Highway': percentage = 0.3; break;  // Higher cost but fast
        case 'EV': percentage = 0.2; break;  // Electric vehicle delivery
        case 'Walk': percentage = 0.05; break;  // Very low cost, final mile
        default: percentage = 1 / modes.length;
      }
      
      return {
        mode: mode.type,
        cost: totalCost * percentage,
        percentage: percentage * 100
      };
    });
  }

  getTimeBreakdown(): Array<{mode: string, hours: number, description: string}> {
    if (!this.route) return [];
    
    const totalHours = this.route.duration;
    const modes = this.route.transportModes;
    
    return modes.map((mode, index) => {
      let hours: number;
      let description: string;
      
      switch (mode.type) {
        case 'Ship':
          hours = totalHours * 0.6;
          description = 'Sea freight transit time';
          break;
        case 'Rail':
          hours = totalHours * 0.5;
          description = 'Rail network transport';
          break;
        case 'Highway':
          hours = totalHours * 0.4;
          description = 'Highway trucking';
          break;
        case 'EV':
          hours = totalHours * 0.3;
          description = 'Electric vehicle delivery';
          break;
        case 'Walk':
          hours = Math.min(2, totalHours * 0.1); // Cap walking at 2 hours max
          description = 'Final mile delivery';
          break;
        default:
          hours = totalHours / modes.length;
          description = 'Standard transport time';
      }
      
      return { mode: mode.type, hours, description };
    });
  }
}