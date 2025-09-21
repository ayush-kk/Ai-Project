import { Component, OnInit } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { HeaderComponent } from './components/header/header.component';
import { filter } from 'rxjs/operators';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, HeaderComponent, CommonModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit {
  title = 'frontend';
  showHeader = false;
  
  // Make router public so it can be accessed in template
  constructor(public router: Router) {}
  
  ngOnInit() {
    // Listen to route changes to determine when to show the header
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: any) => {
      this.updateHeaderVisibility(event.url);
    });
    
    // Initialize header visibility based on current route
    this.updateHeaderVisibility(this.router.url);
  }
  
  private updateHeaderVisibility(url: string) {
    // FORCE HIDE HEADER ON LANDING PAGE - NEVER SHOW IT
    if (url === '/' || url === '' || url.startsWith('/#')) {
      this.showHeader = false;
      console.log(`Landing page detected (${url}) - FORCING header OFF`);
      return;
    }
    
    // Hide header on specific pages that have their own navigation
    const hideHeaderRoutes = [
      '/login',
      '/register',
      '/dashboard',
      '/shipment-data',
      '/route-simulation',
      '/shipment',
      '/agui-visualization'
    ];
    
    // Check if current URL matches any of the routes where header should be hidden
    this.showHeader = !hideHeaderRoutes.includes(url);
    
    // Also handle routes with parameters (like /booking-confirmed/123)
    if (url.startsWith('/booking-confirmed')) {
      this.showHeader = false;
    }
    
    console.log(`Route: ${url}, Show Header: ${this.showHeader}`);
  }
}
