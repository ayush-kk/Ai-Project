import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClientModule } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { StatCardComponent } from '../../components/stat-card/stat-card.component';
import { ChartComponent } from '../../components/chart/chart.component';
import { SidebarComponent } from '../../components/sidebar/sidebar.component';
import { CouponsComponent } from '../../components/coupons/coupons.component';
import { ShipmentsTableComponent } from '../../components/shipments-table/shipments-table.component';
import { DashboardService, DashboardData, DashboardStats } from '../../services/dashboard.service';

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css'],
  standalone: true,
  imports: [CommonModule, HttpClientModule, StatCardComponent, ChartComponent, SidebarComponent, CouponsComponent, ShipmentsTableComponent]
})
export class DashboardComponent implements OnInit, OnDestroy {
  // Loading states
  isLoading = true;
  isRefreshing = false;
  error: string | null = null;
  
  // Modal state
  showCouponsModal = false;
  
  // Dashboard data
  userName = 'Loading...';
  totalShipments = 0;
  selectedCoupon: any = null;
  lastUpdated: Date = new Date();
  
  // Subscriptions for real-time updates
  private dashboardSubscription?: Subscription;
  private realTimeSubscription?: Subscription;
  
  stats = [
    {
      title: 'Green Impact Score',
      value: '0',
      change: 'Loading...',
      icon: 'leaf',
      color: 'green'
    },
    {
      title: 'Total Savings',
      value: '$0',
      change: 'Loading...',
      icon: 'dollar',
      color: 'blue'
    },
    {
      title: 'CO₂ Saved',
      value: '0kg',
      change: 'Loading...',
      icon: 'cloud',
      color: 'purple'
    },
    {
      title: 'Active Coupons',
      value: '0',
      change: 'Loading...',
      icon: 'ticket',
      color: 'orange'
    }
  ];

  recentShipments: any[] = [];
  coupons: any[] = [];
  chartData: any = null;

  constructor(private dashboardService: DashboardService) {}

  ngOnInit(): void {
    this.loadDashboardData();
    this.startRealTimeUpdates();
  }

  ngOnDestroy(): void {
    // Clean up subscriptions to prevent memory leaks
    if (this.dashboardSubscription) {
      this.dashboardSubscription.unsubscribe();
    }
    if (this.realTimeSubscription) {
      this.realTimeSubscription.unsubscribe();
    }
  }

  loadDashboardData(): void {
    this.isLoading = true;
    this.error = null;

    this.dashboardSubscription = this.dashboardService.getDashboardData().subscribe({
      next: (data: DashboardData) => {
        console.log('✅ Dashboard data loaded:', data);
        this.updateDashboardData(data);
        this.isLoading = false;
        this.lastUpdated = new Date();
      },
      error: (error) => {
        console.error('❌ Error loading dashboard data:', error);
        this.handleError(error);
        this.isLoading = false;
      }
    });
  }

  startRealTimeUpdates(): void {
    // Start real-time updates every 30 seconds
    this.realTimeSubscription = this.dashboardService.getRealTimeDashboardData().subscribe({
      next: (data: DashboardData) => {
        console.log('🔄 Real-time dashboard update:', data);
        this.updateDashboardData(data);
        this.isRefreshing = false;
        this.lastUpdated = new Date();
      },
      error: (error) => {
        console.error('❌ Error in real-time update:', error);
        this.isRefreshing = false;
      }
    });
  }

  updateDashboardData(data: DashboardData): void {
    // Update user info
    this.userName = data.userName || 'User';
    this.totalShipments = data.stats.totalShipments;

    // Update stats cards
    this.stats = [
      {
        title: 'Green Impact Score',
        value: data.stats.greenImpactScore.toString(),
        change: data.stats.changeMetrics.greenImpactChange,
        icon: 'leaf',
        color: 'green'
      },
      {
        title: 'Total Savings',
        value: `$${data.stats.totalSavings.toLocaleString()}`,
        change: data.stats.changeMetrics.savingsChange,
        icon: 'dollar',
        color: 'blue'
      },
      {
        title: 'CO₂ Saved',
        value: `${data.stats.co2Saved}kg`,
        change: data.stats.changeMetrics.co2Change,
        icon: 'cloud',
        color: 'purple'
      },
      {
        title: 'Active Coupons',
        value: data.stats.activeCoupons.toString(),
        change: data.stats.changeMetrics.couponsChange,
        icon: 'ticket',
        color: 'orange'
      }
    ];

    // Update other components data
    this.recentShipments = data.recentShipments;
    this.coupons = data.coupons;
    this.chartData = data.chartData;
  }

  handleError(error: any): void {
    if (error.status === 401) {
      this.error = 'Authentication required. Please log in again.';
    } else if (error.status === 403) {
      this.error = 'Access denied. Please check your permissions.';
    } else if (error.status === 0) {
      this.error = 'Backend server is not available. Please check your connection.';
    } else {
      this.error = error.message || 'Failed to load dashboard data. Please try again.';
    }
  }

  refreshDashboard(): void {
    console.log('🔄 Manually refreshing dashboard...');
    this.isRefreshing = true;
    this.loadDashboardData();
  }

  onCouponClick(coupon: any): void {
    this.selectedCoupon = coupon;
    console.log('Coupon selected:', coupon);
    // You can implement coupon activation logic here
  }

  // Method to show all coupons modal
  showAllCoupons(): void {
    this.showCouponsModal = true;
  }

  // Method to close coupons modal
  closeCouponsModal(): void {
    this.showCouponsModal = false;
  }

  // Method to get formatted last updated time
  getLastUpdatedTime(): string {
    return this.lastUpdated.toLocaleTimeString();
  }
}
