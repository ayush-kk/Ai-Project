import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ShipmentFormComponent } from '../../components/shipment-form/shipment-form.component';
import { BenefitsComponent } from '../../components/benefits/benefits.component';

@Component({
  selector: 'app-page-shipment',
  standalone: true,
  imports: [CommonModule, ShipmentFormComponent, BenefitsComponent],
  templateUrl: './page-shipment.component.html',
  styleUrl: './page-shipment.component.css'
})
export class PageShipmentComponent {

}
