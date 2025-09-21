import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, interval } from 'rxjs';
import { switchMap, startWith } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export interface DashboardStats {
  greenImpactScore: number;
  totalSavings: number;
  co2Saved: number;
  activeCoupons: number;
  totalShipments: number;
  changeMetrics: {
    greenImpactChange: string;
    savingsChange: string;
    co2Change: string;
    couponsChange: string;
  };
}

export interface DashboardData {
  stats: DashboardStats;
  recentShipments: any[];
  coupons: any[];
  chartData: any;
  userName: string;
}

@Injectable({
  providedIn: 'root'
})
export class DashboardService {
  private baseUrl = environment.apiUrl || 'http://localhost:8000';

  constructor(private http: HttpClient) {}

  // Helper method to get auth headers
  private getAuthHeaders(): HttpHeaders {
    const token = localStorage.getItem('access_token');
    return new HttpHeaders({
      'Authorization': token ? `Bearer ${token}` : '',
      'Content-Type': 'application/json'
    });
  }

  // Get complete dashboard data with user authentication
  getDashboardData(): Observable<DashboardData> {
    const headers = this.getAuthHeaders();
    return this.http.get<DashboardData>(`${this.baseUrl}/api/dashboard`, { headers });
  }

  // Get real-time dashboard data with polling (every 30 seconds)
  getRealTimeDashboardData(): Observable<DashboardData> {
    return interval(30000).pipe(
      startWith(0),
      switchMap(() => this.getDashboardData())
    );
  }

  // Get dashboard statistics with auth
  getDashboardStats(): Observable<DashboardStats> {
    const headers = this.getAuthHeaders();
    return this.http.get<DashboardStats>(`${this.baseUrl}/api/dashboard/stats`, { headers });
  }

  // Get recent shipments for the logged-in user
  getRecentShipments(limit: number = 5): Observable<any[]> {
    const headers = this.getAuthHeaders();
    return this.http.get<any[]>(`${this.baseUrl}/api/shipments/recent?limit=${limit}`, { headers });
  }

  // Get available coupons with auth
  getAvailableCoupons(): Observable<any[]> {
    const headers = this.getAuthHeaders();
    return this.http.get<any[]>(`${this.baseUrl}/api/coupons/available`, { headers });
  }

  // Get chart data for CO2 savings over time with auth
  getChartData(period: string = '3months'): Observable<any> {
    const headers = this.getAuthHeaders();
    return this.http.get(`${this.baseUrl}/api/dashboard/chart?period=${period}`, { headers });
  }

  // Get user profile info with auth
  getUserProfile(): Observable<any> {
    const headers = this.getAuthHeaders();
    return this.http.get(`${this.baseUrl}/api/user/profile`, { headers });
  }
}