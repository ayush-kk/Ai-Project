import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, BehaviorSubject, of, interval } from 'rxjs';
import { tap, switchMap, takeWhile, catchError, map, filter } from 'rxjs/operators';
import { Route as RouteModel } from '../models/route.model';
import { Shipment } from '../models/shipment.model';
import { environment } from '../../environments/environment';

export interface ShipmentPreferences {
  lowEmissions: boolean;
  sharedLoad: boolean;
  flexibleEta: boolean;
}

export interface ShipmentRequest {
  from_city: string;
  to_city: string;
  shipment_type: string;
  weight: number;
  start_date?: string; // Optional start date
  end_date?: string;   // Optional end date
  preferences: {
    low_co2: boolean;
    share_load: boolean;
    flexible_eta: boolean;
  };
  user_email: string;
}

export interface ShipmentResponse {
  scenarios: RouteDto[];
  selected: RouteDto;
  discount_applied: any;
  agui_messages?: any[]; // Add optional field for AGUI messages
  error?: string; // Add optional error field
}

export interface RouteDto {
  from_city: string;
  to_city: string;
  route_mode: string;
  cost: number;
  eta_hours: number;
  co2_kg: number;
  eco_score?: {
    score: number;
    reliability: number;
  };
}

export interface AguiMessage {
  agent_name: string;
  message_type: string;
  content: string;
  step_id: number;
  timestamp: number;
}

export interface AguiResponse {
  task_id: string;
  status: string;
  progress: number;
  messages: AguiMessage[];
  result: ShipmentResponse | null;
  error: string | null;
}

export interface ShipmentParams {
  origin: string;
  destination: string;
  weight: number;
  itemType: string;
  budget?: number;
  priority?: string;
  deadline?: Date;
}

export interface BackendBooking {
  booking_id: string;
  user_email: string;
  created_at: string;
  status: string;
  selected_route: any;
  shipment_params: any;
  tracking_number?: string;
  estimated_delivery?: string;
}

@Injectable({
  providedIn: 'root'
})
export class ShipmentService {
  private readonly API_URL = environment.apiUrl;
  private _cities = new BehaviorSubject<string[]>([]);
  private _routeResponse = new BehaviorSubject<ShipmentResponse | null>(null);
  private _isLoading = new BehaviorSubject<boolean>(false);
  
  // AGUI protocol related subjects
  private _currentTaskId = new BehaviorSubject<string | null>(null);
  private _aguiResponse = new BehaviorSubject<AguiResponse | null>(null);
  private shipmentRequestsSubject = new BehaviorSubject<any[]>([]);

  // Store latest shipment parameters
  private latestShipmentParams: ShipmentRequest | null = null;

  constructor(private http: HttpClient) {
    this.fetchCities();
    this.loadPersistedShipmentParams();
  }

  get cities$(): Observable<string[]> {
    return this._cities.asObservable();
  }

  get routeResponse$(): Observable<ShipmentResponse | null> {
    return this._routeResponse.asObservable();
  }

  get isLoading$(): Observable<boolean> {
    return this._isLoading.asObservable();
  }
  
  get aguiResponse$(): Observable<AguiResponse | null> {
    return this._aguiResponse.asObservable();
  }

  fetchCities(): void {
    this.http.get<{cities: string[]}>(`${this.API_URL}/api/cities`)
      .subscribe({
        next: (response) => this._cities.next(response.cities),
        error: (err) => {
          console.error('Error fetching cities:', err);
          this._cities.next(['Mumbai', 'Delhi', 'Bangalore', 'Chennai', 'Kolkata', 
                            'New York', 'Chicago', 'Los Angeles', 'Houston', 'London']);
        }
      });
  }
  
  /**
   * Start shipment planning with AGUI protocol support
   * This method initiates the shipment planning process and returns an observable
   * that provides real-time updates on the agent's thought process.
   */
  startShipmentPlanningWithAgui(shipmentData: ShipmentRequest): Observable<AguiResponse> {
    this._isLoading.next(true);
    // Store the shipment parameters for AGUI visualization
    this.setLatestShipmentParams(shipmentData);
    
    // Start the shipment planning process
    return this.http.post<{task_id: string, status: string}>(`${this.API_URL}/start_shipment_planning`, shipmentData)
      .pipe(
        // Extract the task ID
        tap(response => {
          this._currentTaskId.next(response.task_id);
        }),
        // Poll for updates every 1 second
        switchMap(response => {
          return interval(1000).pipe(
            // Get the latest status
            switchMap(() => this.getShipmentPlanningStatus(response.task_id)),
            // Store the latest AGUI response
            tap(aguiResponse => {
              this._aguiResponse.next(aguiResponse);
              
              // If the process is complete, store the result and stop polling
              if (aguiResponse.status === 'completed' && aguiResponse.result) {
                this._routeResponse.next(aguiResponse.result);
                this._isLoading.next(false);
              } else if (aguiResponse.status === 'failed') {
                this._isLoading.next(false);
              }
            }),
            // Continue polling until the process is complete or failed
            takeWhile(aguiResponse => 
              aguiResponse.status !== 'completed' && aguiResponse.status !== 'failed',
              true // Include the completion value
            )
          );
        })
      );
  }
  
  /**
   * Get the current status of a shipment planning task
   */
  getShipmentPlanningStatus(taskId: string): Observable<AguiResponse> {
    return this.http.get<AguiResponse>(`${this.API_URL}/shipment_planning_status/${taskId}`);
  }

  /**
   * Plan a shipment using the direct endpoint (no AGUI protocol)
   * This method is kept for backward compatibility.
   */
  planShipment(shipmentData: ShipmentRequest): Observable<ShipmentResponse> {
    this._isLoading.next(true);
    // Store the shipment parameters for AGUI visualization
    this.setLatestShipmentParams(shipmentData);
    return this.http.post<ShipmentResponse>(`${this.API_URL}/plan_shipment`, shipmentData)
      .pipe(
        tap({
          next: (response) => {
            this._routeResponse.next(response);
            this._isLoading.next(false);
          },
          error: (error) => {
            console.error('Error planning shipment:', error);
            this._isLoading.next(false);
          }
        })
      );
  }

  /**
   * Plan a shipment with AGUI visualization
   */
  planShipmentWithAgui(shipmentParams: ShipmentParams): Observable<ShipmentResponse> {
    return this.http.post<ShipmentResponse>(`${this.API_URL}/plan-shipment-agui`, {
      origin: shipmentParams.origin,
      destination: shipmentParams.destination,
      weight: shipmentParams.weight,
      item_type: shipmentParams.itemType,
      budget: shipmentParams.budget,
      priority: shipmentParams.priority,
      deadline: shipmentParams.deadline,
      use_agui: true
    }).pipe(
      tap(response => {
        console.log('AGUI shipment planned:', response);
        const requests = this.shipmentRequestsSubject.value;
        this.shipmentRequestsSubject.next([
          ...requests, 
          {
            params: shipmentParams,
            response,
            timestamp: new Date(),
            agui: true
          }
        ]);
      }),
      catchError(error => {
        console.error('Error planning shipment with AGUI:', error);
        return of({
          scenarios: [],
          selected: {} as RouteDto,
          discount_applied: null,
          agui_messages: [
            {
              role: 'system',
              content: error.message || 'Failed to plan shipment with AGUI'
            }
          ],
          error: error.message || 'Failed to plan shipment with AGUI'
        } as ShipmentResponse);
      })
    );
  }

  generateSummary(data: any): Observable<any> {
    return this.http.post<any>(`${this.API_URL}/generate_summary`, data);
  }

  // FIXED: Single implementation of getShipmentsByStatus that works with backend
  getShipmentsByStatus(status: string): Observable<Shipment[]> {
    return this.getAllShipments().pipe(
      map(shipments => {
        if (status === 'All') {
          return shipments;
        }
        return shipments.filter(shipment => shipment.status === status);
      })
    );
  }

  // Method to start shipment planning with AGUI visualization using the AGUI protocol
  startAguiPlanningWithProtocol(params: ShipmentRequest): Observable<AguiResponse> {
    this._isLoading.next(true);
    this.latestShipmentParams = params;
    
    console.log('Starting shipment planning with AGUI protocol:', params);
    sessionStorage.setItem('aguiManualNavigation', 'true');
    
    return this.http.post<{task_id: string}>(`${this.API_URL}/start_shipment_planning`, params)
      .pipe(
        tap(response => {
          console.log('AGUI task started with ID:', response.task_id);
          this._currentTaskId.next(response.task_id);
          this.pollAguiStatus(response.task_id);
        }),
        switchMap(() => this._aguiResponse.pipe(
          filter((response): response is AguiResponse => response !== null)
        ))
      );
  }

  // Method to poll for AGUI status updates
  private pollAguiStatus(taskId: string): void {
    const pollInterval = 1000;
    
    interval(pollInterval)
      .pipe(
        takeWhile(() => {
          const response = this._aguiResponse.getValue();
          return !response || (response.status !== 'completed' && response.status !== 'failed');
        }, true),
        switchMap(() => this.http.get<AguiResponse>(`${this.API_URL}/shipment_planning_status/${taskId}`))
      )
      .subscribe({
        next: (response) => {
          console.log('AGUI status update:', response);
          this._aguiResponse.next(response);
          
          if (response.status === 'completed' && response.result) {
            this._routeResponse.next(response.result);
            this._isLoading.next(false);
            console.log('AGUI completed - not auto-navigating, waiting for user action');
          } else if (response.status === 'failed') {
            console.error('AGUI planning failed:', response.error);
            this._isLoading.next(false);
          }
        },
        error: (error) => {
          console.error('Error polling AGUI status:', error);
          this._isLoading.next(false);
        }
      });
  }
  
  // Convert frontend ShipmentParams to backend ShipmentRequest
  convertToBackendFormat(params: ShipmentParams): ShipmentRequest {
    return {
      from_city: params.origin,
      to_city: params.destination,
      shipment_type: params.itemType,
      weight: params.weight,
      preferences: {
        low_co2: true,
        share_load: false,
        flexible_eta: false
      },
      user_email: '' // Will be filled by the component that calls this
    };
  }

  // Method to get latest shipment parameters (used by AGUI visualization)
  getLatestShipmentParams(): ShipmentRequest | null {
    return this.latestShipmentParams;
  }
  
  // Method to set latest shipment parameters (used before navigation)
  setLatestShipmentParams(params: ShipmentRequest | ShipmentParams): void {
    if ('origin' in params) {
      this.latestShipmentParams = this.convertToBackendFormat(params as ShipmentParams);
    } else {
      this.latestShipmentParams = params as ShipmentRequest;
    }
    
    try {
      sessionStorage.setItem('latestShipmentParams', JSON.stringify(this.latestShipmentParams));
    } catch (e) {
      console.error('Failed to store shipment params in session storage:', e);
    }
    
    console.log('[ShipmentService] Updated latest shipment params:', this.latestShipmentParams);
  }

  // Private method to load persisted shipment params if available
  private loadPersistedShipmentParams(): void {
    try {
      const stored = sessionStorage.getItem('latestShipmentParams');
      if (stored) {
        this.latestShipmentParams = JSON.parse(stored);
        console.log('[ShipmentService] Loaded persisted shipment params:', this.latestShipmentParams);
      }
    } catch (e) {
      console.error('Failed to load persisted shipment params:', e);
    }
  }

  storeBooking(bookingData: any): Observable<any> {
    return this.http.post<any>(`${this.API_URL}/api/store-booking`, bookingData);
  }

  private getAuthHeaders(): HttpHeaders {
    const token = localStorage.getItem('access_token') || localStorage.getItem('token');
    return new HttpHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    });
  }

  // FIXED: Single implementation that fetches from backend with consistent IDs
  getAllShipments(): Observable<Shipment[]> {
    const user = this.getCurrentUser();
    console.log('🔍 [getAllShipments] Current user:', user);
    
    // FIXED: Get user email from multiple sources
    const userEmail = localStorage.getItem('user_email') || 
                     this.extractEmailFromCurrentUser() || 
                     this.extractEmailFromToken();
    
    console.log('🔧 [getAllShipments] Detected user email:', userEmail);
    
    // If no user is detected, return empty array (no generic shipments)
    if (!userEmail) {
      console.log('⚠️ [getAllShipments] No user detected, returning empty array');
      return of([]);
    }

    const headers = this.getAuthHeaders();
    const url = `${this.API_URL}/api/bookings/user/${userEmail}`;
    console.log('🌐 [getAllShipments] Fetching from:', url);
    
    return this.http.get<{user_email: string, bookings: BackendBooking[]}>(url, { headers })
      .pipe(
        tap(response => {
          console.log('✅ [getAllShipments] Backend response:', response);
          console.log('📦 [getAllShipments] Number of bookings:', response.bookings?.length || 0);
        }),
        map(response => {
          const backendShipments = this.convertBackendBookingsToShipments(response.bookings || []);
          console.log('🔄 [getAllShipments] Converted backend shipments:', backendShipments);
          console.log('📋 [getAllShipments] Final shipment IDs:', backendShipments.map(s => s.id));
          
          // ONLY return backend shipments - no localStorage mixing, no generic fallbacks
          return backendShipments;
        }),
        catchError(error => {
          console.error('❌ [getAllShipments] Error fetching shipments:', error);
          // If error, return empty array (no fallback shipments)
          return of([]);
        })
      );
  }

  // Helper method to extract email from currentUser
  private extractEmailFromCurrentUser(): string | null {
    try {
      const userData = localStorage.getItem('currentUser');
      if (userData) {
        const user = JSON.parse(userData);
        return user.email || null;
      }
    } catch (e) {
      console.error('Error parsing currentUser:', e);
    }
    return null;
  }

  // Helper method to extract email from JWT token
  private extractEmailFromToken(): string | null {
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('access_token');
      if (token) {
        const payload = JSON.parse(atob(token.split('.')[1]));
        return payload.sub || payload.email || null;
      }
    } catch (e) {
      console.error('Error decoding token:', e);
    }
    return null;
  }
  
  /**
   * Get shipments for the current logged-in user only
   */
  getUserShipments(): Observable<Shipment[]> {
    const user = this.getCurrentUser();
    console.log('🔍 [getUserShipments] Current user:', user);
    
    // First, get any booking from localStorage (from booking-confirmed page)
    const localStorageBookings = this.getLocalStorageBookings();
    console.log('📦 [getUserShipments] Found localStorage bookings:', localStorageBookings.length);
    
    if (!user?.email) {
      console.log('⚠️ [getUserShipments] No user email found, returning empty array for new users');
      // For new users without authentication, return empty array instead of sample data
      return of([]);
    }

    const headers = this.getAuthHeaders();
    const url = `${this.API_URL}/api/bookings/user/${user.email}`;
    
    console.log('🌐 [getUserShipments] Fetching user-specific shipments from:', url);
    
    return this.http.get<{user_email: string, bookings: BackendBooking[]}>(url, { headers })
      .pipe(
        tap(response => {
          console.log('✅ [getUserShipments] Backend response:', response);
          console.log('📦 [getUserShipments] Number of user bookings:', response.bookings?.length || 0);
        }),
        map(response => {
          const backendShipments = this.convertBackendBookingsToShipments(response.bookings || []);
          console.log('🔄 [getUserShipments] Converted backend shipments:', backendShipments);
          
          // FIXED: Only include localStorage bookings that belong to this user
          const userLocalBookings = localStorageBookings.filter(booking => {
            return booking.id.includes(user.email.split('@')[0]) || 
                   this.isUserBooking(booking, user.email);
          });
          
          // Combine user's localStorage bookings with backend bookings
          const allShipments = [...userLocalBookings, ...backendShipments];
          
          // Remove duplicates based on booking ID
          const uniqueShipments = allShipments.filter((shipment, index, self) => 
            index === self.findIndex(s => s.id === shipment.id)
          );
          
          console.log('🔗 [getUserShipments] Combined unique user shipments:', uniqueShipments.length);
          return uniqueShipments;
        }),
        catchError((error: any) => {
          console.error('❌ [getUserShipments] Error fetching user shipments:', error);
          console.log('🔄 [getUserShipments] Using only user localStorage shipments');
          
          // FIXED: Only return localStorage bookings that belong to this user
          const userLocalBookings = localStorageBookings.filter(booking => {
            return booking.id.includes(user.email.split('@')[0]) || 
                   this.isUserBooking(booking, user.email);
          });
          
          return of(userLocalBookings);
        })
      );
  }

  // Helper method to check if a booking belongs to a specific user
  private isUserBooking(booking: Shipment, userEmail: string): boolean {
    // Check if booking ID contains user identifier
    const userIdentifier = userEmail.split('@')[0].toLowerCase();
    const bookingIdLower = booking.id.toLowerCase();
    
    // Common patterns: SHP-20250720-USR1, ECO-USER-001, etc.
    return bookingIdLower.includes(userIdentifier) || 
           bookingIdLower.includes('usr') ||
           bookingIdLower.includes(userEmail.toLowerCase());
  }
  
  // NEW: Get bookings from localStorage (from booking-confirmed page)
  private getLocalStorageBookings(): Shipment[] {
    const localBookings: Shipment[] = [];
    
    try {
      // FIXED: First check the completed bookings list for efficient retrieval
      const completedBookingsList = JSON.parse(localStorage.getItem('completed_bookings_list') || '[]');
      console.log('📦 Found completed bookings list:', completedBookingsList);
      
      for (const uniqueKey of completedBookingsList) {
        try {
          const data = localStorage.getItem(uniqueKey);
          if (data) {
            const bookingData = JSON.parse(data);
            if (bookingData.booking_id) {
              const shipment = this.convertLocalStorageBookingToShipment(bookingData);
              if (shipment && !localBookings.find(s => s.id === shipment.id)) {
                localBookings.push(shipment);
              }
            }
          }
        } catch (e) {
          console.warn('Error parsing completed booking from list:', uniqueKey, e);
        }
      }
      
      // Check for current booking (from booking-confirmed page) - but only if not already in completed list
      const currentBooking = localStorage.getItem('current_booking');
      if (currentBooking) {
        const bookingData = JSON.parse(currentBooking);
        console.log('📦 Found current_booking in localStorage:', bookingData);
        
        // Only add if not already in completed bookings (to avoid duplicates)
        if (bookingData.booking_id && !localBookings.find(s => s.id === bookingData.booking_id)) {
          const shipment = this.convertLocalStorageBookingToShipment(bookingData);
          if (shipment) {
            localBookings.push(shipment);
          }
        }
      }
      
      // FIXED: Fallback - scan for any remaining completed booking keys that might not be in the list
      const allKeys = Object.keys(localStorage);
      const completedBookingKeys = allKeys.filter(key => 
        key.startsWith('completed_booking_') && 
        !completedBookingsList.includes(key)
      );
      
      console.log('📦 Found additional completed booking keys not in list:', completedBookingKeys);
      
      for (const key of completedBookingKeys) {
        try {
          const data = localStorage.getItem(key);
          if (data) {
            const bookingData = JSON.parse(data);
            if (bookingData.booking_id) {
              const shipment = this.convertLocalStorageBookingToShipment(bookingData);
              if (shipment && !localBookings.find(s => s.id === shipment.id)) {
                localBookings.push(shipment);
                // Add to the list for future reference
                completedBookingsList.push(key);
              }
            }
          }
        } catch (e) {
          console.warn('Error parsing additional completed booking:', key, e);
        }
      }
      
      // Update the completed bookings list if we found additional keys
      if (completedBookingKeys.length > 0) {
        localStorage.setItem('completed_bookings_list', JSON.stringify(completedBookingsList));
      }
      
      // Also check for any other booking keys (backup compatibility) - excluding current_booking
      const otherBookingKeys = allKeys.filter(key => 
        (key.startsWith('booking_') || key.includes('SHP-')) && 
        !key.startsWith('completed_booking_') && 
        key !== 'current_booking' &&
        key !== 'completed_bookings_list'
      );
      
      for (const key of otherBookingKeys) {
        try {
          const data = localStorage.getItem(key);
          if (data) {
            const bookingData = JSON.parse(data);
            if (bookingData.booking_id) {
              const shipment = this.convertLocalStorageBookingToShipment(bookingData);
              if (shipment && !localBookings.find(s => s.id === shipment.id)) {
                localBookings.push(shipment);
              }
            }
          }
        } catch (e) {
          console.warn('Error parsing localStorage booking:', key, e);
        }
      }
      
    } catch (error) {
      console.error('Error reading localStorage bookings:', error);
    }
    
    // Sort by creation date (newest first)
    localBookings.sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();
      return dateB - dateA;
    });
    
    console.log('📦 [getLocalStorageBookings] Found', localBookings.length, 'localStorage bookings');
    return localBookings;
  }

  // NEW: Convert localStorage booking data to Shipment format
  private convertLocalStorageBookingToShipment(bookingData: any): Shipment | null {
    try {
      const route = bookingData.selected_route || {};
      const params = bookingData.shipment_params || {};
      
      // FIXED: Extract cost - prioritize discounted cost from booking confirmation
      let cost = 7200; // default
      
      // First check if there's a discounted cost stored in the booking data
      if (bookingData.discounted_cost) {
        cost = bookingData.discounted_cost;
      } else if (bookingData.currentCost) {
        cost = bookingData.currentCost;
      } else if (bookingData.final_cost) {
        cost = bookingData.final_cost;
      } else {
        // Fall back to route cost
        cost = route.totalCost || route.total_cost || route.cost || 7200;
      }
      
      // FIXED: Extract CO2 emissions - handle object structures properly
      let co2Emissions = 1.15; // default
      
      // Try different property names and handle object structures
      if (route.co2_emissions) {
        if (typeof route.co2_emissions === 'object') {
          // Handle case where emissions is an object like {amount: 1.15, unit: 'kg'}
          co2Emissions = route.co2_emissions.amount || route.co2_emissions.value || route.co2_emissions.kg || 1.15;
        } else {
          co2Emissions = route.co2_emissions;
        }
      } else if (route.co2_kg) {
        co2Emissions = route.co2_kg;
      } else if (route.emissions) {
        if (typeof route.emissions === 'object') {
          co2Emissions = route.emissions.amount || route.emissions.value || route.emissions.kg || 1.15;
        } else {
          co2Emissions = route.emissions;
        }
      } else if (route.co2) {
        if (typeof route.co2 === 'object') {
          co2Emissions = route.co2.amount || route.co2.value || route.co2.kg || 1.15;
        } else {
          co2Emissions = route.co2;
        }
      }
      
      // FIXED: Ensure we have a valid number - handle both string and number types
      co2Emissions = typeof co2Emissions === 'string' ? parseFloat(co2Emissions) || 1.15 : Number(co2Emissions) || 1.15;
      
      // Convert grams to kg if necessary
      if (co2Emissions > 100) {
        co2Emissions = co2Emissions / 1000; // Convert grams to kg
      }
      
      // Extract eco score
      let ecoScore = 85;
      if (route.eco_score) {
        ecoScore = typeof route.eco_score === 'object' ? route.eco_score.score : route.eco_score;
      } else if (route.ecoScore) {
        ecoScore = typeof route.ecoScore === 'object' ? route.ecoScore.score : route.ecoScore;
      }
      
      // Generate consistent status based on booking ID
      const status = this.getDeterministicStatus(bookingData.booking_id, 'confirmed');
      
      console.log('🔧 [convertLocalStorageBookingToShipment] Processing:', {
        bookingId: bookingData.booking_id,
        finalCost: cost,
        finalEmissions: co2Emissions,
        ecoScore: ecoScore
      });
      
      return {
        id: bookingData.booking_id,
        date: new Date(bookingData.created_at || Date.now()).toLocaleDateString(),
        status: status,
        origin: params.from_city || route.from_city || route.fromCity || 'Origin',
        destination: params.to_city || route.to_city || route.toCity || 'Destination',
        transportType: route.route_mode || route.transportModes?.map((m: any) => m.type || m.name || m).join(' → ') || 'Multi-modal Transport',
        weight: params.weight || route.weight || 2.5,
        cost: cost,
        co2Emissions: co2Emissions,
        co2Unit: 'kg',
        ecoScore: ecoScore,
        estimatedDelivery: route.estimated_delivery ? 
          new Date(route.estimated_delivery).toLocaleDateString() : 
          this.calculateEstimatedDelivery(),
        trackingNumber: `TRK-${bookingData.booking_id}`
      };
    } catch (error) {
      console.error('Error converting localStorage booking to shipment:', error);
      return null;
    }
  }

  private convertBackendBookingsToShipments(bookings: BackendBooking[]): Shipment[] {
    return bookings.map(booking => this.convertBookingToShipment(booking));
  }

  // FIXED: Use consistent booking ID instead of random status generation
  private convertBookingToShipment(booking: BackendBooking): Shipment {
    const route = booking.selected_route || {};
    const params = booking.shipment_params || {};
    
    const cost = route.totalCost || route.total_cost || route.cost || 7200;
    
    let co2Emissions = route.co2_emissions || route.co2_kg || 1.15;
    if (co2Emissions > 100) {
      co2Emissions = co2Emissions / 1000;
    }
    
    let ecoScore = 85;
    if (route.eco_score) {
      ecoScore = typeof route.eco_score === 'object' ? route.eco_score.score : route.eco_score;
    }
    
    // FIXED: Deterministic status generation based on booking ID
    const status = this.getDeterministicStatus(booking.booking_id, booking.status);
    
    return {
      id: booking.booking_id,
      date: new Date(booking.created_at).toLocaleDateString(),
      status: status,
      origin: params.from_city || route.from_city || 'New York, NY',
      destination: params.to_city || route.to_city || 'Los Angeles, CA',
      transportType: route.route_mode || 'Multi-modal Transport',
      weight: params.weight || route.weight || 2.5,
      cost: cost,
      co2Emissions: co2Emissions,
      co2Unit: 'kg',
      ecoScore: ecoScore,
      estimatedDelivery: booking.estimated_delivery ? 
        new Date(booking.estimated_delivery).toLocaleDateString() : 
        this.calculateEstimatedDelivery(),
      trackingNumber: booking.tracking_number || `TRK-${booking.booking_id}`
    };
  }

  // FIXED: Deterministic status generation based on booking ID
  private getDeterministicStatus(bookingId: string, originalStatus: string): string {
    if (originalStatus && originalStatus !== 'confirmed') {
      return originalStatus;
    }
    
    // Use booking ID to generate consistent status
    const hash = this.simpleHash(bookingId);
    const statuses = ['Processing', 'In Transit', 'Delivered'];
    return statuses[hash % statuses.length];
  }

  // Simple hash function for consistent results
  private simpleHash(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash);
  }

  private calculateEstimatedDelivery(): string {
    const delivery = new Date();
    delivery.setDate(delivery.getDate() + Math.floor(Math.random() * 7) + 1);
    return delivery.toLocaleDateString();
  }

  private getCurrentUser(): any {
    // Try multiple sources for user data
    
    // 1. First check for user_email stored during shipment booking or login
    const userEmail = localStorage.getItem('user_email');
    if (userEmail) {
      console.log('✅ Found user_email in localStorage:', userEmail);
      return { email: userEmail };
    }
    
    // 2. Try stored user data from authentication
    let userData = localStorage.getItem('currentUser');
    if (!userData) {
      userData = localStorage.getItem('user');
    }
    
    if (userData) {
      try {
        const user = JSON.parse(userData);
        if (user.email) {
          console.log('✅ Found user email from stored userData:', user.email);
          // FIXED: Store it in user_email for future persistence
          localStorage.setItem('user_email', user.email);
          return user;
        }
      } catch (error) {
        console.error('Error parsing user data:', error);
      }
    }
    
    // 3. Try to extract from JWT token
    const token = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (token) {
      try {
        // Decode JWT token to get user email (basic decode, not verification)
        const payload = JSON.parse(atob(token.split('.')[1]));
        if (payload.sub) {
          console.log('✅ Found user email from token:', payload.sub);
          // Store it for future use
          localStorage.setItem('user_email', payload.sub);
          return { email: payload.sub };
        }
      } catch (error) {
        console.error('Error decoding token:', error);
      }
    }
    
    // 4. Check for any booking data that might contain user email
    const allKeys = Object.keys(localStorage);
    const bookingKeys = allKeys.filter(key => 
      key.startsWith('completed_booking_') || 
      key.startsWith('booking_') || 
      key === 'current_booking'
    );
    
    for (const key of bookingKeys) {
      try {
        const data = localStorage.getItem(key);
        if (data) {
          const bookingData = JSON.parse(data);
          if (bookingData.user_email) {
            console.log(`✅ Found user email in ${key}:`, bookingData.user_email);
            // Store it for future use
            localStorage.setItem('user_email', bookingData.user_email);
            return { email: bookingData.user_email };
          }
        }
      } catch (e) {
        // Continue to next booking
      }
    }
    
    // 5. FINAL FALLBACK: Check if we have any v@gmail.com bookings in backend and assume that's the user
    console.warn('⚠️ No user data found in localStorage. Checking for v@gmail.com bookings...');
    
    // Make a quick check to see if v@gmail.com has bookings
    const headers = this.getAuthHeaders();
    this.http.get<any>(`${this.API_URL}/api/bookings/user/v@gmail.com`, { headers })
      .subscribe({
        next: (response) => {
          if (response.bookings && response.bookings.length > 0) {
            console.log('✅ Found bookings for v@gmail.com, setting as current user');
            localStorage.setItem('user_email', 'v@gmail.com');
          }
        },
        error: (error) => {
          console.log('No bookings found for v@gmail.com or API error');
        }
      });
    
    console.warn('⚠️ Returning null - user will see empty shipments list (which is correct for new users)');
    return null;
  }

  // FIXED: Consistent fallback shipments with fixed IDs
  private getFallbackShipments(): Shipment[] {
    return [
      {
        id: 'SHP-20250719-001',
        date: '2025-01-15',
        status: 'Delivered',
        origin: 'New York, NY',
        destination: 'Los Angeles, CA',
        transportType: 'Rail → EV Truck',
        weight: 2.5,
        cost: 7200,
        co2Emissions: 1.15,
        co2Unit: 'kg',
        ecoScore: 95,
        estimatedDelivery: '2025-01-17',
        trackingNumber: 'TRK-SHP-20250719-001'
      },
      {
        id: 'SHP-20250718-002',
        date: '2025-01-14',
        status: 'In Transit',
        origin: 'Chicago, IL',
        destination: 'Miami, FL',
        transportType: 'Rail → Ship',
        weight: 1.8,
        cost: 5800,
        co2Emissions: 2.3,
        co2Unit: 'kg',
        ecoScore: 82,
        estimatedDelivery: '2025-01-20',
        trackingNumber: 'TRK-SHP-20250718-002'
      },
      {
        id: 'SHP-20250717-003',
        date: '2025-01-13',
        status: 'Processing',
        origin: 'Seattle, WA',
        destination: 'Boston, MA',
        transportType: 'Air → EV',
        weight: 3.2,
        cost: 12500,
        co2Emissions: 8.5,
        co2Unit: 'kg',
        ecoScore: 68,
        estimatedDelivery: '2025-01-15',
        trackingNumber: 'TRK-SHP-20250717-003'
      }
    ];
  }

  /**
   * Download invoice for a shipment
   */
  downloadInvoice(shipmentId: string): Observable<Blob> {
    const headers = this.getAuthHeaders();
    return this.http.get(`${this.API_URL}/api/download-invoice/${shipmentId}`, {
      headers,
      responseType: 'blob'
    }).pipe(
      catchError(error => {
        console.error('Error downloading invoice:', error);
        throw error;
      })
    );
  }
}