import { Component, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-payment-success',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './payment-success.component.html',
  styleUrls: ['./payment-success.component.scss']
})
export class PaymentSuccessComponent {
  @Output() continue = new EventEmitter<void>();
  @Output() viewDashboard = new EventEmitter<void>();
  
  onContinue() {
    this.continue.emit();
  }

  onViewDashboard() {
    this.viewDashboard.emit();
  }
}
