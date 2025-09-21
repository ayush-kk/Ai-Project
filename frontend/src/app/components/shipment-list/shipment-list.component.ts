import { Component, OnInit } from '@angular/core';
import { ShipmentService } from '../../services/shipment.service';
import { Shipment } from '../../models/shipment.model';

@Component({
  selector: 'app-shipment-list',
  templateUrl: './shipment-list.component.html',
  styleUrls: ['./shipment-list.component.css']
})
export class ShipmentListComponent implements OnInit {
  shipments: Shipment[] = [];
  filteredShipments: Shipment[] = [];
  currentFilter: string = 'All';
  searchQuery: string = '';
  
  statusCounts = {
    All: 0,
    Processing: 0,
    'In Transit': 0,
    Delivered: 0
  };

  constructor(private shipmentService: ShipmentService) { }

  ngOnInit(): void {
    this.loadShipments();
  }

  loadShipments(): void {
    this.shipmentService.getShipments().subscribe(shipments => {
      this.shipments = shipments;
      this.updateStatusCounts();
      this.filterShipments(this.currentFilter);
    });
  }

  updateStatusCounts(): void {
    this.statusCounts.All = this.shipments.length;
    this.statusCounts.Processing = this.shipments.filter(s => s.status === 'Processing').length;
    this.statusCounts['In Transit'] = this.shipments.filter(s => s.status === 'In Transit').length;
    this.statusCounts.Delivered = this.shipments.filter(s => s.status === 'Delivered').length;
  }

  filterShipments(status: string): void {
    this.currentFilter = status;
    
    if (status === 'All') {
      this.filteredShipments = [...this.shipments];
    } else {
      this.filteredShipments = this.shipments.filter(shipment => shipment.status === status);
    }

    if (this.searchQuery) {
      this.applySearch();
    }
  }

  applySearch(): void {
    const query = this.searchQuery.toLowerCase();
    this.filteredShipments = this.filteredShipments.filter(shipment => 
      shipment.id.toLowerCase().includes(query) ||
      shipment.origin.toLowerCase().includes(query) ||
      shipment.destination.toLowerCase().includes(query)
    );
  }

  onSearch(event: Event): void {
    this.searchQuery = (event.target as HTMLInputElement).value;
    this.filterShipments(this.currentFilter);
  }

  downloadInvoice(shipmentId: string): void {
    console.log(`Downloading invoice for shipment ${shipmentId}`);
    // In a real app, this would trigger a download
  }
}
