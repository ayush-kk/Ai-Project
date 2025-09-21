import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { PaymentFormComponent } from '../../components/payment-form/payment-form.component';
import { PaymentSuccessComponent } from '../../components/payment-success/payment-success.component';
import { BookingService, BookingDetails, CouponResponse, InvoiceResponse, SupportResponse } from '../../services/booking.service';

@Component({
  selector: 'app-booking-confirmed',
  standalone: true,
  imports: [CommonModule, FormsModule, PaymentFormComponent, PaymentSuccessComponent],
  templateUrl: './booking-confirmed.component.html',
  styleUrls: ['./booking-confirmed.component.css']
})
export class BookingConfirmedComponent implements OnInit {
  couponCode: string = '';
  showPaymentForm: boolean = false;
  showPaymentSuccess: boolean = false;
  
  // Backend connectivity properties
  booking: BookingDetails | null = null;
  loading: boolean = true;
  error: string | null = null;
  couponApplied: CouponResponse | null = null;
  originalCost: number = 0;
  currentCost: number = 0;
  bookingId: string = '';
  
  // Payment status tracking
  paymentCompleted: boolean = false;
  paymentStatus: string = 'pending'; // 'pending', 'processing', 'completed', 'failed'
  
  // Interactive coupon system
  availableCoupons = [
    {
      code: 'EC015',
      displayText: '15% off',
      description: '15% Eco Shipping discount',
      discountPercent: 15,
      minAmount: 1000,
      type: 'eco'
    },
    {
      code: 'CARBON50',
      displayText: '$50 off',
      description: '$50 Carbon Neutral shipping',
      discountAmount: 50,
      minAmount: 500,
      type: 'carbon'
    },
    {
      code: 'NEWUSER',
      displayText: '10% off',
      description: '10% New User discount',
      discountPercent: 10,
      minAmount: 500,
      type: 'new-user'
    },
    {
      code: 'BULK25',
      displayText: '25% off',
      description: '25% Bulk Shipping discount',
      discountPercent: 25,
      minAmount: 5000,
      type: 'bulk'
    }
  ];
  
  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private bookingService: BookingService
  ) {}
  
  ngOnInit(): void {
    // Get booking ID from URL params or use default
    this.bookingId = this.route.snapshot.params['id'] || this.route.snapshot.params['bookingId'] || 'SHP-20250716-2086';
    
    // FIXED: Prioritize localStorage since backend storage is unreliable
    console.log('🔍 Looking for booking with ID:', this.bookingId);
    
    // First try localStorage (most reliable)
    this.tryLoadFromLocalStorage();
    
    // If we got booking data from localStorage, we're done (don't need backend)
    if (this.booking) {
      console.log('✅ Found booking data in localStorage - skipping backend call');
      this.loading = false;
      return;
    }
    
    // Only try backend if localStorage didn't work
    this.loadBookingDetails();
  }

  /**
   * Try to load booking data from localStorage (created during route selection)
   */
  private tryLoadFromLocalStorage(): void {
    try {
      const storedBooking = localStorage.getItem('current_booking');
      if (storedBooking) {
        const bookingData = JSON.parse(storedBooking);
        console.log('📦 Found stored booking data:', bookingData);
        console.log('📦 Looking for booking ID:', this.bookingId);
        console.log('📦 Stored booking ID:', bookingData.booking_id);
        
        // FIXED: Always use localStorage data since backend storage is unreliable
        // The booking ID in the URL might not match exactly due to timing/generation differences
        console.log('✅ Using stored booking data (backend storage is in-memory and unreliable)');
        
        // Update our bookingId to match what's stored if they're different
        if (bookingData.booking_id && bookingData.booking_id !== this.bookingId) {
          console.log(`📝 Updating booking ID from ${this.bookingId} to ${bookingData.booking_id}`);
          this.bookingId = bookingData.booking_id;
          
          // Update the URL to reflect the correct booking ID
          this.router.navigate(['/booking-confirmed', this.bookingId], { replaceUrl: true });
        }
        
        // Create booking details from stored route and shipment data
        this.createBookingFromStoredData(bookingData);
      } else {
        console.log('📦 No stored booking data found in localStorage');
      }
    } catch (error) {
      console.error('Error loading booking from localStorage:', error);
    }
  }

  /**
   * Create booking details from stored route selection data
   */
  private createBookingFromStoredData(storedData: any): void {
    const route = storedData.selected_route;
    const shipmentParams = storedData.shipment_params;
    
    if (route && shipmentParams) {
      // Handle different data structures for route properties
      const getRouteProperty = (route: any, ...keys: string[]) => {
        for (const key of keys) {
          if (route[key] !== undefined && route[key] !== null) {
            return route[key];
          }
        }
        return null;
      };

      // Extract ETA hours - handle different property names
      const etaHours = getRouteProperty(route, 'duration', 'eta_hours', 'etaHours') || 18.75;
      
      // Extract total cost - handle different property names  
      const totalCost = getRouteProperty(route, 'totalCost', 'total_cost', 'cost') || 7200;
      
      // Extract emissions - handle different property names and units
      let emissions = getRouteProperty(route, 'co2_emissions', 'co2_kg', 'co2Kg') || 
                      getRouteProperty(route.emissions || {}, 'amount') || 1150;
      
      // Convert grams to kg if necessary
      if (emissions > 100) {
        emissions = emissions / 1000;
      }
      
      // Extract eco score - handle different structures
      let ecoScore = 85; // default
      if (route.ecoScore) {
        ecoScore = typeof route.ecoScore === 'object' ? route.ecoScore.score : route.ecoScore;
      } else if (route.eco_score) {
        ecoScore = typeof route.eco_score === 'object' ? route.eco_score.score : route.eco_score;
      }
      
      // Extract transport modes and create route description
      let routeMode = 'Multi-modal Transport';
      if (route.transportModes && Array.isArray(route.transportModes)) {
        routeMode = route.transportModes.map((m: any) => m.type || m.name || m).join(' → ');
      } else if (route.route_mode) {
        routeMode = route.route_mode;
      }

      this.booking = {
        booking_id: storedData.booking_id,
        user_email: storedData.user_email || 'user@example.com',
        from_city: shipmentParams.from_city || route.from_city || route.fromCity || 'New York, NY',
        to_city: shipmentParams.to_city || route.to_city || route.toCity || 'Los Angeles, CA',
        weight: shipmentParams.weight || route.weight || 2.5,
        cargo_type: shipmentParams.shipment_type || shipmentParams.cargo_type || 'Electronics',
        distance: this.calculateDistance(shipmentParams.from_city, shipmentParams.to_city),
        eta_hours: etaHours,
        route_mode: routeMode,
        total_cost: totalCost,
        eco_score: ecoScore,
        co2_emissions: emissions,
        co2_saved: this.calculateCO2Saved(emissions),
        pickup_date: this.calculatePickupDate(),
        delivery_date: this.calculateDeliveryDate(etaHours),
        status: 'confirmed',
        timeline: this.generateTimeline(etaHours)
      };
      
      this.originalCost = this.booking.total_cost;
      this.currentCost = this.booking.total_cost;
      this.loading = false; // Stop loading since we have data
      console.log('✅ Created booking from stored data:', this.booking);
      
      // Also try to store this booking in the backend if we have the data
      this.storeBookingInBackend(storedData);
    }
  }

  /**
   * Calculate distance between cities (fallback estimation)
   */
  private calculateDistance(fromCity: string, toCity: string): number {
    // Simple distance estimation based on common routes
    const distances: { [key: string]: number } = {
      'New York-Los Angeles': 2789,
      'Chicago-Miami': 1377,
      'Seattle-Boston': 3101,
      'Dallas-Denver': 781,
      'San Francisco-New York': 2906
    };
    
    const route = `${fromCity?.split(',')[0]}-${toCity?.split(',')[0]}`;
    return distances[route] || 1500; // Default distance
  }

  /**
   * Store booking data in backend if possible
   */
  private storeBookingInBackend(storedData: any): void {
    const token = localStorage.getItem('token') || localStorage.getItem('access_token');
    if (!token) {
      console.log('⚠️ No auth token - skipping backend storage');
      return;
    }

    // FIXED: Get the actual logged-in user's email
    const currentUser = this.getCurrentUserEmail();
    console.log('👤 Using user email for backend storage:', currentUser);

    // Prepare booking data for backend
    const bookingRequest = {
      booking_id: storedData.booking_id,
      selected_route: storedData.selected_route,
      shipment_params: storedData.shipment_params,
      user_email: currentUser, // FIXED: Use actual user email instead of default
      created_at: storedData.created_at || new Date().toISOString()
    };

    console.log('📤 Storing booking in backend for user:', currentUser);

    // Call backend to store booking
    fetch('http://localhost:8000/api/store-booking', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(bookingRequest)
    })
    .then(response => {
      if (response.ok) {
        console.log('✅ Booking stored in backend successfully for user:', currentUser);
      } else {
        console.warn('⚠️ Failed to store booking in backend:', response.status);
      }
    })
    .catch(error => {
      console.warn('⚠️ Error storing booking in backend:', error);
    });
  }

  /**
   * Get the current logged-in user's email from various sources
   */
  private getCurrentUserEmail(): string {
    // Try to get user email from multiple sources
    
    // 1. Try currentUser in localStorage
    try {
      const currentUser = localStorage.getItem('currentUser');
      if (currentUser) {
        const userData = JSON.parse(currentUser);
        if (userData.email) {
          console.log('📧 Found user email from currentUser:', userData.email);
          return userData.email;
        }
      }
    } catch (error) {
      console.warn('Error parsing currentUser:', error);
    }
    
    // 2. Try user data from localStorage
    try {
      const user = localStorage.getItem('user');
      if (user) {
        const userData = JSON.parse(user);
        if (userData.email) {
          console.log('📧 Found user email from user:', userData.email);
          return userData.email;
        }
      }
    } catch (error) {
      console.warn('Error parsing user:', error);
    }
    
    // 3. Try to decode JWT token to get user email
    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token');
      if (token) {
        // Decode JWT token (basic decode, not verification)
        const payload = JSON.parse(atob(token.split('.')[1]));
        if (payload.sub) {
          console.log('📧 Found user email from token:', payload.sub);
          return payload.sub;
        }
      }
    } catch (error) {
      console.warn('Error decoding token:', error);
    }
    
    // 4. Fallback to a default email if none found
    console.warn('⚠️ No user email found, using fallback');
    return 'user@example.com';
  }

  /**
   * Calculate CO2 saved compared to worst route option
   */
  private calculateCO2Saved(currentEmissions: number): number {
    // Estimate 35-40% savings compared to traditional shipping
    return currentEmissions * 1.6; // Savings if they chose traditional method
  }

  /**
   * Calculate pickup date (tomorrow)
   */
  private calculatePickupDate(): string {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(9, 0, 0, 0);
    return tomorrow.toISOString();
  }

  /**
   * Calculate delivery date based on ETA
   */
  private calculateDeliveryDate(etaHours: number): string {
    const deliveryDate = new Date();
    deliveryDate.setDate(deliveryDate.getDate() + 1);
    deliveryDate.setHours(deliveryDate.getHours() + etaHours);
    return deliveryDate.toISOString();
  }

  /**
   * Generate timeline based on transport mode and duration
   */
  private generateTimeline(etaHours: number): any[] {
    const now = new Date();
    const pickup = new Date(now);
    pickup.setDate(pickup.getDate() + 1);
    pickup.setHours(9, 0, 0, 0);
    
    return [
      {
        status: '✅',
        description: 'Pickup Scheduled',
        date: pickup.toLocaleString(),
        completed: true
      },
      {
        status: '🚚',
        description: 'In Transit: Transport begins',
        date: new Date(pickup.getTime() + 3 * 60 * 60 * 1000).toLocaleString(),
        completed: false
      },
      {
        status: '📦',
        description: 'Final Mile Delivery',
        date: new Date(pickup.getTime() + etaHours * 60 * 60 * 1000).toLocaleString(),
        completed: false
      }
    ];
  }

  /**
   * Load booking details from backend
   */
  loadBookingDetails(): void {
    this.loading = true;
    this.error = null;
    
    // Check if user is authenticated first
    const token = localStorage.getItem('token');
    if (!token) {
      console.warn('⚠️ No authentication token found - using fallback data');
      this.createFallbackBooking();
      this.loading = false;
      return;
    }
    
    console.log('📡 Loading booking details for:', this.bookingId);
    
    this.bookingService.getBookingDetails(this.bookingId).subscribe({
      next: (bookingData) => {
        console.log('✅ Booking details loaded:', bookingData);
        this.booking = bookingData;
        this.originalCost = bookingData.total_cost;
        this.currentCost = bookingData.total_cost;
        this.loading = false;
      },
      error: (error) => {
        console.error('❌ Error loading booking details:', error);
        this.error = error.message;
        this.loading = false;
        
        // If it's an auth error, try to use stored data from localStorage
        if (error.status === 401 || error.message.includes('Authentication')) {
          console.log('🔄 Authentication failed, falling back to stored data');
          this.tryLoadFromLocalStorage();
          
          // If we still don't have booking data, create fallback
          if (!this.booking) {
            this.createFallbackBooking();
          }
        } else {
          // For other errors, create fallback booking
          this.createFallbackBooking();
        }
      }
    });
  }

  /**
   * Create fallback booking data if backend fails
   */
  private createFallbackBooking(): void {
    this.booking = {
      booking_id: this.bookingId,
      user_email: 'user@example.com',
      from_city: 'New York, NY',
      to_city: 'Los Angeles, CA',
      weight: 2.5,
      cargo_type: 'Electronics',
      distance: 2789,
      eta_hours: 18.75,
      route_mode: 'Rail → EV Truck → Local Delivery',
      total_cost: 7200,
      eco_score: 95,
      co2_emissions: 1150,
      co2_saved: 1190,
      pickup_date: '2025-01-15T09:00:00',
      delivery_date: '2025-01-17T14:45:00',
      status: 'confirmed',
      timeline: [
        {
          status: '✅',
          description: 'Pickup Scheduled',
          date: '2025-01-15 09:00',
          completed: true
        },
        {
          status: '🚚',
          description: 'In Transit: Rail transport begins',
          date: '2025-01-15 12:00',
          completed: false
        },
        {
          status: '📦',
          description: 'Final Mile Delivery',
          date: '2025-01-17 14:45',
          completed: false
        }
      ]
    };
    this.originalCost = this.booking.total_cost;
    this.currentCost = this.booking.total_cost;
  }

  /**
   * Apply coupon with backend validation
   */
  applyCoupon(): void {
    if (!this.couponCode.trim() || !this.booking) {
      return;
    }

    console.log('🎫 Applying coupon:', this.couponCode);
    
    this.bookingService.applyCoupon(this.couponCode, this.booking.booking_id, this.currentCost).subscribe({
      next: (response) => {
        console.log('✅ Coupon applied successfully:', response);
        this.couponApplied = response;
        this.currentCost = response.new_total;
        this.couponCode = ''; // Clear input
        
        // FIXED: Update localStorage with discounted cost
        this.updateLocalStorageWithDiscountedCost();
        
        // Show success message
        alert(`🎉 Coupon "${response.coupon_code}" applied! You saved $${response.discount_amount.toFixed(2)}`);
      },
      error: (error) => {
        console.error('❌ Error applying coupon:', error);
        alert(`❌ ${error.message}`);
      }
    });
  }
  
  /**
   * Proceed to payment with backend integration
   */
  proceedToPayment(): void {
    // Show payment form dialog with current cost
    this.showPaymentForm = true;
  }
  
  /**
   * Download invoice with backend integration - FIXED to check payment status and use actual costs
   */
  downloadInvoice(): void {
    if (!this.booking) return;
    
    // FIXED: Check if payment is completed before allowing download
    if (!this.paymentCompleted) {
      alert('⚠️ Please complete your payment before downloading the invoice.\n\nClick "Proceed to Payment" to complete your order.');
      return;
    }
    
    console.log('📄 Downloading invoice for booking:', this.booking.booking_id);
    
    // FIX: Check for authentication token with better error handling
    const token = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!token) {
      console.error('❌ No authentication token found');
      alert('❌ Please log in to download the invoice');
      this.router.navigate(['/login']);
      return;
    }
    
    console.log('🔑 Found authentication token, proceeding with download...');
    
    this.bookingService.downloadInvoice(this.booking.booking_id).subscribe({
      next: (blob: Blob) => {
        console.log('✅ Invoice PDF downloaded successfully');
        
        // Create a blob URL and trigger download
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `ECO-Route-Invoice-${this.booking!.booking_id}.pdf`;
        
        // Append to body, click, and remove
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        // Clean up the blob URL
        window.URL.revokeObjectURL(url);
        
        console.log('📄 Invoice download completed');
        
        // Show success message
        const finalAmount = this.couponApplied ? this.currentCost : this.originalCost;
        const savingsText = this.couponApplied ? 
          `\nDiscount Applied: ${this.couponApplied.description} (-$${this.couponApplied.discount_amount.toFixed(2)})` : '';
        
        alert(`📄 Invoice downloaded successfully!\nFile: ECO-Route-Invoice-${this.booking!.booking_id}.pdf\nTotal Amount: $${finalAmount.toFixed(2)}${savingsText}`);
      },
      error: (error) => {
        console.error('❌ Error downloading invoice:', error);
        
        // Better error handling for different error types
        if (error.status === 401 || error.message.includes('Authentication')) {
          alert('❌ Authentication failed. Please log in again to download the invoice.');
          this.router.navigate(['/login']);
        } else if (error.status === 404) {
          alert('❌ Invoice not found for this booking.');
        } else {
          alert(`❌ Error downloading invoice: ${error.message || 'Unknown error occurred'}`);
        }
      }
    });
  }
  
  viewDashboard(): void {
    this.router.navigate(['/dashboard']);
  }
  
  newShipment(): void {
    // FIXED: Clear current booking data before planning new shipment
    localStorage.removeItem('current_booking');
    this.router.navigate(['/shipment']);
  }
  
  /**
   * Navigate to view all shipments
   */
  viewAllShipments(): void {
    console.log('📦 Navigating to view all shipments');
    this.router.navigate(['/shipment-data']);
  }

  /**
   * Contact support with backend integration
   */
  contactSupport(): void {
    const subject = 'General Inquiry';
    const message = `Hello, I need assistance with my booking ${this.bookingId}. Please help me with any questions or issues.`;
    
    console.log('📞 Contacting support...');
    
    this.bookingService.contactSupport(subject, message, this.bookingId).subscribe({
      next: (response) => {
        console.log('✅ Support ticket created:', response);
        alert(`📞 ${response.response_message}`);
      },
      error: (error) => {
        console.error('❌ Error contacting support:', error);
        alert(`❌ Error contacting support: ${error.message}`);
      }
    });
  }

  // Payment form event handlers
  onPaymentFormClose(): void {
    this.showPaymentForm = false;
  }
  
  onPaymentSuccess(): void {
    this.showPaymentForm = false;
    this.showPaymentSuccess = true;
    
    // FIXED: Mark payment as completed when payment succeeds
    this.paymentCompleted = true;
    this.paymentStatus = 'completed';
    console.log('💳 Payment completed successfully - invoice download now enabled');
    
    // FIXED: Store the completed booking with a unique key to avoid overwriting
    this.storeCompletedBooking();
  }
  
  onPaymentSuccessContinue(): void {
    this.showPaymentSuccess = false;
    // FIXED: Navigate to shipment-data page to see all shipments
    console.log('📦 Navigating to shipment-data page to view all shipments');
    this.router.navigate(['/shipment-data']);
  }
  
  onPaymentSuccessDashboard(): void {
    this.router.navigate(['/dashboard']);
  }

  /**
   * Store completed booking with unique key to avoid overwriting multiple shipments
   */
  private storeCompletedBooking(): void {
    try {
      const currentBookingData = localStorage.getItem('current_booking');
      if (currentBookingData && this.booking) {
        const bookingData = JSON.parse(currentBookingData);
        
        // Mark as paid and completed
        bookingData.payment_completed = true;
        bookingData.payment_status = 'completed';
        bookingData.final_cost = this.currentCost;
        bookingData.status = 'confirmed';
        bookingData.completion_date = new Date().toISOString();
        
        if (this.couponApplied) {
          bookingData.coupon_applied = this.couponApplied;
        }
        
        // FIXED: Store with unique key based on booking ID and timestamp to prevent overwriting
        const timestamp = Date.now();
        const uniqueKey = `completed_booking_${this.booking.booking_id}_${timestamp}`;
        localStorage.setItem(uniqueKey, JSON.stringify(bookingData));
        
        // FIXED: Don't update current_booking to avoid overwriting - let it be used for the next shipment
        console.log('✅ Stored completed booking with unique key:', uniqueKey);
        console.log('📦 Booking stored for shipment ID:', this.booking.booking_id);
        
        // Also store a reference to all completed bookings for easy retrieval
        const completedBookings = JSON.parse(localStorage.getItem('completed_bookings_list') || '[]');
        if (!completedBookings.includes(uniqueKey)) {
          completedBookings.push(uniqueKey);
          localStorage.setItem('completed_bookings_list', JSON.stringify(completedBookings));
        }
      }
    } catch (error) {
      console.error('❌ Error storing completed booking:', error);
    }
  }

  // Helper methods for template
  formatDate(dateString: string): string {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  formatETA(hours: number): string {
    const wholeHours = Math.floor(hours);
    const minutes = Math.round((hours - wholeHours) * 60);
    return `${wholeHours}h ${minutes}m`;
  }

  getCouponSavingsText(): string {
    if (!this.couponApplied) return '';
    return `Applied: ${this.couponApplied.description} (-$${this.couponApplied.discount_amount.toFixed(2)})`;
  }

  // Interactive Coupon Methods
  /**
   * Select and apply a coupon by clicking on it
   */
  selectCoupon(coupon: any): void {
    // Don't allow selecting if a coupon is already applied or if requirements aren't met
    if (this.couponApplied !== null) {
      return;
    }

    // Check if minimum amount requirement is met
    if (coupon.minAmount && this.currentCost < coupon.minAmount) {
      alert(`❌ This coupon requires a minimum order of $${coupon.minAmount.toLocaleString()}`);
      return;
    }

    // Set the coupon code and apply it
    this.couponCode = coupon.code;
    this.applyCouponFromSelection();
  }

  /**
   * Apply coupon that was selected from the interactive list
   */
  private applyCouponFromSelection(): void {
    if (!this.couponCode.trim() || !this.booking) {
      return;
    }

    console.log('🎫 Applying selected coupon:', this.couponCode);
    
    this.bookingService.applyCoupon(this.couponCode, this.booking.booking_id, this.currentCost).subscribe({
      next: (response) => {
        console.log('✅ Coupon applied successfully:', response);
        this.couponApplied = response;
        this.currentCost = response.new_total;
        
        // FIXED: Update localStorage with discounted cost
        this.updateLocalStorageWithDiscountedCost();
        
        // Show success animation/message
        this.showCouponSuccessMessage(response);
      },
      error: (error) => {
        console.error('❌ Error applying coupon:', error);
        // Reset coupon code on error
        this.couponCode = '';
        alert(`❌ ${error.message}`);
      }
    });
  }

  /**
   * Show success message with savings details
   */
  private showCouponSuccessMessage(response: CouponResponse): void {
    const savingsAmount = response.discount_amount;
    const couponCode = response.coupon_code;
    
    // Create a more engaging success message
    const message = `🎉 Awesome! Coupon "${couponCode}" applied successfully!\n\n` +
                   `💰 You saved: $${savingsAmount.toFixed(2)}\n` +
                   `📊 New total: $${response.new_total.toFixed(2)}\n\n` +
                   `${response.description}`;
    
    alert(message);
  }

  /**
   * Get tooltip text for coupon hover
   */
  getCouponTooltip(coupon: any): string {
    const isEligible = !coupon.minAmount || this.currentCost >= coupon.minAmount;
    const isAlreadyApplied = this.couponApplied !== null;
    
    if (isAlreadyApplied) {
      return 'A coupon is already applied to this order';
    }
    
    if (!isEligible) {
      return `Minimum order of $${coupon.minAmount.toLocaleString()} required`;
    }
    
    let savings = '';
    if (coupon.discountPercent) {
      const discountAmount = this.currentCost * (coupon.discountPercent / 100);
      savings = `Save $${discountAmount.toFixed(2)} (${coupon.discountPercent}%)`;
    } else if (coupon.discountAmount) {
      savings = `Save $${coupon.discountAmount.toFixed(2)}`;
    }
    
    return `Click to apply • ${savings} • ${coupon.description}`;
  }

  /**
   * Check if a coupon is eligible to be used
   */
  isCouponEligible(coupon: any): boolean {
    if (this.couponApplied !== null) {
      return false; // Already have a coupon applied
    }
    
    if (coupon.minAmount && this.currentCost < coupon.minAmount) {
      return false; // Doesn't meet minimum requirement
    }
    
    return true;
  }

  /**
   * Get estimated savings for display purposes
   */
  getEstimatedSavings(coupon: any): string {
    if (coupon.discountPercent) {
      const discountAmount = this.currentCost * (coupon.discountPercent / 100);
      return `Save $${discountAmount.toFixed(2)}`;
    } else if (coupon.discountAmount) {
      return `Save $${coupon.discountAmount.toFixed(2)}`;
    }
    return '';
  }

  /**
   * Update localStorage with the discounted cost after applying a coupon
   */
  private updateLocalStorageWithDiscountedCost(): void {
    try {
      // Get current booking from localStorage
      const currentBookingData = localStorage.getItem('current_booking');
      
      if (currentBookingData) {
        const bookingData = JSON.parse(currentBookingData);
        
        // Update the booking data with discounted cost and coupon info
        bookingData.currentCost = this.currentCost;
        bookingData.discounted_cost = this.currentCost;
        bookingData.final_cost = this.currentCost;
        
        if (this.couponApplied) {
          bookingData.coupon_applied = this.couponApplied;
        }
        
        // Save updated booking back to localStorage
        localStorage.setItem('current_booking', JSON.stringify(bookingData));
        console.log('✅ Updated localStorage with discounted cost:', this.currentCost);
      } else {
        console.warn('⚠️ No current_booking found in localStorage');
      }
    } catch (error) {
      console.error('❌ Error updating localStorage with discounted cost:', error);
    }
  }
}