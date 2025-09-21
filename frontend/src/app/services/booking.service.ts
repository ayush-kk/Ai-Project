import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';

export interface BookingDetails {
  booking_id: string;
  user_email: string;
  from_city: string;
  to_city: string;
  weight: number;
  cargo_type: string;
  distance: number;
  eta_hours: number;
  route_mode: string;
  total_cost: number;
  eco_score: number;
  co2_emissions: number;
  co2_saved: number;
  pickup_date: string;
  delivery_date: string;
  status: string;
  timeline: TimelineItem[];
}

export interface TimelineItem {
  status: string;
  description: string;
  date: string;
  completed: boolean;
}

export interface CouponResponse {
  success: boolean;
  coupon_code: string;
  description: string;
  discount_amount: number;
  original_cost: number;
  new_total: number;
}

export interface PaymentResponse {
  success: boolean;
  transaction_id: string;
  amount: number;
  status: string;
  message: string;
}

export interface InvoiceResponse {
  invoice_id: string;
  booking_id: string;
  user_email: string;
  date: string;
  download_url: string;
  message: string;
}

export interface SupportResponse {
  ticket_id: string;
  user_email: string;
  subject: string;
  message: string;
  booking_id?: string;
  status: string;
  created_date: string;
  response_message: string;
}

@Injectable({
  providedIn: 'root'
})
export class BookingService {
  private readonly API_URL = 'http://localhost:8000';

  constructor(private http: HttpClient) {}

  private getAuthHeaders(): HttpHeaders {

    // FIX: Check for both token names that the login system might use
    const token = localStorage.getItem('access_token') || localStorage.getItem('token');
    console.log('🔐 Token retrieved for API call:', token ? 'Token present' : 'No token found');
    
    if (!token) {
      console.warn('⚠️ No authentication token found in localStorage');
    }
    
    return new HttpHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    });
  }

  private handleError(error: any): Observable<never> {
    console.error('BookingService error:', error);
    
    // Handle 401 Unauthorized specifically
    if (error.status === 401) {
      console.error('🔒 Authentication failed - redirecting to login');
      // Clear invalid token
      localStorage.removeItem('token');
      localStorage.removeItem('currentUser');
      // In a real app, you might inject Router service to redirect
      window.location.href = '/login';
    }
    
    let errorMessage = 'An error occurred';
    
    if (error.error?.detail) {
      errorMessage = error.error.detail;
    } else if (error.message) {
      errorMessage = error.message;
    } else if (error.status === 401) {
      errorMessage = 'Authentication required. Please log in.';
    }
    
    return throwError(() => new Error(errorMessage));
  }

  /**
   * Get booking details by booking ID
   */
  getBookingDetails(bookingId: string): Observable<BookingDetails> {
    const headers = this.getAuthHeaders();
    return this.http.get<BookingDetails>(`${this.API_URL}/api/booking/${bookingId}`, { headers })
      .pipe(catchError(this.handleError));
  }

  /**
   * Apply a coupon code to a booking
   */
  applyCoupon(couponCode: string, bookingId: string, totalCost: number): Observable<CouponResponse> {
    const headers = this.getAuthHeaders();
    const body = {
      coupon_code: couponCode,
      booking_id: bookingId,
      current_total: totalCost  // FIXED: Backend expects 'current_total', not 'total_cost'
    };
    
    return this.http.post<CouponResponse>(`${this.API_URL}/api/apply-coupon`, body, { headers })
      .pipe(catchError(this.handleError));
  }

  /**
   * Process payment for a booking
   */
  processPayment(bookingId: string, amount: number, paymentMethod: string, cardDetails?: any): Observable<PaymentResponse> {
    const headers = this.getAuthHeaders();
    const body = {
      booking_id: bookingId,
      amount: amount,
      payment_method: paymentMethod,
      card_details: cardDetails
    };
    
    return this.http.post<PaymentResponse>(`${this.API_URL}/api/process-payment`, body, { headers })
      .pipe(catchError(this.handleError));
  }

  /**
   * Download invoice for a booking - Fixed to handle PDF files
   */
  downloadInvoice(bookingId: string): Observable<Blob> {
    // FIX: Use the same token checking logic as getAuthHeaders
    const token = localStorage.getItem('access_token') || localStorage.getItem('token');
    
    if (!token) {
      console.warn('⚠️ No authentication token found in localStorage');
      return throwError(() => new Error('Authentication required'));
    }
    
    const headers = new HttpHeaders({
      'Authorization': `Bearer ${token}`
    });
    
    // Request PDF as blob with proper response type
    return this.http.get(`${this.API_URL}/api/download-invoice/${bookingId}`, { 
      headers, 
      responseType: 'blob'  // Fixed: Remove 'as json' to properly type the response
    }).pipe(
      catchError((error) => {
        console.error('Error downloading invoice:', error);
        return throwError(() => new Error(error.message || 'Failed to download invoice'));
      })
    );
  }

  /**
   * Contact support
   */
  contactSupport(subject: string, message: string, bookingId?: string): Observable<SupportResponse> {
    const headers = this.getAuthHeaders();
    const body = {
      subject: subject,
      message: message,
      booking_id: bookingId
    };
    
    return this.http.post<SupportResponse>(`${this.API_URL}/api/contact-support`, body, { headers })
      .pipe(catchError(this.handleError));
  }
}