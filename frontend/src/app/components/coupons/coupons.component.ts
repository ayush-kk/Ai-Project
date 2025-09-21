import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-coupons',
  templateUrl: './coupons.component.html',
  styleUrls: ['./coupons.component.scss'],
  standalone: true,
  imports: [CommonModule]
})
export class CouponsComponent {
  @Input() coupons: any[] = [];
  @Output() couponClick = new EventEmitter<any>();
  
  onCouponClicked(coupon: any) {
    this.couponClick.emit(coupon);
  }
}
