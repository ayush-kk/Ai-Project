import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { ShipmentService, ShipmentRequest } from '../../services/shipment.service';
import { RouteService } from '../../services/route.service';
import { ShipmentDataSidebarComponent } from '../shipment-data-sidebar/shipment-data-sidebar.component';

@Component({
  selector: 'app-shipment-form',
  templateUrl: './shipment-form.component.html',
  styleUrls: ['./shipment-form.component.scss'],
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, ShipmentDataSidebarComponent]
})
export class ShipmentFormComponent implements OnInit {
  shipmentForm: FormGroup;
  cities$: Observable<string[]>;
  isLoading = false;
  today: string;
  showEcoDialog = false;
  ecoImpactData = {
    costIncrease: 10,
    treesPlanted: 5,
    co2Saved: 15
  };
  
  // Flag to enable/disable AGUI visualization
  useAguiVisualization = false;
  
  shipmentTypes = [
    'General Cargo', 'Electronics', 'Furniture', 'Food Products',
    'Automotive Parts', 'Clothing & Textiles', 'Construction Materials',
    'Chemicals', 'Pharmaceuticals', 'Machinery', 'Fragile'
  ];

  constructor(
    private fb: FormBuilder,
    private shipmentService: ShipmentService,
    private routeService: RouteService,
    private router: Router
  ) {
    // Set today's date for minimum date validation
    this.today = new Date().toISOString().split('T')[0];
    
    this.shipmentForm = this.fb.group({
      fromCity: ['', Validators.required],
      toCity: ['', Validators.required],
      weight: ['', [Validators.required, Validators.min(0.1)]],
      shipmentType: ['', Validators.required],
      quantity: [1, [Validators.required, Validators.min(1)]],
      startDate: ['', Validators.required],
      endDate: ['', Validators.required],
      userEmail: ['', [Validators.required, Validators.email]], // Add email field
      preferences: this.fb.group({
        lowEmissions: [false],
        sharedLoad: [false],
        flexibleEta: [false]
      })
    });
    
    // Pre-populate email if already stored
    const storedEmail = localStorage.getItem('user_email');
    if (storedEmail) {
      this.shipmentForm.patchValue({ userEmail: storedEmail });
    }

    this.cities$ = this.shipmentService.cities$;
  }

  ngOnInit(): void {
    // Any additional initialization logic
  }

  onSubmit() {
    if (this.shipmentForm.valid) {
      this.isLoading = true;
      const formValue = this.shipmentForm.value;
      
      // Update filter in the route service for use in the route simulation component
      this.routeService.updateFilter({
        origin: formValue.fromCity,
        destination: formValue.toCity,
        weight: formValue.weight,
        type: formValue.shipmentType
      });
      
      // Get user email from the form and store it for future use
      const userEmail = formValue.userEmail;
      localStorage.setItem('user_email', userEmail);
      
      // Map form data to the backend API format
      const shipmentRequest: ShipmentRequest = {
        from_city: formValue.fromCity,
        to_city: formValue.toCity,
        shipment_type: formValue.shipmentType,
        weight: parseFloat(formValue.weight),
        start_date: formValue.startDate,
        end_date: formValue.endDate,
        preferences: {
          low_co2: formValue.preferences.lowEmissions,
          share_load: formValue.preferences.sharedLoad,
          flexible_eta: formValue.preferences.flexibleEta
        },
        user_email: userEmail
      };
      
      // Store the shipment request for possible AGUI visualization
      this.shipmentService.setLatestShipmentParams(shipmentRequest);
      
      if (this.useAguiVisualization) {
        // Navigate to AGUI visualization page - it will handle the API call and transition
        this.router.navigate(['/agui-visualization']);
      } else {
        // Use the original direct approach - make API call and then navigate to route simulation
        this.shipmentService.planShipment(shipmentRequest).subscribe({
          next: (response) => {
            this.isLoading = false;
            this.router.navigate(['/route-simulation']);
          },
          error: (error) => {
            console.error('Error planning shipment:', error);
            this.isLoading = false;
            // Handle error (show error message to user)
          }
        });
      }
    } else {
      // Mark all form controls as touched to trigger validation messages
      Object.keys(this.shipmentForm.controls).forEach(key => {
        const control = this.shipmentForm.get(key);
        control?.markAsTouched();
      });
      
      // Also mark nested form group controls as touched
      const preferencesGroup = this.shipmentForm.get('preferences');
      if (preferencesGroup) {
        Object.keys(preferencesGroup.value).forEach(key => {
          const control = preferencesGroup.get(key);
          control?.markAsTouched();
        });
      }
    }
  }
  
  toggleAguiVisualization(): void {
    this.useAguiVisualization = !this.useAguiVisualization;
  }

  onLowEmissionsChange(event: any): void {
    if (event.target.checked) {
      this.showEcoConfirmationDialog();
    }
  }

  showEcoConfirmationDialog(): void {
    this.showEcoDialog = true;
  }

  confirmEcoChoice(): void {
    // User confirmed the eco choice
    this.shipmentForm.get('preferences.lowEmissions')?.setValue(true);
    this.showEcoDialog = false;
    
    // Calculate environmental impact
    this.calculateEcoImpact();
  }

  cancelEcoChoice(): void {
    // User canceled the eco choice
    this.shipmentForm.get('preferences.lowEmissions')?.setValue(false);
    this.showEcoDialog = false;
  }

  calculateEcoImpact(): void {
    const weight = this.shipmentForm.get('weight')?.value || 1;
    
    // Calculate eco impact based on weight
    this.ecoImpactData = {
      costIncrease: Math.round(weight * 2), // $2 per kg increase
      treesPlanted: Math.round(weight * 0.5), // 0.5 trees per kg
      co2Saved: Math.round(weight * 1.2) // 1.2 kg CO2 saved per kg
    };
  }
  
  // Helper method to validate email format
  private isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }
}
