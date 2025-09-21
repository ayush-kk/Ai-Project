import { Component, Input, OnInit, OnDestroy } from '@angular/core';
import { Route } from '../../models/route.model';
import { RouteService } from '../../services/route.service';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { Router } from '@angular/router';

@Component({
  selector: 'app-route-card',
  templateUrl: './route-card.component.html',
  styleUrls: ['./route-card.component.scss'],
  standalone: true,
  imports: [CommonModule]
})
export class RouteCardComponent implements OnInit, OnDestroy {
  @Input() route!: Route;
  ecoInsight: string = '';
  
  private subscription: Subscription | null = null;

  constructor(
    private routeService: RouteService,
    private router: Router
  ) {}
  
  ngOnInit(): void {
    // Subscribe to eco insight from Claude
    this.subscription = this.routeService.ecoInsight$.subscribe(insight => {
      if (insight) {
        this.ecoInsight = insight;
      } else {
        // Fallback text if no insight is available
        this.ecoInsight = 'Choosing this route reduces CO₂ emissions compared to the highest emission option';
      }
    });
  }
  
  ngOnDestroy(): void {
    if (this.subscription) {
      this.subscription.unsubscribe();
    }
  }

  selectRoute(): void {
    this.routeService.selectRoute(this.route.id);
  }

  viewDetails(): void {
    console.log('View details for route', this.route.id);
    
    this.router.navigate(['/route-details'], { 
      state: { 
        route: this.route,
        fromPage: 'route-simulation'
      }
    });
  }

  getImpactClass(impact: string): string {
    switch (impact) {
      case 'Excellent': return 'excellent';
      case 'Good': return 'good';
      case 'High': return 'high';
      default: return '';
    }
  }

  getImpactIcon(impact: string): string {
    switch (impact) {
      case 'Excellent': return 'eco';
      case 'Good': return 'sentiment_satisfied';
      case 'High': return 'warning';
      default: return 'help_outline';
    }
  }

  getScoreClass(score: number): string {
    if (score >= 80) return 'excellent';
    if (score >= 60) return 'good';
    return 'high';
  }

  getEmissionsPercentage(amount: number): number {
    // Calculate percentage based on the highest emission value (2340g in the example)
    const maxEmission = 2500;
    return 100 - (amount / maxEmission * 100);
  }
  
  // New method to format emissions in a more readable way
  formatEmissions(amount: number): string {
    if (amount >= 1000) {
      return `${(amount / 1000).toFixed(2)} kg`;
    }
    return `${amount}g`;
  }
}
