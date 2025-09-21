import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ShipmentService } from '../../services/shipment.service';
import { Shipment } from '../../models/shipment.model';
import { ShipmentDataSidebarComponent } from '../shipment-data-sidebar/shipment-data-sidebar.component';

@Component({
  selector: 'app-shipment-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, ShipmentDataSidebarComponent],
  templateUrl: './shipment-list.component.html',
  styleUrls: ['./shipment-list.component.css']
})
export class ShipmentListComponent implements OnInit {
  shipments: Shipment[] = [];
  filteredShipments: Shipment[] = [];
  statusFilter: string = 'All';
  currentFilter: string = 'All';
  statusCounts: {[key: string]: number} = {
    'All': 0,
    'Processing': 0,
    'In Transit': 0,
    'Delivered': 0
  };
  
  constructor(private shipmentService: ShipmentService) {}
  
  ngOnInit(): void {
    this.filterShipments('All');
  }
  
  filterShipments(status: string): void {
    this.currentFilter = status;
    this.shipmentService.getShipmentsByStatus(status)
      .subscribe(shipments => {
        this.shipments = shipments;
        this.filteredShipments = shipments;
        this.updateStatusCounts();
      });
  }
  
  updateStatusCounts(): void {
    // Reset counts
    this.statusCounts = {
      'All': this.shipments.length,
      'Processing': 0,
      'In Transit': 0,
      'Delivered': 0
    };
    
    // Count statuses
    this.shipments.forEach(shipment => {
      if (this.statusCounts[shipment.status] !== undefined) {
        this.statusCounts[shipment.status]++;
      }
    });
  }
  
  onSearch(event: Event): void {
    const searchTerm = (event.target as HTMLInputElement).value.toLowerCase();
    
    if (!searchTerm) {
      this.filteredShipments = this.shipments;
      return;
    }
    
    this.filteredShipments = this.shipments.filter(shipment => 
      shipment.id.toLowerCase().includes(searchTerm) ||
      shipment.origin.toLowerCase().includes(searchTerm) ||
      shipment.destination.toLowerCase().includes(searchTerm) ||
      shipment.transportType.toLowerCase().includes(searchTerm)
    );
  }
  
  downloadInvoice(id: string): void {
    console.log(`Downloading invoice for shipment ${id}`);
    // Implement invoice download logic
  }
  
  getScoreClass(score: number): string {
    if (score >= 90) return 'excellent';
    if (score >= 70) return 'good';
    return 'fair';
  }
}
