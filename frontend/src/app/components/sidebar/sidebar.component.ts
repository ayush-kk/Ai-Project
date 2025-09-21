import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router, NavigationEnd } from '@angular/router';
import { UserProfileComponent } from '../user-profile/user-profile.component';
import { AuthService } from '../../services/auth.service';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-sidebar',
  templateUrl: './sidebar.component.html',
  styleUrls: ['./sidebar.component.scss'],
  standalone: true,
  imports: [CommonModule, RouterModule, UserProfileComponent]
})
export class SidebarComponent implements OnInit {
  menuItems = [
    { name: 'Home', icon: 'home', route: '/dashboard', active: false },
    { name: 'Plan Shipment', icon: 'map', route: '/shipment', active: false },
    { name: 'My Shipments', icon: 'box', route: '/shipment-data', active: false },
    { name: 'Logout', icon: 'logout', route: '/logout', active: false }
  ];
  
  currentRoute: string = '';

  constructor(
    private router: Router,
    private authService: AuthService
  ) {}
  
  ngOnInit() {
    // Set initial active state based on current URL
    this.currentRoute = this.router.url;
    this.updateActiveItem(this.currentRoute);
    
    // Subscribe to route changes to update active menu item
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: any) => {
      this.currentRoute = event.url;
      this.updateActiveItem(this.currentRoute);
    });
  }
  
  updateActiveItem(currentUrl: string) {
    // Reset all items to inactive first
    this.menuItems.forEach(item => item.active = false);
    
    // More precise route matching logic
    let activeItem = null;
    
    if (currentUrl === '/dashboard' || currentUrl === '/') {
      // Only activate Home when explicitly on dashboard
      activeItem = this.menuItems.find(item => item.route === '/dashboard');
    } else if (currentUrl === '/shipment' || currentUrl.startsWith('/shipment/')) {
      // Activate Plan Shipment for shipment routes
      activeItem = this.menuItems.find(item => item.route === '/shipment');
    } else if (currentUrl === '/shipment-data' || currentUrl.startsWith('/shipment-data/')) {
      // Activate My Shipments for shipment-data routes
      activeItem = this.menuItems.find(item => item.route === '/shipment-data');
    }
    // Note: Logout should never be active, and other routes don't have sidebar matches
    
    // Only set active if we found a matching item
    if (activeItem) {
      activeItem.active = true;
    }
    
    console.log('Route updated:', currentUrl, 'Active item:', activeItem?.name || 'None');
  }

  setActive(selectedItem: any) {
    // Reset all items to inactive
    this.menuItems.forEach(item => item.active = false);
    // Set the clicked item to active
    selectedItem.active = true;
  }

  isActive(route: string): boolean {
    // Use the active property from menuItems for consistency
    const menuItem = this.menuItems.find(item => item.route === route);
    return menuItem ? menuItem.active : false;
  }

  navigate(item: any) {
    console.log('Navigating to:', item.name, item.route);
    
    if (item.name === 'Logout') {
      // Handle logout with proper AuthService method
      this.authService.logout();
      return;
    }
    
    // Set active state for non-logout items
    this.setActive(item);
    
    // Navigate to the route
    this.router.navigate([item.route]).then(
      (success) => {
        if (success) {
          console.log('✅ Navigation successful to:', item.route);
        } else {
          console.log('❌ Navigation failed to:', item.route);
        }
      }
    ).catch(error => {
      console.error('Navigation error:', error);
    });
  }

  getIcon(icon: string): string {
    const icons: {[key: string]: string} = {
      'home': '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>',
      'map': '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="10" r="3"></circle><path d="M12 21.7C17.3 17 20 13 20 10a8 8 0 1 0-16 0c0 3 2.7 7 8 11.7z"></path></svg>',
      'box': '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>',
      'ticket': '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v2z"></path><path d="M13 5v2"></path><path d="M13 17v2"></path><path d="M13 11v2"></path></svg>',
      'logout': '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>'
    };
    
    return icons[icon] || '';
  }
}
