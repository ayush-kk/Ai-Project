import { Routes } from '@angular/router';
import { LoginComponent } from './components/login/login.component';
import { RegisterComponent } from './components/register/register.component';
import { DashboardComponent } from './pages/dashboard/dashboard.component';
import { LandingComponent } from './pages/landing/landing.component';
import { PageShipmentComponent } from './pages/page-shipment/page-shipment.component';
import { RouteSimulationComponent } from './components/route-simulation/route-simulation.component';
import { RouteDetailsComponent } from './components/route-details/route-details.component'; // 🔧 NEW: Import route details
import { BookingConfirmedComponent } from './pages/booking-confirmed/booking-confirmed.component';
import { ShipmentDataComponent } from './components/shipment-data/shipment-data.component';
import { authGuard } from './guards/auth.guard';
import { AguiVisualizationComponent } from './pages/agui-visualization/agui-visualization.component';
import { aguiVisualizationGuard } from './guards/agui-visualization.guard';

export const routes: Routes = [
  { path: '', component: LandingComponent },
  { path: 'login', component: LoginComponent },
  { path: 'register', component: RegisterComponent },
  { 
    path: 'dashboard', 
    component: DashboardComponent,
    canActivate: [authGuard]
  },
  {
    path: 'shipment',
    component: PageShipmentComponent,
    canActivate: [authGuard]
  },
  {
    path: 'agui-visualization',
    component: AguiVisualizationComponent,
    canActivate: [authGuard],
    canDeactivate: [aguiVisualizationGuard]  // Add the guard to prevent automatic navigation
  },
  {
    path: 'route-simulation',
    component: RouteSimulationComponent,
    canActivate: [authGuard]
  },
  {
    path: 'route-details', // 🔧 NEW: Add route details page
    component: RouteDetailsComponent,
    canActivate: [authGuard]
  },
  {
    path: 'booking-confirmed/:id',
    component: BookingConfirmedComponent,
    canActivate: [authGuard]
  },
  {
    path: 'booking-confirmed',
    component: BookingConfirmedComponent,
    canActivate: [authGuard]
  },
  {
    path: 'shipment-data',
    component: ShipmentDataComponent,
    canActivate: [authGuard]
  },
  // Redirect any unknown paths to landing page
  { path: '**', redirectTo: '' }
];
